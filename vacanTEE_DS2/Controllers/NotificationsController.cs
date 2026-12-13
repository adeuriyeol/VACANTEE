using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class NotificationsController : Controller
{
    private readonly ClinicStateStore _store;

    public NotificationsController(ClinicStateStore store)
    {
        _store = store;
    }

    private IActionResult RedirectBack(string? returnUrl) =>
        SessionHelper.IsLocalUrl(returnUrl) ? Redirect(returnUrl!) : Redirect("/Home");

    [HttpPost("/Notifications/MarkRead")]
    public IActionResult MarkRead(string? id, string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        _store.MarkNotificationRead(id ?? string.Empty, user);
        return RedirectBack(returnUrl);
    }

    [HttpPost("/Notifications/MarkAllRead")]
    public IActionResult MarkAllRead(string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        _store.MarkAllNotificationsRead(user);
        return RedirectBack(returnUrl);
    }

    [HttpPost("/Notifications/Clear")]
    public IActionResult Clear(string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        _store.ClearNotifications(user);
        return RedirectBack(returnUrl);
    }
}
