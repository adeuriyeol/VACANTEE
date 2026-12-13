using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class QueueController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly ScheduleCoordinatorService _coordinator;

    public QueueController(ClinicStateStore store, ScheduleCoordinatorService coordinator)
    {
        _store = store;
        _coordinator = coordinator;
    }

    [HttpGet("/Queue")]
    [HttpGet("/Queue/Index")]
    public IActionResult Index()
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var appointments = _store
            .GetAppointmentsForUser(user)
            .Where(AppointmentStatus.IsActive)
            .OrderBy(a => a.DayIndex)
            .ThenBy(a => a.StartMins)
            .ToList();

        var queueState = _store.GetQueueState();
        var checkedInIds = _store.GetCheckedInIds();

        var nextConfirmed = appointments.FirstOrDefault(a => a.Status == AppointmentStatus.Confirmed) ?? appointments.FirstOrDefault();
        var isCheckedIn = nextConfirmed is not null && checkedInIds.Contains(nextConfirmed.Id);
        var patientsAhead = Math.Max(0, queueState.TotalIssued - queueState.NowServing);
        var estimatedWait = patientsAhead * 3 + (nextConfirmed?.WaitMins ?? 0);

        var shell = SessionHelper.BuildShell(user, _store, "queue");
        ViewData["Title"] = "Queue — vacanTEE";
        ViewData["Shell"] = shell;

        return View("Index", new QueueIndexViewModel
        {
            Shell = shell,
            QueueState = queueState,
            NextConfirmed = nextConfirmed,
            IsCheckedIn = isCheckedIn,
            PatientsAhead = patientsAhead,
            EstimatedWaitMins = estimatedWait,
            TestResults = _coordinator.RunVerificationSuite(),
            PlainTextReport = string.Empty,
        });
    }

    [HttpPost("/Queue/CheckIn")]
    public IActionResult CheckIn(string? id, string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var (success, message) = _store.CheckInAppointment(id ?? string.Empty, user);
        if (success)
        {
            SessionHelper.FlashSuccess(TempData, message);
        }
        else
        {
            SessionHelper.FlashWarning(TempData, $"Check-in blocked: {message}");
        }

        return SessionHelper.IsLocalUrl(returnUrl) ? Redirect(returnUrl!) : Redirect("/Queue");
    }

    [HttpGet("/Queue/VerificationTests")]
    public IActionResult VerificationTests()
    {
        var results = _coordinator.RunVerificationSuite();
        return Json(new { results, allPassed = results.All(r => r.Passed) });
    }

    [HttpGet("/Queue/LiveStatus")]
    public IActionResult LiveStatus() => Json(_store.GetQueueState());
}
