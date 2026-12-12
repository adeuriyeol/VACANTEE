using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public class NotificationsController : Controller
{
    private readonly ClinicStateStore _store;

    public NotificationsController(ClinicStateStore store)
    {
        _store = store;
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult MarkRead(string id, string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        _store.MarkNotificationRead(id, user);
        return RedirectBack(returnUrl);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult MarkAllRead(string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        _store.MarkAllNotificationsRead(user);
        return RedirectBack(returnUrl);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Clear(string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        _store.ClearNotifications(user);
        return RedirectBack(returnUrl);
    }

    private IActionResult RedirectBack(string? returnUrl)
    {
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Home");
    }
}
