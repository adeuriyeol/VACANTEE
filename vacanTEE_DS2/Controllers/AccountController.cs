using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class AccountController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly EmailNotificationService _emailService;

    public AccountController(ClinicStateStore store, EmailNotificationService emailService)
    {
        _store = store;
        _emailService = emailService;
    }

    [HttpGet]
    public IActionResult Login(string role = "Patient", string? email = null, string? info = null)
    {
        var existing = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (existing is not null)
        {
            return existing.Role == "Admin"
                ? RedirectToAction("Index", "Admin")
                : RedirectToAction("Index", "Home");
        }

        return View(new AuthPageViewModel
        {
            Role = role == "Admin" ? "Admin" : "Patient",
            Mode = "login",
            Email = email,
            InfoMessage = info
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Login(
        string role,
        string email,
        string password,
        string? selectedDoctor,
        bool rememberMe = true)
    {
        var normalizedRole = role == "Admin" ? "Admin" : "Patient";
        var docName = string.IsNullOrWhiteSpace(selectedDoctor)
            ? ClinicCatalogService.Doctors[0].Name
            : selectedDoctor.Trim();
        var trimmedEmail = (email ?? string.Empty).Trim();

        var vm = new AuthPageViewModel
        {
            Role = normalizedRole,
            Mode = "login",
            Email = trimmedEmail,
            SelectedDoctor = docName,
            RememberMe = rememberMe
        };

        if (string.IsNullOrWhiteSpace(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View(vm);
        }

        if (string.IsNullOrEmpty(password))
        {
            vm.ErrorMessage = "Please enter your password.";
            return View(vm);
        }

        if (normalizedRole == "Admin")
        {
            if (!string.Equals(trimmedEmail, "admin@gmail.com", StringComparison.OrdinalIgnoreCase)
                || password != "admin1234")
            {
                vm.ErrorMessage = "Invalid admin email or password. Access denied.";
                return View(vm);
            }

            SessionAuthHelper.SetCurrentUser(HttpContext.Session, new AuthUser
            {
                Name = docName,
                Email = "admin@gmail.com",
                Role = "Admin",
                DoctorName = docName
            });

            return RedirectToAction("Index", "Admin", new { section = "overview" });
        }

        var matched = _store.FindAccountByEmail(trimmedEmail);
        if (matched is null)
        {
            vm.ErrorMessage = !_store.HasAnyPatientAccounts()
                ? $"No patient accounts exist yet for {trimmedEmail}. Please create an account first."
                : $"No patient account found for {trimmedEmail}. Please create an account first.";
            vm.OfferCreateAccount = true;
            return View(vm);
        }

        if (!_store.VerifyPatientPassword(matched, password))
        {
            vm.ErrorMessage = "Incorrect password. Please try again.";
            return View(vm);
        }

        SessionAuthHelper.SetCurrentUser(HttpContext.Session, new AuthUser
        {
            Name = matched.Name,
            Email = matched.Email,
            Role = "Patient"
        });

        return RedirectToAction("Index", "Home");
    }

    [HttpGet]
    public IActionResult Register(string? email = null)
    {
        return View(new AuthPageViewModel
        {
            Role = "Patient",
            Mode = "register",
            Email = email
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Register(
        string? fullName,
        string email,
        string password,
        bool rememberMe = true)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var vm = new AuthPageViewModel
        {
            Role = "Patient",
            Mode = "register",
            FullName = fullName,
            Email = trimmedEmail,
            RememberMe = rememberMe
        };

        if (string.IsNullOrWhiteSpace(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View(vm);
        }

        if (string.IsNullOrEmpty(password) || password.Length < 4)
        {
            vm.ErrorMessage = "Password must be at least 4 characters long.";
            return View(vm);
        }

        if (_store.FindAccountByEmail(trimmedEmail) is not null)
        {
            vm.ErrorMessage = "An account with this email already exists. Please switch to Log in.";
            return View(vm);
        }

        var account = _store.RegisterPatientAccount(fullName, trimmedEmail, password);
        SessionAuthHelper.SetCurrentUser(HttpContext.Session, new AuthUser
        {
            Name = account.Name,
            Email = account.Email,
            Role = "Patient"
        });

        return RedirectToAction("Index", "Home");
    }

    [HttpGet]
    public IActionResult ForgotPassword(string? email = null)
    {
        return View(new ForgotPasswordViewModel
        {
            Email = email,
            SmtpConfigured = _emailService.IsConfigured()
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ForgotPassword(string email, CancellationToken cancellationToken)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var vm = new ForgotPasswordViewModel
        {
            Email = trimmedEmail,
            SmtpConfigured = _emailService.IsConfigured()
        };

        if (string.IsNullOrWhiteSpace(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter your registered email address.";
            return View(vm);
        }

        if (!vm.SmtpConfigured)
        {
            vm.ErrorMessage = "Outbound email delivery is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY) to send password reset emails.";
            return View(vm);
        }

        var account = _store.FindAccountByEmail(trimmedEmail);
        if (account is not null)
        {
            var challenge = _store.CreatePasswordResetChallenge(account.Email);
            if (challenge is not null)
            {
                string resetUrl = Url.Action(
                    "ResetPassword",
                    "Account",
                    new { email = account.Email, token = challenge.Value.Token },
                    Request.Scheme) ?? string.Empty;

                var result = await _emailService.SendPasswordResetEmailAsync(
                    account.Email,
                    account.Name,
                    challenge.Value.Code,
                    resetUrl,
                    cancellationToken);

                if (!result.Sent)
                {
                    _store.ClearPasswordResetChallenge(account.Email);
                    vm.SmtpConfigured = result.Configured;
                    vm.ErrorMessage = result.ErrorMessage ?? "Unable to send the reset email right now.";
                    return View(vm);
                }
            }
        }

        return RedirectToAction("ResetPassword", new
        {
            email = trimmedEmail,
            info = $"If an account is registered for {trimmedEmail}, a 6-digit verification code and reset link have been emailed to you."
        });
    }

    [HttpGet]
    public IActionResult ResetPassword(string? email = null, string? token = null, string? info = null)
    {
        return View(new ResetPasswordViewModel
        {
            Email = email,
            Token = token,
            InfoMessage = !string.IsNullOrWhiteSpace(token) && string.IsNullOrWhiteSpace(info)
                ? "Reset link detected. Choose your new password below."
                : info
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetPassword(
        string email,
        string? code,
        string? token,
        string newPassword,
        string confirmPassword)
    {
        var trimmedEmail = (email ?? string.Empty).Trim();
        var vm = new ResetPasswordViewModel
        {
            Email = trimmedEmail,
            Code = code,
            Token = token
        };

        if (string.IsNullOrWhiteSpace(trimmedEmail) || !trimmedEmail.Contains('@'))
        {
            vm.ErrorMessage = "Please enter a valid email address.";
            return View(vm);
        }

        if (string.IsNullOrWhiteSpace(token) && string.IsNullOrWhiteSpace(code))
        {
            vm.ErrorMessage = "Enter the 6-digit verification code sent to your email.";
            return View(vm);
        }

        if (string.IsNullOrEmpty(newPassword) || newPassword.Length < 4)
        {
            vm.ErrorMessage = "New password must be at least 4 characters long.";
            return View(vm);
        }

        if (newPassword != confirmPassword)
        {
            vm.ErrorMessage = "Passwords do not match.";
            return View(vm);
        }

        var (success, message) = _store.ResetPasswordWithChallenge(trimmedEmail, code, token, newPassword);
        if (!success)
        {
            vm.ErrorMessage = message;
            return View(vm);
        }

        return RedirectToAction("Login", new { email = trimmedEmail, info = message });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Logout()
    {
        SessionAuthHelper.ClearCurrentUser(HttpContext.Session);
        return RedirectToAction("Login", "Account");
    }
}
