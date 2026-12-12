using System.Text;
using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class AppointmentsController : Controller
{
    private readonly ClinicStateStore _store;

    public AppointmentsController(ClinicStateStore store)
    {
        _store = store;
    }

    [HttpGet]
    public IActionResult Index(
        string searchQuery = "",
        string statusFilter = "all",
        string? highlightedId = null)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var allAppointments = _store.GetAppointments();
        var filtered = allAppointments.Where(a =>
        {
            if (statusFilter != "all" && a.Status != statusFilter) return false;
            if (!string.IsNullOrWhiteSpace(searchQuery))
            {
                var q = searchQuery.Trim();
                return a.Title.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || a.PersonInCharge.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || (a.SlotId?.Contains(q, StringComparison.OrdinalIgnoreCase) ?? false);
            }
            return true;
        }).ToList();

        var vm = new AppointmentsViewModel
        {
            Shell = SessionAuthHelper.BuildShell(user, _store, "appointments"),
            SearchQuery = searchQuery,
            StatusFilter = statusFilter,
            HighlightedId = highlightedId,
            TicketNotice = TempData["TicketNotice"] as string ?? TempData["ScheduleNotice"] as string,
            FilteredAppointments = filtered,
            AllAppointments = allAppointments,
            Tickets = _store.GetTickets(),
            AvailableSlots = _store.GetAvailableSlotRecords()
        };

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Withdraw(string id)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        _store.WithdrawPendingAppointment(id);
        return RedirectToAction("Index");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult FileTicket(
        string appointmentId,
        string requestType,
        int? requestedDayIndex,
        string? requestedSlotId,
        string reason)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        if (!string.IsNullOrWhiteSpace(reason))
        {
            var ticket = _store.FileTicket(appointmentId, requestType, requestedDayIndex, requestedSlotId, reason);
            if (ticket is not null)
            {
                TempData["TicketNotice"] = ticket.Status == "Approved"
                    ? $"Ticket {ticket.Id} automatically approved."
                    : $"Ticket filed for {ticket.AppointmentTitle}. Pending Admin approval.";
            }
        }

        return RedirectToAction("Index");
    }

    [HttpGet]
    public IActionResult Export()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var appointments = _store.GetAppointments();
        var sb = new StringBuilder();
        sb.AppendLine("vacanTEE — Patient Appointment Itinerary");
        sb.AppendLine("UP-PGH Outpatient Department");
        sb.AppendLine("----------------------------------------");
        for (int i = 0; i < appointments.Count; i++)
        {
            var a = appointments[i];
            var statusText = a.Status == "Confirmed" ? "Approved (Locked)" : "Pending Approval";
            var slotSuffix = string.IsNullOrEmpty(a.SlotId) ? "" : $" | Slot {a.SlotId}";
            sb.AppendLine($"{i + 1}. {a.Title} ({a.DurationMins} mins) | {a.DateLabel} at {a.TimeLabel} | {a.PersonInCharge} | {statusText}{slotSuffix}");
        }

        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/plain; charset=utf-8", "vacanTEE-itinerary.txt");
    }
}
