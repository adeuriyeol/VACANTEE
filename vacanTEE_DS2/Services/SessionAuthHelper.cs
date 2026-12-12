using System.Text.Json;
using Microsoft.AspNetCore.Http;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Services;

public static class SessionAuthHelper
{
    public const string UserSessionKey = "vacanTEE_CurrentUser";

    public static AuthUser? GetCurrentUser(ISession session)
    {
        var json = session.GetString(UserSessionKey);
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            return JsonSerializer.Deserialize<AuthUser>(json);
        }
        catch
        {
            return null;
        }
    }

    public static void SetCurrentUser(ISession session, AuthUser user)
    {
        session.SetString(UserSessionKey, JsonSerializer.Serialize(user));
    }

    public static void ClearCurrentUser(ISession session)
    {
        session.Remove(UserSessionKey);
    }

    public static WorkspaceShellViewModel BuildShell(
        AuthUser user,
        ClinicStateStore store,
        string activeNav)
    {
        // Patients only see their own records; admins see the whole clinic.
        var appointments = store.GetAppointmentsForUser(user);
        var tickets = store.GetTicketsForUser(user);
        var availableSlots = store.GetAvailableSlotRecords();

        return new WorkspaceShellViewModel
        {
            CurrentUser = user,
            ActiveNav = activeNav,
            Notifications = store.GetNotificationsForUser(user),
            PendingTicketCount = tickets.Count(t => t.Status == "Pending"),
            PendingAppointmentCount = appointments.Count(a => a.Status == AppointmentStatus.Pending),
            ScheduleModal = new ScheduleModalViewModel
            {
                InitialDayIndex = 0,
                IsAdminMode = user.Role == "Admin",
                PatientName = user.Name,
                AvailableSlots = availableSlots
            },
            PrivacyPolicy = PrivacyPolicyViewModel.CreateDefault()
        };
    }
}
