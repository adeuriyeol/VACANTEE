using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class AdminController : Controller
{
    private readonly ClinicStateStore _store;
    private readonly ScheduleCoordinatorService _coordinator;

    public AdminController(ClinicStateStore store, ScheduleCoordinatorService coordinator)
    {
        _store = store;
        _coordinator = coordinator;
    }

    private (AuthUser? User, IActionResult? RedirectResult) RequireAdmin()
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null)
        {
            return (null, Redirect("/Account/Login?role=Admin"));
        }
        if (user.Role != "Admin")
        {
            SessionHelper.FlashWarning(TempData, "Admin access is required for that action.");
            return (null, Redirect("/Home"));
        }
        return (user, null);
    }

    private void SetFlash(bool success, string message)
    {
        if (success)
            SessionHelper.FlashSuccess(TempData, message);
        else
            SessionHelper.FlashWarning(TempData, message);
    }

    [HttpGet("/Admin")]
    [HttpGet("/Admin/Index")]
    public IActionResult Index(string? section, string? tab, int? slotDayFilter)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var rawSection = string.IsNullOrEmpty(section) ? "overview" : section;
        var rawTab = string.IsNullOrEmpty(tab) ? "pool" : tab;
        var normalizedSection = rawSection is "tickets" or "queue" or "slots" or "algorithms"
            ? (rawSection == "algorithms" ? "slots" : rawSection)
            : "overview";
        var slotsTab = normalizedSection == "slots" && (rawSection == "algorithms" || rawTab == "algorithms")
            ? "algorithms"
            : "pool";
        var dayFilter = slotDayFilter ?? 0;

        var appointments = _store.GetAppointments();
        var tickets = _store.GetTickets();
        var allSlots = _store.GetAllSlotRecords();
        var shell = SessionHelper.BuildShell(user, _store, $"admin-{normalizedSection}");

        ViewData["Title"] = "Admin Operations — vacanTEE";
        ViewData["Shell"] = shell;

        return View("Index", new AdminIndexViewModel
        {
            Shell = shell,
            Section = normalizedSection,
            SlotsTab = slotsTab,
            SlotDayFilter = dayFilter,
            Appointments = appointments,
            PendingAppointments = appointments.Where(a => a.Status == AppointmentStatus.Pending).ToList(),
            ApprovedAppointments = appointments.Where(a => a.Status == AppointmentStatus.Confirmed).ToList(),
            Tickets = tickets,
            PendingTickets = tickets.Where(t => t.Status == "Pending").ToList(),
            QueueState = _store.GetQueueState(),
            CheckedInIds = _store.GetCheckedInIds(),
            AllSlots = allSlots,
            OpenSlots = allSlots.Where(s => s.IsBookable).ToList(),
            Doctors = ClinicCatalogService.Doctors,
            WeekDays = ClinicCatalogService.WeekDays,
            ShortWeekRangeLabel = ClinicCatalogService.GetShortWeekRangeLabel(),
            Departments = ClinicCatalogService.Departments,
            TestResults = _coordinator.RunVerificationSuite(),
        });
    }

    [HttpPost("/Admin/SwitchDoctor")]
    public IActionResult SwitchDoctor(string? doctorName, string? section)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var doc = doctorName ?? string.Empty;
        var sec = string.IsNullOrEmpty(section) ? "overview" : section;

        if (ClinicCatalogService.Doctors.Any(d => d.Name == doc))
        {
            user.Name = doc;
            user.DoctorName = doc;
            SessionHelper.SetCurrentUser(HttpContext, user);
        }
        else
        {
            SessionHelper.FlashError(TempData, "Unknown doctor. The approving doctor was not changed.");
        }

        return Redirect($"/Admin?section={Uri.EscapeDataString(sec)}");
    }

    [HttpPost("/Admin/ApproveAppointment")]
    public IActionResult ApproveAppointment(string? id)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var (success, message) = _store.ApproveAppointment(id ?? string.Empty, user.DoctorName ?? user.Name);
        SetFlash(success, message);
        return Redirect("/Admin?section=overview");
    }

    [HttpPost("/Admin/DeclineAppointment")]
    public IActionResult DeclineAppointment(string? id, string? note)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var (success, message) = _store.DeclineAppointment(id ?? string.Empty, user.DoctorName ?? user.Name, note);
        SetFlash(success, message);
        return Redirect("/Admin?section=overview");
    }

    [HttpPost("/Admin/ApproveAllPending")]
    public IActionResult ApproveAllPending()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var count = _store.ApproveAllPendingAppointments(user.DoctorName ?? user.Name);
        SetFlash(
            count > 0,
            count > 0
                ? $"Approved {count} pending {(count == 1 ? "booking" : "bookings")}."
                : "There are no pending bookings to approve.");
        return Redirect("/Admin?section=overview");
    }

    [HttpPost("/Admin/ApproveTicket")]
    public IActionResult ApproveTicket(string? ticketId, string? overrideSlotId, string? adminNote)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var (success, message) = _store.ApproveTicket(
            ticketId ?? string.Empty,
            user.DoctorName ?? user.Name,
            overrideSlotId,
            adminNote);
        SetFlash(success, message);
        return Redirect("/Admin?section=tickets");
    }

    [HttpPost("/Admin/DeclineTicket")]
    public IActionResult DeclineTicket(string? ticketId, string? adminNote)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var doc = user.DoctorName ?? user.Name;
        var note = string.IsNullOrWhiteSpace(adminNote)
            ? $"Reviewed by Dr. {doc}: Requested slot unavailable; please pick another window."
            : adminNote;

        var (success, message) = _store.DeclineTicket(ticketId ?? string.Empty, doc, note);
        SetFlash(success, message);
        return Redirect("/Admin?section=tickets");
    }

    [HttpPost("/Admin/RunAutoApprovalBatch")]
    public IActionResult RunAutoApprovalBatch()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var count = _store.RunAutoApprovalBatch(user.DoctorName ?? user.Name);
        SetFlash(
            count > 0,
            count > 0
                ? $"Automated approval processed {count} valid {(count == 1 ? "ticket" : "tickets")} without slot conflicts."
                : "No pending tickets qualified for automated approval.");
        return Redirect("/Admin?section=tickets");
    }

    [HttpPost("/Admin/ToggleAutoApproveTickets")]
    public IActionResult ToggleAutoApproveTickets()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        _store.ToggleAutoApproveTickets();
        return Redirect("/Admin?section=tickets");
    }

    [HttpPost("/Admin/ToggleAutoQueue")]
    public IActionResult ToggleAutoQueue()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        _store.ToggleAutoQueue();
        return Redirect("/Admin?section=queue");
    }

    [HttpPost("/Admin/UpdateQueueInterval")]
    public IActionResult UpdateQueueInterval(int? seconds)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        _store.SetQueueInterval(seconds ?? 5);
        return Redirect("/Admin?section=queue");
    }

    [HttpPost("/Admin/AdvanceQueue")]
    public IActionResult AdvanceQueue()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var (success, message) = _store.AdvanceQueue();
        if (!success)
        {
            SessionHelper.FlashWarning(TempData, message);
        }
        return Redirect("/Admin?section=queue");
    }

    [HttpPost("/Admin/ResetQueue")]
    public IActionResult ResetQueue()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        _store.ResetQueue();
        SessionHelper.FlashSuccess(TempData, "Queue reset. Ticket numbering restarted from 0.");
        return Redirect("/Admin?section=queue");
    }

    [HttpPost("/Admin/AutoCheckInAll")]
    public IActionResult AutoCheckInAll()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var added = _store.AutoCheckInAllConfirmed();
        SetFlash(
            added > 0,
            added > 0
                ? $"Checked in {added} approved {(added == 1 ? "appointment" : "appointments")}."
                : "No approved appointments are waiting to be checked in.");
        return Redirect("/Admin?section=queue");
    }

    [HttpPost("/Admin/ToggleSlot")]
    public IActionResult ToggleSlot(string? slotId, int? slotDayFilter)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var filter = slotDayFilter ?? 0;
        var (success, message) = _store.ToggleSlotAvailability(slotId ?? string.Empty);
        if (!success)
        {
            SessionHelper.FlashWarning(TempData, message);
        }
        return Redirect($"/Admin?section=slots&slotDayFilter={filter}");
    }

    [HttpPost("/Admin/AddSlot")]
    public IActionResult AddSlot(int? dayIndex, string? deptCode, string? doctorName, string? timeHhMm, int? slotDayFilter)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var filter = slotDayFilter ?? 0;
        var (success, message) = _store.AddCustomSlot(
            dayIndex ?? -1,
            deptCode ?? string.Empty,
            doctorName ?? string.Empty,
            timeHhMm ?? string.Empty);
        SetFlash(success, message);
        return Redirect($"/Admin?section=slots&slotDayFilter={filter}");
    }

    [HttpPost("/Admin/ResetSlots")]
    public IActionResult ResetSlots(int? slotDayFilter)
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        var filter = slotDayFilter ?? 0;
        _store.ResetDefaultSlots();
        SessionHelper.FlashSuccess(TempData, "Slot pool restored to the default clinic schedule. Slots with active bookings stay booked.");
        return Redirect($"/Admin?section=slots&slotDayFilter={filter}");
    }

    [HttpPost("/Admin/ResetSystem")]
    public IActionResult ResetSystem()
    {
        var (user, redirect) = RequireAdmin();
        if (redirect is not null || user is null) return redirect!;

        _store.ResetAllSystemData();
        SessionHelper.FlashSuccess(TempData, "All bookings, tickets, notifications and queue data were cleared.");
        return Redirect("/Admin?section=overview");
    }
}
