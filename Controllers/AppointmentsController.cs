using System.Text;
using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class AppointmentsController : Controller
{
    private static readonly HashSet<string> StatusFilters = new(StringComparer.Ordinal)
    {
        "all",
        AppointmentStatus.Confirmed,
        AppointmentStatus.Pending,
        AppointmentStatus.Declined,
        AppointmentStatus.Cancelled,
    };

    private readonly ClinicStateStore _store;

    public AppointmentsController(ClinicStateStore store)
    {
        _store = store;
    }

    [HttpGet("/Appointments")]
    [HttpGet("/Appointments/Index")]
    public IActionResult Index(string? searchQuery, string? statusFilter, string? highlightedId)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var search = searchQuery ?? string.Empty;
        var filter = string.IsNullOrEmpty(statusFilter) || !StatusFilters.Contains(statusFilter) ? "all" : statusFilter;

        var allAppointments = _store.GetAppointmentsForUser(user);
        var filtered = allAppointments.Where(a =>
        {
            if (filter != "all" && a.Status != filter) return false;
            if (!string.IsNullOrWhiteSpace(search))
            {
                var q = search.Trim();
                return a.Title.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                       a.PersonInCharge.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                       (a.SlotId?.Contains(q, StringComparison.OrdinalIgnoreCase) ?? false);
            }
            return true;
        }).ToList();

        var shell = SessionHelper.BuildShell(user, _store, "appointments");
        ViewData["Title"] = "Appointments — vacanTEE";
        ViewData["Shell"] = shell;

        return View("Index", new AppointmentsIndexViewModel
        {
            Shell = shell,
            SearchQuery = search,
            StatusFilter = filter,
            HighlightedId = highlightedId,
            FilteredAppointments = filtered,
            AllAppointments = allAppointments,
            Tickets = _store.GetTicketsForUser(user),
            AvailableSlots = _store.GetAvailableSlotRecords(),
            WeekDays = ClinicCatalogService.WeekDays,
        });
    }

    [HttpPost("/Appointments/Withdraw")]
    public IActionResult Withdraw(string? id)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var (success, message) = _store.WithdrawPendingAppointment(id ?? string.Empty, user);
        if (success)
        {
            SessionHelper.FlashSuccess(TempData, message);
        }
        else
        {
            SessionHelper.FlashWarning(TempData, message);
        }
        return Redirect("/Appointments");
    }

    [HttpPost("/Appointments/FileTicket")]
    public IActionResult FileTicket(string? appointmentId, string? requestType, string? requestedSlotId, string? reason)
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var (ticket, error) = _store.FileTicket(
            user,
            appointmentId ?? string.Empty,
            requestType ?? string.Empty,
            requestedSlotId,
            reason ?? string.Empty);

        if (ticket is null)
        {
            SessionHelper.FlashWarning(TempData, $"Ticket not filed: {error}");
        }
        else if (ticket.Status == "Approved")
        {
            SessionHelper.FlashSuccess(TempData, $"Ticket {ticket.Id} automatically approved.");
        }
        else
        {
            SessionHelper.FlashSuccess(TempData, $"Ticket filed for {ticket.AppointmentTitle}. Pending Admin approval.");
        }

        return Redirect("/Appointments");
    }

    [HttpGet("/Appointments/Export")]
    public IActionResult Export()
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null) return Redirect("/Account/Login");

        var appointments = _store.GetAppointmentsForUser(user);
        var sb = new StringBuilder();
        sb.AppendLine("vacanTEE — Patient Appointment Itinerary");
        sb.AppendLine("UP-PGH Outpatient Department");
        sb.AppendLine("----------------------------------------");

        for (var i = 0; i < appointments.Count; i++)
        {
            var a = appointments[i];
            var statusText = a.Status switch
            {
                AppointmentStatus.Confirmed => "Approved (Locked)",
                AppointmentStatus.Declined => "Declined",
                AppointmentStatus.Cancelled => "Cancelled",
                _ => "Pending Approval",
            };
            var slotSuffix = !string.IsNullOrEmpty(a.SlotId) ? $" | Slot {a.SlotId}" : string.Empty;
            sb.AppendLine($"{i + 1}. {a.Title} ({a.DurationMins} mins) | {a.DateLabel} at {a.TimeLabel} | {a.PersonInCharge} | {statusText}{slotSuffix}");
        }

        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/plain; charset=utf-8", "vacanTEE-itinerary.txt");
    }
}
