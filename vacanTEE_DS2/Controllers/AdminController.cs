using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class AdminController : Controller
{
    private readonly ClinicStateStore _store;

    public AdminController(ClinicStateStore store)
    {
        _store = store;
    }

    /// <summary>
    /// Returns the signed-in admin, or null with a clean redirect: login for anonymous visitors,
    /// home with a warning banner for signed-in patients.
    /// </summary>
    private AuthUser? RequireAdmin(out IActionResult? denied)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null)
        {
            denied = RedirectToAction("Login", "Account", new { role = "Admin" });
            return null;
        }

        if (user.Role != "Admin")
        {
            TempData.Warning("Admin access is required for that action.");
            denied = RedirectToAction("Index", "Home");
            return null;
        }

        denied = null;
        return user;
    }

    private void Flash(bool success, string message)
    {
        if (success)
        {
            TempData.Success(message);
        }
        else
        {
            TempData.Warning(message);
        }
    }

    [HttpGet]
    public IActionResult Index(string section = "overview", int slotDayFilter = 0)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var appointments = _store.GetAppointments();
        var tickets = _store.GetTickets();
        var allSlots = _store.GetAllSlotRecords();

        var normalizedSection = section switch
        {
            "tickets" or "queue" or "slots" => section,
            _ => "overview"
        };

        var vm = new AdminViewModel
        {
            Shell = SessionAuthHelper.BuildShell(user, _store, $"admin-{normalizedSection}"),
            Section = normalizedSection,
            SlotDayFilter = slotDayFilter,
            Appointments = appointments,
            PendingAppointments = appointments.Where(a => a.Status == AppointmentStatus.Pending).ToList(),
            ApprovedAppointments = appointments.Where(a => a.Status == AppointmentStatus.Confirmed).ToList(),
            Tickets = tickets,
            PendingTickets = tickets.Where(t => t.Status == "Pending").ToList(),
            QueueState = _store.GetQueueState(),
            CheckedInIds = _store.GetCheckedInIds(),
            AllSlots = allSlots,
            OpenSlots = allSlots.Where(s => s.IsBookable).ToList()
        };

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult SwitchDoctor(string doctorName, string section = "overview")
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        if (ClinicCatalogService.Doctors.Any(d => d.Name == doctorName))
        {
            user.Name = doctorName;
            user.DoctorName = doctorName;
            SessionAuthHelper.SetCurrentUser(HttpContext.Session, user);
        }
        else
        {
            TempData.Error("Unknown doctor. The approving doctor was not changed.");
        }

        return RedirectToAction("Index", new { section });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveAppointment(string id)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.ApproveAppointment(id, user.DoctorName ?? user.Name);
        Flash(success, message);
        return RedirectToAction("Index", new { section = "overview" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult DeclineAppointment(string id, string? note = null)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.DeclineAppointment(id, user.DoctorName ?? user.Name, note);
        Flash(success, message);
        return RedirectToAction("Index", new { section = "overview" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveAllPending()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        int count = _store.ApproveAllPendingAppointments(user.DoctorName ?? user.Name);
        Flash(count > 0, count > 0
            ? $"Approved {count} pending {(count == 1 ? "booking" : "bookings")}."
            : "There are no pending bookings to approve.");
        return RedirectToAction("Index", new { section = "overview" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveTicket(string ticketId, string? overrideSlotId, string? adminNote)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.ApproveTicket(ticketId, user.DoctorName ?? user.Name, overrideSlotId, adminNote);
        Flash(success, message);
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult DeclineTicket(string ticketId, string? adminNote)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var doc = user.DoctorName ?? user.Name;
        var note = string.IsNullOrWhiteSpace(adminNote)
            ? $"Reviewed by Dr. {doc}: Requested slot unavailable; please pick another window."
            : adminNote;
        var (success, message) = _store.DeclineTicket(ticketId, doc, note);
        Flash(success, message);
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult RunAutoApprovalBatch()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        int count = _store.RunAutoApprovalBatch(user.DoctorName ?? user.Name);
        Flash(count > 0, count > 0
            ? $"Automated approval processed {count} valid {(count == 1 ? "ticket" : "tickets")} without slot conflicts."
            : "No pending tickets qualified for automated approval.");

        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleAutoApproveTickets()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.ToggleAutoApproveTickets();
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleAutoQueue()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.ToggleAutoQueue();
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult UpdateQueueInterval(int seconds)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.SetQueueInterval(seconds);
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AdvanceQueue()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.AdvanceQueue();
        if (!success)
        {
            TempData.Warning(message);
        }
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetQueue()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.ResetQueue();
        TempData.Success("Queue reset. Ticket numbering restarted from 0.");
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AutoCheckInAll()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        int added = _store.AutoCheckInAllConfirmed();
        Flash(added > 0, added > 0
            ? $"Checked in {added} approved {(added == 1 ? "appointment" : "appointments")}."
            : "No approved appointments are waiting to be checked in.");
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleSlot(string slotId, int slotDayFilter = 0)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.ToggleSlotAvailability(slotId);
        if (!success)
        {
            TempData.Warning(message);
        }
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AddSlot(int dayIndex, string deptCode, string doctorName, string timeHhMm, int slotDayFilter = 0)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        var (success, message) = _store.AddCustomSlot(dayIndex, deptCode, doctorName, timeHhMm);
        Flash(success, message);
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetSlots(int slotDayFilter = 0)
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.ResetDefaultSlots();
        TempData.Success("Slot pool restored to the default clinic schedule. Slots with active bookings stay booked.");
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetSystem()
    {
        var user = RequireAdmin(out var denied);
        if (user is null) return denied!;

        _store.ResetAllSystemData();
        TempData.Success("All bookings, tickets, notifications and queue data were cleared.");
        return RedirectToAction("Index", new { section = "overview" });
    }
}
