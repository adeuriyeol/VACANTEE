using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class ScheduleController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly ScheduleCoordinatorService _coordinator;

    public ScheduleController(ClinicStateStore store, ScheduleCoordinatorService coordinator)
    {
        _store = store;
        _coordinator = coordinator;
    }

    [HttpGet]
    public IActionResult Index(string sessionFilter = "all", bool showOpenOverlay = false)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        // Declined and cancelled visits no longer hold a slot, so they never appear on the calendar or in the totals.
        var appointments = _store.GetAppointmentsForUser(user).Where(a => a.IsActive).ToList();
        var visible = appointments.Where(a => sessionFilter switch
        {
            "morning" => a.StartMins < 720,
            "afternoon" => a.StartMins >= 720,
            _ => true
        }).ToList();

        var vm = new ScheduleViewModel
        {
            Shell = SessionAuthHelper.BuildShell(user, _store, "schedule"),
            SessionFilter = sessionFilter,
            ShowOpenOverlay = showOpenOverlay,
            VisibleAppointments = visible,
            AvailableSlots = _store.GetAvailableSlotRecords(),
            ConfirmedCount = appointments.Count(a => a.Status == AppointmentStatus.Confirmed),
            PendingCount = appointments.Count(a => a.Status == AppointmentStatus.Pending),
            TotalWaitMins = appointments.Sum(a => a.WaitMins ?? 0)
        };

        return View(vm);
    }

    [HttpPost]
    public IActionResult Compute([FromBody] ScheduleComputeRequestDto? request)
    {
        if (SessionAuthHelper.GetCurrentUser(HttpContext.Session) is null)
        {
            return Unauthorized(new { error = "Please log in to compute a schedule." });
        }

        // An empty or malformed JSON body must produce a clean 400, never an exception.
        if (request is null)
        {
            return BadRequest(new { error = "A JSON request body with requiredDepts and arrivalMins is required." });
        }

        var filteredSlots = FilterSlotsForDayAndDoctor(request.DayIndex, request.SelectedDoctor);
        var result = _coordinator.ComputeSchedule(
            filteredSlots,
            request.RequiredDepts ?? new List<string>(),
            request.ArrivalMins);
        return Json(result);
    }

    [HttpPost]
    public IActionResult OptimizeOrder([FromBody] ScheduleComputeRequestDto? request)
    {
        if (SessionAuthHelper.GetCurrentUser(HttpContext.Session) is null)
        {
            return Unauthorized(new { error = "Please log in to optimize a schedule." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "A JSON request body with requiredDepts and arrivalMins is required." });
        }

        var depts = request.RequiredDepts ?? new List<string>();
        if (depts.Count < 1 || depts.Count > 5)
        {
            return BadRequest(new { error = "Provide between 1 and 5 departments to optimize order." });
        }

        var filteredSlots = FilterSlotsForDayAndDoctor(request.DayIndex, request.SelectedDoctor);
        var result = _coordinator.OptimizeOrder(filteredSlots, depts, request.ArrivalMins);
        return Json(result);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult BookSingleSlot(string slotId, int dayIndex, int arrivalMins = 480, string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
        {
            TempData.Error("Enter a valid arrival time between 12:00 AM and 11:59 PM.");
            return RedirectAfterBooking(returnUrl);
        }

        var slotRecord = _store.FindSlotRecord(slotId);
        if (slotRecord is null)
        {
            TempData.Error("That clinic slot does not exist any more. Please pick another slot.");
            return RedirectAfterBooking(returnUrl);
        }

        var appointment = BuildAppointment(user, slotRecord, Math.Max(0, slotRecord.Slot.StartMins - arrivalMins), 0);
        var (booked, message) = _store.TryBookAppointments([appointment]);
        if (!booked)
        {
            TempData.Warning($"Booking blocked: {message}");
            return RedirectAfterBooking(returnUrl);
        }

        bool isAdmin = user.Role == "Admin";
        TempData.Success(
            $"Scheduled {appointment.Title} with {appointment.PersonInCharge} ({appointment.DateLabel} · {appointment.TimeLabel}){(isAdmin ? " — Approved" : " — Pending Admin Approval")}.");
        return RedirectAfterBooking(returnUrl);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult BookItinerary(
        [FromForm] string[]? slotIds,
        int dayIndex,
        int arrivalMins = 480,
        string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        // The itinerary is re-validated and re-scored on the server with Engine 1 + Engine 2.
        // Wait times posted by the browser are never trusted or stored.
        var recordsById = _store.GetAllSlotRecords()
            .GroupBy(s => s.Slot.SlotId)
            .ToDictionary(g => g.Key, g => g.First());

        var ordered = new List<ExtendedSlotRecord>();
        foreach (var id in slotIds ?? [])
        {
            if (!recordsById.TryGetValue(id, out var record))
            {
                TempData.Error($"Slot {id} does not exist any more. Please recompute your itinerary.");
                return RedirectAfterBooking(returnUrl);
            }
            ordered.Add(record);
        }

        var evaluation = _coordinator.EvaluateItinerary(ordered, arrivalMins);
        if (!evaluation.IsValid)
        {
            TempData.Warning(evaluation.Error ?? "That itinerary cannot be scheduled.");
            return RedirectAfterBooking(returnUrl);
        }

        var appointments = ordered
            .Select((record, i) => BuildAppointment(user, record, evaluation.Steps[i].StepWaitMins, i))
            .ToList();

        // Rejects the whole itinerary when any step is taken, closed, already held by this patient, or overlaps
        // another of this patient's active appointments on the same day.
        var (booked, message) = _store.TryBookAppointments(appointments);
        if (!booked)
        {
            TempData.Warning($"Booking blocked: {message}");
            return RedirectAfterBooking(returnUrl);
        }

        bool isAdmin = user.Role == "Admin";
        TempData.Success(
            $"Scheduled {appointments.Count} procedure{(appointments.Count == 1 ? "" : "s")} with a total wait of {evaluation.TotalWaitMins} min{(isAdmin ? " — Approved" : " — Pending Admin Approval")}.");
        return RedirectAfterBooking(returnUrl);
    }

    private static PatientAppointment BuildAppointment(AuthUser user, ExtendedSlotRecord slotRecord, int waitMins, int index)
    {
        var dayInfo = ClinicCatalogService.WeekDays.ElementAtOrDefault(slotRecord.DayIndex) ?? ClinicCatalogService.WeekDays[0];
        var dept = ClinicCatalogService.Departments.GetValueOrDefault(slotRecord.Slot.DeptCode);
        bool isAdmin = user.Role == "Admin";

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
            MonthShort = "NOV",
            DayNum = dayInfo.Day,
            DayIndex = dayInfo.Index,
            StartMins = slotRecord.Slot.StartMins,
            TimeLabel = ClinicSlotFormatting.TrimLeadingZero(slotRecord.Slot.TimeLabel),
            Status = isAdmin ? AppointmentStatus.Confirmed : AppointmentStatus.Pending,
            ApprovedBy = isAdmin ? (user.DoctorName ?? user.Name) : null,
            SlotId = slotRecord.Slot.SlotId,
            WaitMins = waitMins
        };
    }

    private IActionResult RedirectAfterBooking(string? returnUrl)
    {
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Appointments");
    }

    private List<ExtendedSlotRecord> FilterSlotsForDayAndDoctor(int dayIndex, string? selectedDoctor)
    {
        // Only open slots are offered to the engines, so booked or closed slots never appear in a computed itinerary.
        var daySlots = _store.GetAvailableSlotRecords()
            .Where(s => s.DayIndex == dayIndex)
            .ToList();

        if (string.IsNullOrWhiteSpace(selectedDoctor) || selectedDoctor == "ALL")
        {
            return daySlots;
        }

        var doctorDept = daySlots.FirstOrDefault(s => s.DoctorName == selectedDoctor)?.Slot.DeptCode;
        if (string.IsNullOrEmpty(doctorDept)) return daySlots;

        return daySlots
            .Where(s => s.Slot.DeptCode != doctorDept || s.DoctorName == selectedDoctor)
            .ToList();
    }
}
