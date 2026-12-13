using System.Net;
using System.Net.Http.Headers;
using System.Net.Mail;
using System.Text;
using System.Text.Json;

namespace vacanTEE_DS2.Services;

public sealed record EmailSendResult(bool Sent, bool Configured, string? ErrorMessage = null);

public sealed class EmailNotificationService
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;

    public EmailNotificationService(IHttpClientFactory httpClientFactory, IConfiguration configuration)
    {
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
    }

    private string GetSetting(string key)
    {
        var raw = (Environment.GetEnvironmentVariable(key) ?? _configuration[key] ?? string.Empty).Trim();
        if ((raw.StartsWith('"') && raw.EndsWith('"')) || (raw.StartsWith('\'') && raw.EndsWith('\'')))
        {
            raw = raw[1..^1].Trim();
        }
        var upper = raw.ToUpperInvariant();
        if (string.IsNullOrEmpty(raw) || upper.StartsWith("MY_") || upper.StartsWith("YOUR_") || upper.StartsWith("REPLACE_"))
        {
            return string.Empty;
        }
        return raw;
    }

    private bool HasSmtpConfig() =>
        !string.IsNullOrEmpty(GetSetting("SMTP_HOST")) &&
        !string.IsNullOrEmpty(GetSetting("SMTP_USER")) &&
        !string.IsNullOrEmpty(GetSetting("SMTP_PASS"));

    public bool IsConfigured()
    {
        if (!string.IsNullOrEmpty(GetSetting("RESEND_API_KEY"))) return true;
        return HasSmtpConfig();
    }

    public async Task<EmailSendResult> SendPasswordResetEmailAsync(
        string toEmail,
        string recipientName,
        string code,
        string resetUrl)
    {
        if (!IsConfigured())
        {
            return new EmailSendResult(
                Sent: false,
                Configured: false,
                ErrorMessage: "Outbound email delivery is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY) to send password reset emails.");
        }

        var fromAddress = GetSetting("SMTP_FROM");
        if (string.IsNullOrEmpty(fromAddress)) fromAddress = GetSetting("SMTP_USER");
        if (string.IsNullOrEmpty(fromAddress)) fromAddress = "vacanTEE Clinic <onboarding@resend.dev>";

        const string subject = "vacanTEE — Your Password Reset Verification Code";
        var textBody = string.Join("\n",
            $"Hello {recipientName},",
            "",
            "We received a request to reset your vacanTEE Patient Portal password.",
            "",
            $"Verification Code: {code}",
            $"Direct Reset Link: {resetUrl}",
            "",
            "This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.");

        var safeName = WebUtility.HtmlEncode(recipientName);
        var safeCode = WebUtility.HtmlEncode(code);
        var safeUrl = WebUtility.HtmlEncode(resetUrl);

        var htmlBody = $"""
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f4f8ff;color:#0f172a;border-radius:20px;">
  <div style="background:#ffffff;border:1px solid #dbeafe;border-radius:18px;padding:28px;">
    <div style="font-size:20px;font-weight:700;margin-bottom:8px;">vacan<span style="color:#0A7AFF;">TEE</span></div>
    <h2 style="font-size:18px;margin:0 0 12px;">Password Reset Request</h2>
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px;">
      Hello {safeName}, use the 6-digit verification code below or click the button to set a new password for your patient account.
    </p>
    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:16px;text-align:center;margin-bottom:20px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:#2563eb;text-transform:uppercase;margin-bottom:6px;">Verification Code</div>
      <div style="font-size:30px;font-weight:800;letter-spacing:0.22em;color:#0f172a;">{safeCode}</div>
    </div>
    <div style="text-align:center;margin-bottom:20px;">
      <a href="{safeUrl}" style="display:inline-block;padding:12px 24px;background:#0A7AFF;color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600;">
        Reset Password
      </a>
    </div>
    <p style="font-size:12px;color:#64748b;line-height:1.5;margin:0;">
      This verification code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.
    </p>
  </div>
</div>
""";

        var resendKey = GetSetting("RESEND_API_KEY");
        string? resendFailure = null;
        var resendInvalid = false;

        if (!string.IsNullOrEmpty(resendKey) && (resendKey.StartsWith("re_", StringComparison.Ordinal) || !HasSmtpConfig()))
        {
            try
            {
                var client = _httpClientFactory.CreateClient();
                using var reqMsg = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
                reqMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", resendKey);
                var payload = JsonSerializer.Serialize(new
                {
                    from = fromAddress,
                    to = new[] { toEmail },
                    subject,
                    html = htmlBody,
                    text = textBody,
                });
                reqMsg.Content = new StringContent(payload, Encoding.UTF8, "application/json");
                using var resp = await client.SendAsync(reqMsg);
                if (resp.IsSuccessStatusCode)
                {
                    return new EmailSendResult(true, true);
                }
                if ((int)resp.StatusCode == 401)
                {
                    resendInvalid = true;
                    resendFailure = "Your configured RESEND_API_KEY was rejected (401 invalid API key). Update RESEND_API_KEY with a valid re_... key or configure SMTP credentials.";
                }
                else
                {
                    resendFailure = "Could not deliver the reset email via Resend. Check your sender address and API key.";
                }
            }
            catch
            {
                resendFailure = "Network error reaching Resend.";
            }
        }

        if (HasSmtpConfig())
        {
            try
            {
                var smtpHost = GetSetting("SMTP_HOST");
                var smtpUser = GetSetting("SMTP_USER");
                var smtpPass = GetSetting("SMTP_PASS");
                var parsedPort = int.TryParse(GetSetting("SMTP_PORT"), out var p) && p > 0 ? p : 587;

                using var smtp = new SmtpClient(smtpHost, parsedPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(smtpUser, smtpPass),
                };
                using var mail = new MailMessage
                {
                    From = new MailAddress(fromAddress),
                    Subject = subject,
                    Body = htmlBody,
                    IsBodyHtml = true,
                };
                mail.To.Add(toEmail);
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(textBody, Encoding.UTF8, "text/plain"));
                await smtp.SendMailAsync(mail);
                return new EmailSendResult(true, true);
            }
            catch
            {
                return new EmailSendResult(
                    Sent: false,
                    Configured: true,
                    ErrorMessage: "Could not deliver the reset email via SMTP. Verify your SMTP settings and App Password.");
            }
        }

        return new EmailSendResult(
            Sent: false,
            Configured: !resendInvalid,
            ErrorMessage: resendFailure ?? "Outbound email delivery is not configured yet.");
    }
}
