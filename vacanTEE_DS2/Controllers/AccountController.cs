using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class AccountController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly EmailNotificationService _emailService;

    public AccountController(ClinicStateStore store, EmailNotificationService emailService)
    {
        _store = store;
        _emailService = emailService;
    }

    [HttpGet("/Account/Login")]
    public IActionResult Login(string? role, string? email, string? info)
    {
        var existing = SessionHelper.GetCurrentUser(HttpContext);
        if (existing is not null)
        {
            return Redirect(existing.Role == "Admin" ? "/Admin" : "/Home");
        }

        ViewData["Title"] = "vacanTEE — Sign In";
        return View("Login", new LoginViewModel
        {
            Role = role == "Admin" ? "Admin" : "Patient",
            Mode = "login",
            Email = email ?? string.Empty,
            SelectedDoctor = ClinicCatalogService.Doctors[0].Name,
            RememberMe = true,
            ErrorMessage = null,
            InfoMessage = string.IsNullOrEmpty(info) ? null : info,
            OfferCreateAccount = false,
            Doctors = ClinicCatalogService.Doctors,
            PrivacyPolicy = SessionHelper.CreateDefaultPrivacyPolicy(),
        });
    }

    [HttpPost("/Account/Login")]
    public IActionResult LoginPost(string? role, string? selectedDoctor, string? email, string? password, bool rememberMe = false)
    {
        var normalizedRole = role == "Admin" ? "Admin" : "Patient";
        var docName = !string.IsNullOrWhiteSpace(selectedDoctor)
            ? selectedDoctor.Trim()
            : ClinicCatalogService.Doctors[0].Name;
        var trimmedEmail = (email ?? string.Empty).Trim();
        var pwd = password ?? string.Empty;

        var vm = new LoginViewModel
        {
            Role = normalizedRole,
            Mode = "login",
            Email = trimmedEmail,
            SelectedDoctor = docName,
            RememberMe = rememberMe,
            Doctors = ClinicCatalogService.Doctors,
            PrivacyPolicy = SessionHelper.CreateDefaultPrivacyPolicy(),
        };

        ViewData["Title"] = "vacanTEE — Sign In";

        if (string.IsNullOrEmpty(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View("Login", vm);
        }

        if (string.IsNullOrEmpty(pwd))
        {
            vm.ErrorMessage = "Please enter your password.";
            return View("Login", vm);
        }

        if (normalizedRole == "Admin")
        {
            if (!string.Equals(trimmedEmail, "admin@gmail.com", StringComparison.OrdinalIgnoreCase) || pwd != "admin1234")
            {
                vm.ErrorMessage = "Invalid admin email or password. Access denied.";
                return View("Login", vm);
            }

            SessionHelper.SetCurrentUser(HttpContext, new AuthUser
            {
                Name = docName,
                Email = "admin@gmail.com",
                Role = "Admin",
                DoctorName = docName,
            });
            return Redirect("/Admin?section=overview");
        }

        var matched = _store.FindAccountByEmail(trimmedEmail);
        if (matched is null)
        {
            vm.ErrorMessage = !_store.HasAnyPatientAccounts()
                ? $"No patient accounts exist yet for {trimmedEmail}. Please create an account first."
                : $"No patient account found for {trimmedEmail}. Please create an account first.";
            vm.OfferCreateAccount = true;
            return View("Login", vm);
        }

        if (!_store.VerifyPatientPassword(matched, pwd))
        {
            vm.ErrorMessage = "Incorrect password. Please try again.";
            return View("Login", vm);
        }

        SessionHelper.SetCurrentUser(HttpContext, new AuthUser
        {
            Name = matched.Name,
            Email = matched.Email,
            Role = "Patient",
        });
        return Redirect("/Home");
    }

    [HttpGet("/Account/Register")]
    public IActionResult Register(string? email)
    {
        ViewData["Title"] = "vacanTEE — Create Account";
        return View("Register", new RegisterViewModel
        {
            Role = "Patient",
            Mode = "register",
            FullName = string.Empty,
            Email = email ?? string.Empty,
            RememberMe = true,
        });
    }

    [HttpPost("/Account/Register")]
    public IActionResult RegisterPost(string? fullName, string? email, string? password, bool rememberMe = false)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var pwd = password ?? string.Empty;

        var vm = new RegisterViewModel
        {
            Role = "Patient",
            Mode = "register",
            FullName = fullName ?? string.Empty,
            Email = trimmedEmail,
            RememberMe = rememberMe,
        };

        ViewData["Title"] = "vacanTEE — Create Account";

        if (string.IsNullOrEmpty(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View("Register", vm);
        }

        if (pwd.Length < 4)
        {
            vm.ErrorMessage = "Password must be at least 4 characters long.";
            return View("Register", vm);
        }

        if (_store.FindAccountByEmail(trimmedEmail) is not null)
        {
            vm.ErrorMessage = "An account with this email already exists. Please switch to Log in.";
            return View("Register", vm);
        }

        var account = _store.RegisterPatientAccount(fullName, trimmedEmail, pwd);
        SessionHelper.SetCurrentUser(HttpContext, new AuthUser
        {
            Name = account.Name,
            Email = account.Email,
            Role = "Patient",
        });
        return Redirect("/Home");
    }

    [HttpGet("/Account/ForgotPassword")]
    public IActionResult ForgotPassword(string? email)
    {
        ViewData["Title"] = "vacanTEE — Forgot Password";
        return View("ForgotPassword", new ForgotPasswordViewModel
        {
            Email = email ?? string.Empty,
            SmtpConfigured = _emailService.IsConfigured(),
        });
    }

    [HttpPost("/Account/ForgotPassword")]
    public async Task<IActionResult> ForgotPasswordPost(string? email)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var vm = new ForgotPasswordViewModel
        {
            Email = trimmedEmail,
            SmtpConfigured = _emailService.IsConfigured(),
        };

        ViewData["Title"] = "vacanTEE — Forgot Password";

        if (string.IsNullOrEmpty(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter your registered email address.";
            return View("ForgotPassword", vm);
        }

        if (!vm.SmtpConfigured)
        {
            vm.ErrorMessage = "Outbound email delivery is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY) to send password reset emails.";
            return View("ForgotPassword", vm);
        }

        var account = _store.FindAccountByEmail(trimmedEmail);
        if (account is not null)
        {
            var challenge = _store.CreatePasswordResetChallenge(account.Email);
            if (challenge is not null)
            {
                var proto = Request.Headers["x-forwarded-proto"].FirstOrDefault() ?? Request.Scheme;
                var host = Request.Host.Value;
                var resetUrl = $"{proto}://{host}/Account/ResetPassword?email={Uri.EscapeDataString(account.Email)}&token={Uri.EscapeDataString(challenge.Value.Token)}";
                var result = await _emailService.SendPasswordResetEmailAsync(
                    account.Email,
                    account.Name,
                    challenge.Value.Code,
                    resetUrl);

                if (!result.Sent)
                {
                    _store.ClearPasswordResetChallenge(account.Email);
                    vm.SmtpConfigured = result.Configured;
                    vm.ErrorMessage = result.ErrorMessage ?? "Unable to send the reset email right now.";
                    return View("ForgotPassword", vm);
                }
            }
        }

        var info = $"If an account is registered for {trimmedEmail}, a 6-digit verification code and reset link have been emailed to you.";
        return Redirect($"/Account/ResetPassword?email={Uri.EscapeDataString(trimmedEmail)}&info={Uri.EscapeDataString(info)}");
    }

    [HttpGet("/Account/ResetPassword")]
    public IActionResult ResetPassword(string? email, string? token, string? info)
    {
        var tok = token ?? string.Empty;
        ViewData["Title"] = "vacanTEE — Reset Password";
        return View("ResetPassword", new ResetPasswordViewModel
        {
            Email = email ?? string.Empty,
            Code = string.Empty,
            Token = tok,
            InfoMessage = !string.IsNullOrEmpty(tok) && string.IsNullOrEmpty(info)
                ? "Reset link detected. Choose your new password below."
                : string.IsNullOrEmpty(info) ? null : info,
            HasVerifiedLink = !string.IsNullOrWhiteSpace(tok),
        });
    }

    [HttpPost("/Account/ResetPassword")]
    public IActionResult ResetPasswordPost(
        string? email,
        string? code,
        string? token,
        string? newPassword,
        string? confirmPassword)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var tok = token ?? string.Empty;
        var pwd = newPassword ?? string.Empty;

        var vm = new ResetPasswordViewModel
        {
            Email = trimmedEmail,
            Code = code ?? string.Empty,
            Token = tok,
            HasVerifiedLink = !string.IsNullOrWhiteSpace(tok),
        };

        ViewData["Title"] = "vacanTEE — Reset Password";

        if (string.IsNullOrEmpty(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View("ResetPassword", vm);
        }

        if (string.IsNullOrWhiteSpace(tok) && string.IsNullOrWhiteSpace(code))
        {
            vm.ErrorMessage = "Enter the 6-digit verification code sent to your email.";
            return View("ResetPassword", vm);
        }

        if (pwd.Length < 4)
        {
            vm.ErrorMessage = "New password must be at least 4 characters long.";
            return View("ResetPassword", vm);
        }

        if (pwd != (confirmPassword ?? string.Empty))
        {
            vm.ErrorMessage = "Passwords do not match.";
            return View("ResetPassword", vm);
        }

        var (success, message) = _store.ResetPasswordWithChallenge(trimmedEmail, code, tok, pwd);
        if (!success)
        {
            vm.ErrorMessage = message;
            return View("ResetPassword", vm);
        }

        return Redirect($"/Account/Login?email={Uri.EscapeDataString(trimmedEmail)}&info={Uri.EscapeDataString(message)}");
    }

    [HttpPost("/Account/Logout")]
    public IActionResult Logout()
    {
        SessionHelper.ClearCurrentUser(HttpContext);
        return Redirect("/Account/Login");
    }
}
