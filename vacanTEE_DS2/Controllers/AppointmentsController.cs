using System.Text;
using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers;

public class AppointmentsController : Controller
{
    private static readonly string[] StatusFilters =
    [
        "all",
        AppointmentStatus.Confirmed,
        AppointmentStatus.Pending,
        AppointmentStatus.Declined,
        AppointmentStatus.Cancelled
    ];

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

        if (!StatusFilters.Contains(statusFilter))
        {
            statusFilter = "all";
        }

        // Scoped to the signed-in patient (admins see everything).
        var allAppointments = _store.GetAppointmentsForUser(user);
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
            FilteredAppointments = filtered,
            AllAppointments = allAppointments,
            Tickets = _store.GetTicketsForUser(user),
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

        var (success, message) = _store.WithdrawPendingAppointment(id, user);
        if (success)
        {
            TempData.Success(message);
        }
        else
        {
            TempData.Warning(message);
        }

        return RedirectToAction("Index");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult FileTicket(
        string appointmentId,
        string requestType,
        string? requestedSlotId,
        string reason)
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var (ticket, error) = _store.FileTicket(user, appointmentId, requestType, requestedSlotId, reason);
        if (ticket is null)
        {
            TempData.Warning($"Ticket not filed: {error}");
        }
        else if (ticket.Status == "Approved")
        {
            TempData.Success($"Ticket {ticket.Id} automatically approved.");
        }
        else
        {
            TempData.Success($"Ticket filed for {ticket.AppointmentTitle}. Pending Admin approval.");
        }

        return RedirectToAction("Index");
    }

    [HttpGet]
    public IActionResult Export()
    {
        var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
        if (user is null) return RedirectToAction("Login", "Account");

        var appointments = _store.GetAppointmentsForUser(user);
        var sb = new StringBuilder();
        sb.AppendLine("vacanTEE — Patient Appointment Itinerary");
        sb.AppendLine("UP-PGH Outpatient Department");
        sb.AppendLine("----------------------------------------");
        for (int i = 0; i < appointments.Count; i++)
        {
            var a = appointments[i];
            var statusText = a.Status switch
            {
                AppointmentStatus.Confirmed => "Approved (Locked)",
                AppointmentStatus.Declined => "Declined",
                AppointmentStatus.Cancelled => "Cancelled",
                _ => "Pending Approval"
            };
            var slotSuffix = string.IsNullOrEmpty(a.SlotId) ? "" : $" | Slot {a.SlotId}";
            sb.AppendLine($"{i + 1}. {a.Title} ({a.DurationMins} mins) | {a.DateLabel} at {a.TimeLabel} | {a.PersonInCharge} | {statusText}{slotSuffix}");
        }

        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/plain; charset=utf-8", "vacanTEE-itinerary.txt");
    }
}
