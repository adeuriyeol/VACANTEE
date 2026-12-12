using Microsoft.AspNetCore.Mvc;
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

    [HttpGet]
    public IActionResult Index(string section = "overview", int slotDayFilter = 0)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account", new { role = "Admin" });
        if (user.Role != "Admin") return RedirectToAction("Index", "Home");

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
            BatchMessage = TempData["BatchMessage"] as string,
            SlotFormMessage = TempData["SlotFormMessage"] as string,
            Appointments = appointments,
            PendingAppointments = appointments.Where(a => a.Status == "Pending").ToList(),
            ApprovedAppointments = appointments.Where(a => a.Status == "Confirmed").ToList(),
            Tickets = tickets,
            PendingTickets = tickets.Where(t => t.Status == "Pending").ToList(),
            QueueState = _store.GetQueueState(),
            CheckedInIds = _store.GetCheckedInIds(),
            AllSlots = allSlots,
            OpenSlots = allSlots.Where(s => !s.IsDisabled).ToList()
        };

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult SwitchDoctor(string doctorName, string section = "overview")
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        if (ClinicCatalogService.Doctors.Any(d => d.Name == doctorName))
        {
            user.Name = doctorName;
            user.DoctorName = doctorName;
            SessionAuthHelper.SetCurrentUser(HttpContext.Session, user);
        }

        return RedirectToAction("Index", new { section });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveAppointment(string id)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ApproveAppointment(id, user.DoctorName ?? user.Name);
        return RedirectToAction("Index", new { section = "overview" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveAllPending()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ApproveAllPendingAppointments(user.DoctorName ?? user.Name);
        return RedirectToAction("Index", new { section = "overview" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ApproveTicket(string ticketId, int? overrideDayIndex, string? overrideSlotId, string? adminNote)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ApproveTicket(ticketId, user.DoctorName ?? user.Name, overrideDayIndex, overrideSlotId, adminNote);
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult DeclineTicket(string ticketId, string? adminNote)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        var doc = user.DoctorName ?? user.Name;
        var note = string.IsNullOrWhiteSpace(adminNote)
            ? $"Reviewed by Dr. {doc}: Requested slot unavailable; please pick another window."
            : adminNote;
        _store.DeclineTicket(ticketId, doc, note);
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult RunAutoApprovalBatch()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        int count = _store.RunAutoApprovalBatch(user.DoctorName ?? user.Name);
        TempData["BatchMessage"] = count > 0
            ? $"Automated approval processed {count} valid {(count == 1 ? "ticket" : "tickets")} without slot conflicts."
            : "No pending tickets qualified for automated approval.";

        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleAutoApproveTickets()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ToggleAutoApproveTickets();
        return RedirectToAction("Index", new { section = "tickets" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleAutoQueue()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ToggleAutoQueue();
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult UpdateQueueInterval(int seconds)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.SetQueueInterval(seconds);
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AdvanceQueue()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.AdvanceQueue();
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetQueue()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ResetQueue();
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AutoCheckInAll()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.AutoCheckInAllConfirmed();
        return RedirectToAction("Index", new { section = "queue" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ToggleSlot(string slotId, int slotDayFilter = 0)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ToggleSlotAvailability(slotId);
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult AddSlot(int dayIndex, string deptCode, string doctorName, string timeHhMm, int slotDayFilter = 0)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        var (_, message) = _store.AddCustomSlot(dayIndex, deptCode, doctorName, timeHhMm);
        TempData["SlotFormMessage"] = message;
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetSlots(int slotDayFilter = 0)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ResetDefaultSlots();
        return RedirectToAction("Index", new { section = "slots", slotDayFilter });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult ResetSystem()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null || user.Role != "Admin") return RedirectToAction("Login", "Account");

        _store.ResetAllSystemData();
        return RedirectToAction("Index", new { section = "overview" });
    }
}
