using System.Net;
using System.Net.Http.Headers;
using System.Net.Mail;
using System.Text;
using System.Text.Json;

namespace vacanTEE_DS2.Services;

public record EmailSendResult(bool Sent, bool Configured, string? ErrorMessage = null);

public class EmailNotificationService
{
    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<EmailNotificationService> _logger;

    public EmailNotificationService(
        IConfiguration config,
        IHttpClientFactory httpClientFactory,
        ILogger<EmailNotificationService> logger)
    {
        _config = config;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public bool IsConfigured()
    {
        var resendKey = GetSetting("RESEND_API_KEY");
        if (!string.IsNullOrWhiteSpace(resendKey)) return true;

        var host = GetSetting("SMTP_HOST");
        var user = GetSetting("SMTP_USER");
        var pass = GetSetting("SMTP_PASS");
        return !string.IsNullOrWhiteSpace(host)
               && !string.IsNullOrWhiteSpace(user)
               && !string.IsNullOrWhiteSpace(pass);
    }

    private bool HasSmtpConfig() =>
        !string.IsNullOrWhiteSpace(GetSetting("SMTP_HOST"))
        && !string.IsNullOrWhiteSpace(GetSetting("SMTP_USER"))
        && !string.IsNullOrWhiteSpace(GetSetting("SMTP_PASS"));

    public async Task<EmailSendResult> SendPasswordResetEmailAsync(
        string toEmail,
        string recipientName,
        string code,
        string resetUrl,
        CancellationToken cancellationToken = default)
    {
        if (!IsConfigured())
        {
            return new EmailSendResult(
                false,
                false,
                "Outbound email delivery is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY) to send password reset emails.");
        }

        string fromAddress = GetSetting("SMTP_FROM");
        if (string.IsNullOrWhiteSpace(fromAddress))
        {
            fromAddress = GetSetting("SMTP_USER");
        }
        if (string.IsNullOrWhiteSpace(fromAddress))
        {
            fromAddress = "vacanTEE Clinic <onboarding@resend.dev>";
        }

        const string subject = "vacanTEE — Your Password Reset Verification Code";
        string textBody = string.Join('\n',
            $"Hello {recipientName},",
            "",
            "We received a request to reset your vacanTEE Patient Portal password.",
            "",
            $"Verification Code: {code}",
            $"Direct Reset Link: {resetUrl}",
            "",
            "This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.");

        string safeName = WebUtility.HtmlEncode(recipientName);
        string safeCode = WebUtility.HtmlEncode(code);
        string safeUrl = WebUtility.HtmlEncode(resetUrl);

        string htmlBody = $@"
<div style=""font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f4f8ff;color:#0f172a;border-radius:20px;"">
  <div style=""background:#ffffff;border:1px solid #dbeafe;border-radius:18px;padding:28px;"">
    <div style=""font-size:20px;font-weight:700;margin-bottom:8px;"">vacan<span style=""color:#0A7AFF;"">TEE</span></div>
    <h2 style=""font-size:18px;margin:0 0 12px;"">Password Reset Request</h2>
    <p style=""font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px;"">
      Hello {safeName}, use the 6-digit verification code below or click the button to set a new password for your patient account.
    </p>
    <div style=""background:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:16px;text-align:center;margin-bottom:20px;"">
      <div style=""font-size:11px;font-weight:700;letter-spacing:0.12em;color:#2563eb;text-transform:uppercase;margin-bottom:6px;"">Verification Code</div>
      <div style=""font-size:30px;font-weight:800;letter-spacing:0.22em;color:#0f172a;"">{safeCode}</div>
    </div>
    <div style=""text-align:center;margin-bottom:20px;"">
      <a href=""{safeUrl}"" style=""display:inline-block;padding:12px 24px;background:#0A7AFF;color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600;"">
        Reset Password
      </a>
    </div>
    <p style=""font-size:12px;color:#64748b;line-height:1.5;margin:0;"">
      This verification code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.
    </p>
  </div>
</div>".Trim();

        string resendKey = GetSetting("RESEND_API_KEY");
        string? resendFailure = null;
        bool resendInvalid = false;

        if (!string.IsNullOrWhiteSpace(resendKey) && (resendKey.StartsWith("re_", StringComparison.Ordinal) || !HasSmtpConfig()))
        {
            try
            {
                var client = _httpClientFactory.CreateClient();
                using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", resendKey);
                var payload = JsonSerializer.Serialize(new
                {
                    from = fromAddress,
                    to = new[] { toEmail },
                    subject,
                    html = htmlBody,
                    text = textBody
                });
                req.Content = new StringContent(payload, Encoding.UTF8, "application/json");
                using var resp = await client.SendAsync(req, cancellationToken);
                if (resp.IsSuccessStatusCode)
                {
                    return new EmailSendResult(true, true);
                }

                var body = await resp.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogWarning("Resend email delivery rejected ({Status}): {Body}", resp.StatusCode, body);
                if (resp.StatusCode == HttpStatusCode.Unauthorized)
                {
                    resendInvalid = true;
                    resendFailure = "Your configured RESEND_API_KEY was rejected (401 invalid API key). Update RESEND_API_KEY with a valid re_... key or configure SMTP credentials.";
                }
                else
                {
                    resendFailure = "Could not deliver the reset email via Resend. Check your sender address and API key.";
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Resend API request failed.");
                resendFailure = "Network error reaching Resend.";
            }
        }

        if (HasSmtpConfig())
        {
            try
            {
                string smtpHost = GetSetting("SMTP_HOST");
                string smtpUser = GetSetting("SMTP_USER");
                string smtpPass = GetSetting("SMTP_PASS");
                int smtpPort = int.TryParse(GetSetting("SMTP_PORT"), out int parsedPort) && parsedPort > 0
                    ? parsedPort
                    : 587;

                using var message = new MailMessage(fromAddress, toEmail, subject, textBody);
                message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(htmlBody, Encoding.UTF8, "text/html"));

                using var smtp = new SmtpClient(smtpHost, smtpPort)
                {
                    EnableSsl = smtpPort is 465 or 587,
                    Credentials = new NetworkCredential(smtpUser, smtpPass)
                };
                await smtp.SendMailAsync(message, cancellationToken);
                return new EmailSendResult(true, true);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send password reset email via SMTP.");
                return new EmailSendResult(false, true, "Could not deliver the reset email via SMTP. Verify your SMTP settings and App Password.");
            }
        }

        return new EmailSendResult(false, !resendInvalid, resendFailure ?? "Outbound email delivery is not configured yet.");
    }

    private string GetSetting(string key)
    {
        string raw = (_config[key] ?? Environment.GetEnvironmentVariable(key) ?? string.Empty).Trim();
        if ((raw.StartsWith('"') && raw.EndsWith('"')) || (raw.StartsWith('\'') && raw.EndsWith('\'')))
        {
            raw = raw[1..^1].Trim();
        }
        if (string.IsNullOrWhiteSpace(raw)
            || raw.StartsWith("MY_", StringComparison.OrdinalIgnoreCase)
            || raw.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase)
            || raw.StartsWith("REPLACE_", StringComparison.OrdinalIgnoreCase))
        {
            return string.Empty;
        }
        return raw;
    }
}
