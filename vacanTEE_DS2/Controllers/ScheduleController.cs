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

        var appointments = _store.GetAppointments();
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
            ConfirmedCount = appointments.Count(a => a.Status == "Confirmed"),
            PendingCount = appointments.Count(a => a.Status == "Pending"),
            TotalWaitMins = appointments.Sum(a => a.WaitMins ?? 0)
        };

        return View(vm);
    }

    [HttpPost]
    public IActionResult Compute([FromBody] ScheduleComputeRequestDto request)
    {
        var filteredSlots = FilterSlotsForDayAndDoctor(request.DayIndex, request.SelectedDoctor);
        var result = _coordinator.ComputeSchedule(
            filteredSlots,
            request.RequiredDepts ?? new List<string>(),
            request.ArrivalMins);
        return Json(result);
    }

    [HttpPost]
    public IActionResult OptimizeOrder([FromBody] ScheduleComputeRequestDto request)
    {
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

        var slotRecord = _store.GetAvailableSlotRecords().FirstOrDefault(s => s.Slot.SlotId == slotId);
        if (slotRecord is not null)
        {
            int targetDay = slotRecord.DayIndex;
            var dayInfo = ClinicCatalogService.WeekDays.ElementAtOrDefault(targetDay)
                ?? ClinicCatalogService.WeekDays.ElementAtOrDefault(dayIndex)
                ?? ClinicCatalogService.WeekDays[0];
            var dept = ClinicCatalogService.Departments.GetValueOrDefault(slotRecord.Slot.DeptCode);
            bool isAdmin = user.Role == "Admin";

            var newApt = new PatientAppointment
            {
                Id = $"apt-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{slotRecord.Slot.SlotId}-{targetDay}",
                PatientName = user.Name,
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
                Status = isAdmin ? "Confirmed" : "Pending",
                ApprovedBy = isAdmin ? (user.DoctorName ?? user.Name) : null,
                SlotId = slotRecord.Slot.SlotId,
                WaitMins = Math.Max(0, slotRecord.Slot.StartMins - arrivalMins)
            };

            _store.AddBookedAppointments([newApt]);
            TempData["ScheduleNotice"] =
                $"Scheduled {newApt.Title} with {newApt.PersonInCharge} ({dayInfo.ShortDate} · {newApt.TimeLabel}){(isAdmin ? " — Approved" : " — Pending Admin Approval")}.";
        }

        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Appointments");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult BookItinerary(
        [FromForm] string[] slotIds,
        [FromForm] int[] stepWaits,
        int dayIndex,
        string? returnUrl = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var dayInfo = ClinicCatalogService.WeekDays.ElementAtOrDefault(dayIndex) ?? ClinicCatalogService.WeekDays[0];
        var availableById = _store.GetAvailableSlotRecords().ToDictionary(s => s.Slot.SlotId, s => s);
        bool isAdmin = user.Role == "Admin";
        var booked = new List<PatientAppointment>();

        for (int i = 0; i < slotIds.Length; i++)
        {
            if (!availableById.TryGetValue(slotIds[i], out var slotRecord)) continue;
            var dept = ClinicCatalogService.Departments.GetValueOrDefault(slotRecord.Slot.DeptCode);
            int waitMins = i < stepWaits.Length ? stepWaits[i] : 0;

            booked.Add(new PatientAppointment
            {
                Id = $"apt-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{i}-{slotRecord.Slot.SlotId}",
                PatientName = user.Name,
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
                Status = isAdmin ? "Confirmed" : "Pending",
                ApprovedBy = isAdmin ? (user.DoctorName ?? user.Name) : null,
                SlotId = slotRecord.Slot.SlotId,
                WaitMins = waitMins
            });
        }

        _store.AddBookedAppointments(booked);
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }
        return RedirectToAction("Index", "Appointments");
    }

    private List<ExtendedSlotRecord> FilterSlotsForDayAndDoctor(int dayIndex, string? selectedDoctor)
    {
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
