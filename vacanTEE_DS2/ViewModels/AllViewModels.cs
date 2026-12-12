using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.ViewModels;

public class WorkspaceShellViewModel
{
    public AuthUser CurrentUser { get; set; } = new();
    public string ActiveDoctorName => CurrentUser.DoctorName ?? CurrentUser.Name;
    public bool IsAdmin => CurrentUser.Role == "Admin";
    public string ActiveNav { get; set; } = "home";
    public List<ClinicNotification> Notifications { get; set; } = new();
    public int UnreadNotificationCount => Notifications.Count(n => !n.Read);
    public int PendingTicketCount { get; set; }
    public int PendingAppointmentCount { get; set; }
    public ScheduleModalViewModel ScheduleModal { get; set; } = new();
    public PrivacyPolicyViewModel PrivacyPolicy { get; set; } = PrivacyPolicyViewModel.CreateDefault();

    public string UserInitials
    {
        get
        {
            var parts = CurrentUser.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length == 0) return "PA";
            return string.Concat(parts.Take(2).Select(p => char.ToUpperInvariant(p[0])));
        }
    }
}

public class ScheduleModalViewModel
{
    public int InitialDayIndex { get; set; }
    public bool IsAdminMode { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays => ClinicCatalogService.WeekDays;
    public IReadOnlyList<ClinicDoctorInfo> Doctors => ClinicCatalogService.Doctors;
    public IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments => ClinicCatalogService.Departments;
}

public class AuthPageViewModel
{
    public string Role { get; set; } = "Patient"; // "Patient" | "Admin"
    public string Mode { get; set; } = "login"; // "login" | "register"
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string SelectedDoctor { get; set; } = ClinicCatalogService.Doctors[0].Name;
    public bool RememberMe { get; set; } = true;
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool OfferCreateAccount { get; set; }
    public IReadOnlyList<ClinicDoctorInfo> Doctors => ClinicCatalogService.Doctors;
    public PrivacyPolicyViewModel PrivacyPolicy { get; set; } = PrivacyPolicyViewModel.CreateDefault();
}

public class ForgotPasswordViewModel
{
    public string? Email { get; set; }
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool SmtpConfigured { get; set; } = true;
}

public class ResetPasswordViewModel
{
    public string? Email { get; set; }
    public string? Code { get; set; }
    public string? Token { get; set; }
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool HasVerifiedLink => !string.IsNullOrWhiteSpace(Token);
}

public interface IHasWorkspaceShell
{
    WorkspaceShellViewModel Shell { get; }
}

public class HomeViewModel : IHasWorkspaceShell
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string FirstName { get; set; } = "Patient";
    public int UpcomingCount { get; set; }
    public int ConfirmedCount { get; set; }
    public int PendingCount { get; set; }
    public List<PatientAppointment> SortedUpcoming { get; set; } = new();
    public PatientAppointment? NextUp { get; set; }
    public HashSet<string> CheckedInIds { get; set; } = new();
    public List<string> PrepTips { get; set; } = new();
}

public class ScheduleViewModel : IHasWorkspaceShell
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string SessionFilter { get; set; } = "all"; // "all" | "morning" | "afternoon"
    public bool ShowOpenOverlay { get; set; }
    public List<PatientAppointment> VisibleAppointments { get; set; } = new();
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays => ClinicCatalogService.WeekDays;
    public int ConfirmedCount { get; set; }
    public int PendingCount { get; set; }
    public int TotalWaitMins { get; set; }
}

public class AppointmentsViewModel : IHasWorkspaceShell
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string SearchQuery { get; set; } = string.Empty;
    public string StatusFilter { get; set; } = "all"; // "all" | "Confirmed" | "Pending"
    public string? HighlightedId { get; set; }
    public string? TicketNotice { get; set; }
    public List<PatientAppointment> FilteredAppointments { get; set; } = new();
    public List<PatientAppointment> AllAppointments { get; set; } = new();
    public List<ScheduleTicket> Tickets { get; set; } = new();
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays => ClinicCatalogService.WeekDays;
}

public class QueueViewModel : IHasWorkspaceShell
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public QueueState QueueState { get; set; } = new();
    public PatientAppointment? NextConfirmed { get; set; }
    public bool IsCheckedIn { get; set; }
    public int PatientsAhead { get; set; }
    public int EstimatedWaitMins { get; set; }
    public List<TestCaseSummaryDto> TestResults { get; set; } = new();
    public string PlainTextReport { get; set; } = string.Empty;
}

public class AdminViewModel : IHasWorkspaceShell
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string Section { get; set; } = "overview"; // "overview" | "tickets" | "queue" | "slots"
    public int SlotDayFilter { get; set; } = 0; // -1 = ALL
    public string? BatchMessage { get; set; }
    public string? SlotFormMessage { get; set; }
    public List<PatientAppointment> Appointments { get; set; } = new();
    public List<PatientAppointment> PendingAppointments { get; set; } = new();
    public List<PatientAppointment> ApprovedAppointments { get; set; } = new();
    public List<ScheduleTicket> Tickets { get; set; } = new();
    public List<ScheduleTicket> PendingTickets { get; set; } = new();
    public QueueState QueueState { get; set; } = new();
    public HashSet<string> CheckedInIds { get; set; } = new();
    public List<ExtendedSlotRecord> AllSlots { get; set; } = new();
    public List<ExtendedSlotRecord> OpenSlots { get; set; } = new();
    public IReadOnlyList<ClinicDoctorInfo> Doctors => ClinicCatalogService.Doctors;
    public IReadOnlyList<WeekDayInfo> WeekDays => ClinicCatalogService.WeekDays;
    public IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments => ClinicCatalogService.Departments;
}

public class PrivacyPolicySection
{
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
}

public class PrivacyPolicyViewModel
{
    public string Title { get; set; } = "Privacy Policy";
    public string Subtitle { get; set; } = "UP-PGH Outpatient Department · vacanTEE Platform";
    public List<PrivacyPolicySection> Sections { get; set; } = new();

    public static PrivacyPolicyViewModel CreateDefault() => new()
    {
        Title = "Privacy Policy",
        Subtitle = "UP-PGH Outpatient Department · vacanTEE Platform",
        Sections =
        [
            new()
            {
                Title = "Local Session & Patient Records",
                Body = "Patient registration profiles, appointments, schedule change tickets, and approval notifications are stored in your clinic session for rapid appointment coordination."
            },
            new()
            {
                Title = "Doctor Attribution & Audit Trail",
                Body = "Schedule approvals and ticket decisions record the approving UP-PGH attending physician so patients receive verified status alerts."
            },
            new()
            {
                Title = "Algorithmic Processing",
                Body = "All appointment combinations, recursive waiting times, and induction proofs are computed deterministically on the ASP.NET Core server from clinic slot timetables without sharing personal identifiers externally."
            }
        ]
    };
}

public class ScheduleComputeRequestDto
{
    public List<string> RequiredDepts { get; set; } = new();
    public int ArrivalMins { get; set; } = 480;
    public int DayIndex { get; set; }
    public string SelectedDoctor { get; set; } = "ALL";
}

public class ScheduleComputeResponseDto
{
    public int ArrivalMins { get; set; }
    public List<string> RequiredDepts { get; set; } = new();
    public Engine1Dto Engine1 { get; set; } = new();
    public Engine2Dto Engine2 { get; set; } = new();
}

public class OptimizeOrderResponseDto
{
    public List<string> BestDepts { get; set; } = new();
    public Engine1Dto Engine1 { get; set; } = new();
    public Engine2Dto Engine2 { get; set; } = new();
    public int TestedOrdersCount { get; set; }
}

public class Engine1Dto
{
    public string Status { get; set; } = "SUCCESS";
    public string? ErrorMessage { get; set; }
    public string FcpCalculation { get; set; } = string.Empty;
    public long FcpTotal { get; set; }
    public string PermutationCalculation { get; set; } = string.Empty;
    public long PermutationTotal { get; set; }
    public string CombinationCalculation { get; set; } = string.Empty;
    public long CombinationTotal { get; set; }
    /// <summary>n: eligible open slots in the required departments at or after arrival.</summary>
    public int EligibleSlotCount { get; set; }
    /// <summary>r: number of procedures requested.</summary>
    public int RequiredCount { get; set; }
    public int ValidCount { get; set; }
}

public class Engine2Dto
{
    public string Status { get; set; } = "SUCCESS";
    public string ErrorMessage { get; set; } = string.Empty;
    public int TotalWaitMins { get; set; }
    public List<string> RecursiveTrace { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
    public StructuralInductionProofDto? StructuralInduction { get; set; }
    public List<EvaluatedScheduleDto> EvaluatedSchedules { get; set; } = new();
}

public class EvaluatedScheduleDto
{
    public int Rank { get; set; }
    public bool IsOptimal { get; set; }
    public int TotalWaitMins { get; set; }
    public int FinishMins { get; set; }
    public string FinishLabel { get; set; } = string.Empty;
    public List<ScheduleStepDto> Steps { get; set; } = new();
    public List<string> RecursiveTrace { get; set; } = new();

    /// <summary>Closed-form sum and zero-delay theorem verification for this schedule.</summary>
    public InductionCheckResult InductionCheck { get; set; } = new();

    /// <summary>Mathematical-induction explanation text for this schedule (one claim per line).</summary>
    public string InductionProofSummary { get; set; } = string.Empty;
}

public class ScheduleStepDto
{
    public int StepNumber { get; set; }
    public string SlotId { get; set; } = string.Empty;
    public string DeptCode { get; set; } = string.Empty;
    public string DeptName { get; set; } = string.Empty;
    public string DeptShortName { get; set; } = string.Empty;
    public string DoctorName { get; set; } = string.Empty;
    public int StartMins { get; set; }
    public int DurationMins { get; set; }
    public string TimeLabel { get; set; } = string.Empty;
    public string TimeRange { get; set; } = string.Empty;
    public int StepWaitMins { get; set; }
    public int CumulativeWaitMins { get; set; }
}

public class StructuralInductionProofDto
{
    public string Property { get; set; } = string.Empty;
    public string BasisStep { get; set; } = string.Empty;
    public string InductiveHypothesis { get; set; } = string.Empty;
    public string StructuralStep { get; set; } = string.Empty;
    public string Conclusion { get; set; } = string.Empty;
}

public class TestCaseSummaryDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? ErrorMessage { get; set; }
    public string FcpCalculation { get; set; } = string.Empty;
    public string PermutationCalculation { get; set; } = string.Empty;
    public string CombinationCalculation { get; set; } = string.Empty;
    public string Engine2Status { get; set; } = string.Empty;
    public int TotalWaitMins { get; set; }
    public bool Passed { get; set; }
}
