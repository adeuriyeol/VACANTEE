using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class ScheduleController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly ScheduleCoordinatorService _coordinator;

    public ScheduleController(ClinicStateStore store, ScheduleCoordinatorService coordinator)
    {
        _store = store;
        _coordinator = coordinator;
    }

    private static PatientAppointment BuildAppointment(
        AuthUser user,
        ExtendedSlotRecord slotRecord,
        int waitMins,
        int index)
    {
        var weekDays = ClinicCatalogService.WeekDays;
        var dayInfo = slotRecord.DayIndex >= 0 && slotRecord.DayIndex < weekDays.Count
            ? weekDays[slotRecord.DayIndex]
            : weekDays[0];
        ClinicCatalogService.Departments.TryGetValue(slotRecord.Slot.DeptCode, out var dept);
        var isAdmin = user.Role == "Admin";

        return new PatientAppointment
        {
            Id = $"apt-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{index}-{slotRecord.Slot.SlotId}",
            PatientName = user.Name,
            PatientEmail = user.Email,
            Title = dept?.ShortName ?? slotRecord.Slot.DeptCode,
            DeptCode = slotRecord.Slot.DeptCode,
            PersonInCharge = slotRecord.DoctorName,
            DurationMins = slotRecord.Slot.DurationMins,
            DateLabel = dayInfo.ShortDate,
            MonthShort = dayInfo.MonthShort,
            DayNum = dayInfo.Day,
            DayIndex = dayInfo.Index,
            StartMins = slotRecord.Slot.StartMins,
            TimeLabel = ClinicSlotFormatting.TrimLeadingZero(slotRecord.Slot.TimeLabel),
            Status = isAdmin ? AppointmentStatus.Confirmed : AppointmentStatus.Pending,
            ApprovedBy = isAdmin ? (user.DoctorName ?? user.Name) : null,
            SlotId = slotRecord.Slot.SlotId,
            WaitMins = waitMins,
        };
    }

    private IActionResult RedirectAfterBooking(string? returnUrl) =>
        SessionHelper.IsLocalUrl(returnUrl) ? Redirect(returnUrl!) : Redirect("/Appointments");

    [HttpGet("/Schedule")]
    [HttpGet("/Schedule/Index")]
    public IActionResult Index(string? sessionFilter, bool showOpenOverlay = false)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var filter = string.IsNullOrEmpty(sessionFilter) ? "all" : sessionFilter;
        var appointments = _store.GetAppointmentsForUser(user).Where(AppointmentStatus.IsActive).ToList();
        var visible = appointments.Where(a => filter switch
        {
            "morning" => a.StartMins < 720,
            "afternoon" => a.StartMins >= 720,
            _ => true,
        }).ToList();

        var shell = SessionHelper.BuildShell(user, _store, "schedule");
        ViewData["Title"] = "Schedule — vacanTEE";
        ViewData["Shell"] = shell;

        return View("Index", new ScheduleIndexViewModel
        {
            Shell = shell,
            SessionFilter = filter,
            ShowOpenOverlay = showOpenOverlay,
            VisibleAppointments = visible,
            AvailableSlots = _store.GetAvailableSlotRecords(),
            WeekDays = ClinicCatalogService.WeekDays,
            Departments = ClinicCatalogService.Departments,
            WeekRangeLabel = ClinicCatalogService.GetWeekRangeLabel(),
            ConfirmedCount = appointments.Count(a => a.Status == AppointmentStatus.Confirmed),
            PendingCount = appointments.Count(a => a.Status == AppointmentStatus.Pending),
            TotalWaitMins = appointments.Sum(a => a.WaitMins ?? 0),
        });
    }

    [HttpPost("/Schedule/Compute")]
    public IActionResult Compute([FromBody] ScheduleComputeRequestDto? body)
    {
        if (SessionHelper.GetCurrentUser(HttpContext) is null)
        {
            return Unauthorized(new { error = "Please log in to compute a schedule." });
        }

        if (body is null)
        {
            return BadRequest(new { error = "A JSON request body with requiredDepts and arrivalMins is required." });
        }

        var requiredDepts = body.RequiredDepts ?? new List<string>();
        var arrivalMins = body.ArrivalMins ?? 480;
        var dayIndex = body.DayIndex ?? 0;
        var selectedDoctor = body.SelectedDoctor ?? "ALL";

        var result = _coordinator.ComputeScheduleForDay(
            _store.GetAllSlotRecords(),
            dayIndex,
            selectedDoctor,
            requiredDepts,
            arrivalMins);
        return Json(result);
    }

    [HttpPost("/Schedule/OptimizeOrder")]
    public IActionResult OptimizeOrder([FromBody] ScheduleComputeRequestDto? body)
    {
        if (SessionHelper.GetCurrentUser(HttpContext) is null)
        {
            return Unauthorized(new { error = "Please log in to optimize a schedule." });
        }

        if (body is null)
        {
            return BadRequest(new { error = "A JSON request body with requiredDepts and arrivalMins is required." });
        }

        var depts = body.RequiredDepts ?? new List<string>();
        if (depts.Count < 1 || depts.Count > 5)
        {
            return BadRequest(new { error = "Provide between 1 and 5 departments to optimize order." });
        }

        var arrivalMins = body.ArrivalMins ?? 480;
        var dayIndex = body.DayIndex ?? 0;
        var selectedDoctor = body.SelectedDoctor ?? "ALL";

        var result = _coordinator.OptimizeOrderForDay(
            _store.GetAllSlotRecords(),
            dayIndex,
            selectedDoctor,
            depts,
            arrivalMins);
        return Json(result);
    }

    [HttpPost("/Schedule/BookSingleSlot")]
    public IActionResult BookSingleSlot(string? slotId, int? arrivalMins, string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var resolvedArrival = arrivalMins ?? 480;
        if (resolvedArrival < 0 || resolvedArrival >= 24 * 60)
        {
            SessionHelper.FlashError(TempData, "Enter a valid arrival time between 12:00 AM and 11:59 PM.");
            return RedirectAfterBooking(returnUrl);
        }

        var slotRecord = _store.FindSlotRecord(slotId);
        if (slotRecord is null)
        {
            SessionHelper.FlashError(TempData, "That clinic slot does not exist any more. Please pick another slot.");
            return RedirectAfterBooking(returnUrl);
        }

        var appointment = BuildAppointment(
            user,
            slotRecord,
            Math.Max(0, slotRecord.Slot.StartMins - resolvedArrival),
            0);

        var (booked, message) = _store.TryBookAppointments(new[] { appointment });
        if (!booked)
        {
            SessionHelper.FlashWarning(TempData, $"Booking blocked: {message}");
            return RedirectAfterBooking(returnUrl);
        }

        var isAdmin = user.Role == "Admin";
        SessionHelper.FlashSuccess(
            TempData,
            $"Scheduled {appointment.Title} with {appointment.personInChargeSafe()} ({appointment.DateLabel} · {appointment.TimeLabel}){(isAdmin ? " — Approved" : " — Pending Admin Approval")}.");
        return RedirectAfterBooking(returnUrl);
    }

    [HttpPost("/Schedule/BookItinerary")]
    public IActionResult BookItinerary(List<string>? slotIds, int? arrivalMins, string? returnUrl)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var resolvedIds = slotIds ?? new List<string>();
        var resolvedArrival = arrivalMins ?? 480;

        var recordsById = new Dictionary<string, ExtendedSlotRecord>(StringComparer.Ordinal);
        foreach (var rec in _store.GetAllSlotRecords())
        {
            recordsById.TryAdd(rec.Slot.SlotId, rec);
        }

        var ordered = new List<ExtendedSlotRecord>(resolvedIds.Count);
        foreach (var id in resolvedIds)
        {
            if (!recordsById.TryGetValue(id, out var record))
            {
                SessionHelper.FlashError(TempData, $"Slot {id} does not exist any more. Please recompute your itinerary.");
                return RedirectAfterBooking(returnUrl);
            }
            ordered.Add(record);
        }

        var evaluation = _coordinator.EvaluateItinerary(ordered, resolvedArrival);
        if (!evaluation.IsValid)
        {
            SessionHelper.FlashWarning(TempData, evaluation.Error ?? "That itinerary cannot be scheduled.");
            return RedirectAfterBooking(returnUrl);
        }

        var appointments = ordered
            .Select((record, i) => BuildAppointment(user, record, evaluation.Steps[i].StepWaitMins, i))
            .ToList();

        var (booked, message) = _store.TryBookAppointments(appointments);
        if (!booked)
        {
            SessionHelper.FlashWarning(TempData, $"Booking blocked: {message}");
            return RedirectAfterBooking(returnUrl);
        }

        var isAdmin = user.Role == "Admin";
        SessionHelper.FlashSuccess(
            TempData,
            $"Scheduled {appointments.Count} procedure{(appointments.Count == 1 ? "" : "s")} with a total wait of {evaluation.TotalWaitMins} min{(isAdmin ? " — Approved" : " — Pending Admin Approval")}.");
        return RedirectAfterBooking(returnUrl);
    }
}

internal static class AppointmentHelpers
{
    public static string personInChargeSafe(this PatientAppointment apt) => apt.PersonInCharge;
}
