using System.Text.Json;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

public static class SessionHelper
{
    private const string CurrentUserKey = "CurrentUser";

    private static readonly JsonSerializerOptions SessionJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    public static AuthUser? GetCurrentUser(HttpContext httpContext)
    {
        var json = httpContext.Session.GetString(CurrentUserKey);
        if (string.IsNullOrEmpty(json)) return null;
        try
        {
            return JsonSerializer.Deserialize<AuthUser>(json, SessionJsonOptions);
        }
        catch
        {
            return null;
        }
    }

    public static void SetCurrentUser(HttpContext httpContext, AuthUser user)
    {
        httpContext.Session.SetString(CurrentUserKey, JsonSerializer.Serialize(user, SessionJsonOptions));
    }

    public static void ClearCurrentUser(HttpContext httpContext)
    {
        httpContext.Session.Remove(CurrentUserKey);
    }

    public static void FlashSuccess(ITempDataDictionary tempData, string message) =>
        tempData["Success"] = message;

    public static void FlashWarning(ITempDataDictionary tempData, string message) =>
        tempData["Warning"] = message;

    public static void FlashError(ITempDataDictionary tempData, string message) =>
        tempData["Error"] = message;

    public static PrivacyPolicyViewModel CreateDefaultPrivacyPolicy() => new()
    {
        Title = "Privacy Policy",
        Subtitle = "UP-PGH Outpatient Department · vacanTEE Platform",
        Sections = new List<PrivacyPolicySection>
        {
            new()
            {
                Title = "Local Session & Patient Records",
                Body = "Patient registration profiles, appointments, schedule change tickets, and approval notifications are stored in your clinic session for rapid appointment coordination.",
            },
            new()
            {
                Title = "Doctor Attribution & Audit Trail",
                Body = "Schedule approvals and ticket decisions record the approving UP-PGH attending physician so patients receive verified status alerts.",
            },
            new()
            {
                Title = "Algorithmic Processing",
                Body = "All appointment combinations, recursive waiting times, and induction proofs are computed deterministically on the server from clinic slot timetables without sharing personal identifiers externally.",
            },
        },
    };

    public static WorkspaceShellViewModel BuildShell(AuthUser user, ClinicStateStore store, string activeNav)
    {
        var appointments = store.GetAppointmentsForUser(user);
        var tickets = store.GetTicketsForUser(user);
        var notifications = store.GetNotificationsForUser(user);
        var availableSlots = store.GetAllSlotRecords();
        var userEmailLower = user.Email.Trim().ToLowerInvariant();

        var activeAppointments = store
            .GetAppointments()
            .Where(a => AppointmentStatus.IsActive(a) && a.PatientEmail.Trim().ToLowerInvariant() == userEmailLower)
            .Select(a => new ActiveAppointmentSummary
            {
                Id = a.Id,
                Title = a.Title,
                DeptCode = a.DeptCode,
                PersonInCharge = a.PersonInCharge,
                DayIndex = a.DayIndex,
                DateLabel = a.DateLabel,
                StartMins = a.StartMins,
                DurationMins = a.DurationMins,
                TimeLabel = a.TimeLabel,
                Status = a.Status,
                SlotId = a.SlotId,
            })
            .ToList();

        var parts = user.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var userInitials = parts.Length == 0
            ? "PA"
            : string.Concat(parts.Take(2).Select(p => char.ToUpperInvariant(p[0])));

        return new WorkspaceShellViewModel
        {
            CurrentUser = user,
            ActiveDoctorName = user.DoctorName ?? user.Name,
            IsAdmin = user.Role == "Admin",
            ActiveNav = activeNav,
            Notifications = notifications,
            UnreadNotificationCount = notifications.Count(n => !n.Read),
            PendingTicketCount = tickets.Count(t => t.Status == "Pending"),
            PendingAppointmentCount = appointments.Count(a => a.Status == AppointmentStatus.Pending),
            ScheduleModal = new ScheduleModalViewModel
            {
                InitialDayIndex = 0,
                IsAdminMode = user.Role == "Admin",
                PatientName = user.Name,
                AvailableSlots = availableSlots,
                ActiveAppointments = activeAppointments,
                WeekDays = ClinicCatalogService.WeekDays,
                Doctors = ClinicCatalogService.Doctors,
                Departments = ClinicCatalogService.Departments,
            },
            PrivacyPolicy = CreateDefaultPrivacyPolicy(),
            UserInitials = userInitials,
        };
    }

    public static bool IsLocalUrl(string? url)
    {
        if (string.IsNullOrEmpty(url)) return false;
        return url.StartsWith('/') && !url.StartsWith("//", StringComparison.Ordinal) && !url.StartsWith("/\\", StringComparison.Ordinal);
    }
}
