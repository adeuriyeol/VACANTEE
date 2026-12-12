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
        _store.MarkNotificationRead(id);
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Home");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult MarkAllRead(string? returnUrl = null)
    {
        _store.MarkAllNotificationsRead();
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Home");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Clear(string? returnUrl = null)
    {
        _store.ClearNotifications();
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Home");
    }
}
