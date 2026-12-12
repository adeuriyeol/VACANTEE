using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class QueueController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly ScheduleCoordinatorService _coordinator;

    public QueueController(ClinicStateStore store, ScheduleCoordinatorService coordinator)
    {
        _store = store;
        _coordinator = coordinator;
    }

    [HttpGet]
    public IActionResult Index()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        // Only this patient's active visits count; declined and cancelled visits can't be queued.
        var appointments = _store.GetAppointmentsForUser(user)
            .Where(a => a.IsActive)
            .OrderBy(a => a.DayIndex)
            .ThenBy(a => a.StartMins)
            .ToList();
        var queueState = _store.GetQueueState();
        var checkedInIds = _store.GetCheckedInIds();

        var nextConfirmed = appointments.FirstOrDefault(a => a.Status == AppointmentStatus.Confirmed) ?? appointments.FirstOrDefault();
        bool isCheckedIn = nextConfirmed is not null && checkedInIds.Contains(nextConfirmed.Id);
        int patientsAhead = Math.Max(0, queueState.TotalIssued - queueState.NowServing);
        int estimatedWait = patientsAhead * 3 + (nextConfirmed?.WaitMins ?? 0);

        var vm = new QueueViewModel
        {
            Shell = SessionAuthHelper.BuildShell(user, _store, "queue"),
            QueueState = queueState,
            NextConfirmed = nextConfirmed,
            IsCheckedIn = isCheckedIn,
            PatientsAhead = patientsAhead,
            EstimatedWaitMins = estimatedWait,
            TestResults = _coordinator.RunVerificationSuite()
        };

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult CheckIn(string id, string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var (success, message) = _store.CheckInAppointment(id, user);
        if (success)
        {
            TempData.Success(message);
        }
        else
        {
            TempData.Warning($"Check-in blocked: {message}");
        }

        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index");
    }

    [HttpGet]
    public IActionResult VerificationTests()
    {
        var results = _coordinator.RunVerificationSuite();
        return Json(new { results, allPassed = results.All(r => r.Passed) });
    }

    [HttpGet]
    public IActionResult LiveStatus()
    {
        var queueState = _store.GetQueueState();
        return Json(queueState);
    }
}
