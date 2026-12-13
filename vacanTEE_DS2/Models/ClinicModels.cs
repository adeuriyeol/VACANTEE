using System.Text.Json.Serialization;

namespace vacanTEE_DS2.Models;

public sealed class ClinicSlot
{
    public string SlotId { get; set; } = string.Empty;
    public string DeptCode { get; set; } = string.Empty;
    public string DeptName { get; set; } = string.Empty;
    public int StartMins { get; set; }
    public int DurationMins { get; set; }
    public string TimeLabel { get; set; } = string.Empty;
}

public sealed class DepartmentInfo
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int DurationMins { get; set; }
}

public sealed class Engine1Result
{
    public string Status { get; set; } = "SUCCESS";
    public string? ErrorMessage { get; set; }
    public int RequiredCount { get; set; }
    public int EligibleSlotCount { get; set; }
    public long FcpTotal { get; set; }
    public string FcpCalculation { get; set; } = string.Empty;
    public long PermutationTotal { get; set; }
    public string PermutationCalculation { get; set; } = string.Empty;
    public long CombinationTotal { get; set; }
    public string CombinationCalculation { get; set; } = string.Empty;
    public List<string> DepartmentsWithoutSlots { get; set; } = new();
    public int ValidCount { get; set; }
    public List<List<ClinicSlot>> ValidSchedules { get; set; } = new();
}

public sealed class ScheduleStep
{
    public int StepNumber { get; set; }
    public ClinicSlot Slot { get; set; } = new();
    public string DeptName { get; set; } = string.Empty;
    public string TimeRange { get; set; } = string.Empty;
    public int CumulativeWaitMins { get; set; }
    public int StepWaitMins { get; set; }
}

public sealed class InductionCheckResult
{
    public List<int> StepWaits { get; set; } = new();
    public int ClosedFormSum { get; set; }
    public int RecursiveTotal { get; set; }
    public bool ClosedFormMatches { get; set; }
    public string ClosedFormExplanation { get; set; } = string.Empty;
    public bool IsContiguous { get; set; }
    public bool ZeroDelayTheoremHolds { get; set; }
    public string ZeroDelayExplanation { get; set; } = string.Empty;
}

public sealed class RankedSchedule
{
    public int Rank { get; set; }
    public bool IsOptimal { get; set; }
    public int TotalWaitMins { get; set; }
    public int FinishMins { get; set; }
    public List<ScheduleStep> Steps { get; set; } = new();
    public List<string> RecursiveTrace { get; set; } = new();
    public InductionCheckResult InductionCheck { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
}

public sealed class Engine2Result
{
    public string Status { get; set; } = "SUCCESS";
    public string ErrorMessage { get; set; } = string.Empty;
    public List<ScheduleStep> OptimalSchedule { get; set; } = new();
    public int TotalWaitMins { get; set; }
    public List<string> RecursiveTrace { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
    public InductionCheckResult? InductionCheck { get; set; }
    public List<RankedSchedule> RankedSchedules { get; set; } = new();
}

public sealed class AuthUser
{
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = "Patient";
    public string? DoctorName { get; set; }
}

public sealed class RegisteredPatientAccount
{
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public static class AppointmentStatus
{
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string Declined = "Declined";
    public const string Cancelled = "Cancelled";

    public static bool IsActive(PatientAppointment apt) =>
        apt.Status == Pending || apt.Status == Confirmed;
}

public static class NotificationKinds
{
    public const string Approved = "approved";
    public const string TicketApproved = "ticket_approved";
    public const string Declined = "ticket_declined";
}

public sealed class ClinicNotification
{
    public string Id { get; set; } = string.Empty;
    public string RecipientEmail { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string ApprovedBy { get; set; } = string.Empty;
    public string? PatientName { get; set; }
    public string? AppointmentTitle { get; set; }
    public string Timestamp { get; set; } = string.Empty;
    public bool Read { get; set; }
    public string Kind { get; set; } = NotificationKinds.Approved;
}

public sealed class PatientAppointment
{
    public string Id { get; set; } = string.Empty;
    public string PatientName { get; set; } = string.Empty;
    public string PatientEmail { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? DeptCode { get; set; }
    public string PersonInCharge { get; set; } = string.Empty;
    public int DurationMins { get; set; }
    public string DateLabel { get; set; } = string.Empty;
    public string MonthShort { get; set; } = string.Empty;
    public string DayNum { get; set; } = string.Empty;
    public int DayIndex { get; set; }
    public int StartMins { get; set; }
    public string TimeLabel { get; set; } = string.Empty;
    public string Status { get; set; } = AppointmentStatus.Pending;
    public string? ApprovedBy { get; set; }
    public string? SlotId { get; set; }
    public int? WaitMins { get; set; }
}

public sealed class ScheduleTicket
{
    public string Id { get; set; } = string.Empty;
    public string AppointmentId { get; set; } = string.Empty;
    public string AppointmentTitle { get; set; } = string.Empty;
    public string PatientName { get; set; } = string.Empty;
    public string PatientEmail { get; set; } = string.Empty;
    public string RequestType { get; set; } = "Reschedule";
    public string CurrentDateTime { get; set; } = string.Empty;
    public int? RequestedDayIndex { get; set; }
    public int? RequestedStartMins { get; set; }
    public string? RequestedSlotId { get; set; }
    public string RequestedSummary { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public string? ApprovedBy { get; set; }
    public string? AdminNote { get; set; }
    public string CreatedAt { get; set; } = string.Empty;
    public bool Automated { get; set; }
}

public sealed class QueueState
{
    public int NowServing { get; set; }
    public int TotalIssued { get; set; }
    public bool AutoAdvanceEnabled { get; set; }
    public int IntervalSeconds { get; set; } = 5;
    public bool AutoApproveTickets { get; set; }
    public string LastUpdatedLabel { get; set; } = "Idle";
}

public sealed class ClinicDoctorInfo
{
    public string Name { get; set; } = string.Empty;
    public string DeptCode { get; set; } = string.Empty;
    public string Specialty { get; set; } = string.Empty;
}

public sealed class ExtendedDepartmentInfo
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ShortName { get; set; } = string.Empty;
    public int DurationMins { get; set; }
    public string PrepInstruction { get; set; } = string.Empty;
}

public sealed class ExtendedSlotRecord
{
    public ClinicSlot Slot { get; set; } = new();
    public string DoctorName { get; set; } = string.Empty;
    public int DayIndex { get; set; }
    public string Session { get; set; } = string.Empty;
    public bool IsDisabled { get; set; }
    public bool IsOpen { get; set; }
    public bool IsBookable { get; set; }
    public string CompactTimeRange { get; set; } = string.Empty;
}

public sealed class WeekDayInfo
{
    public int Index { get; set; }
    public string Short { get; set; } = string.Empty;
    public string Day { get; set; } = string.Empty;
    public string MonthShort { get; set; } = string.Empty;
    public int Year { get; set; }
    public string Full { get; set; } = string.Empty;
    public string ShortDate { get; set; } = string.Empty;
    public string FullDate { get; set; } = string.Empty;
}

public sealed class PrivacyPolicySection
{
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
}

public sealed class PrivacyPolicyViewModel
{
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public List<PrivacyPolicySection> Sections { get; set; } = new();
}

public sealed class ActiveAppointmentSummary
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? DeptCode { get; set; }
    public string PersonInCharge { get; set; } = string.Empty;
    public int DayIndex { get; set; }
    public string DateLabel { get; set; } = string.Empty;
    public int StartMins { get; set; }
    public int DurationMins { get; set; }
    public string TimeLabel { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? SlotId { get; set; }
}

public sealed class ScheduleModalViewModel
{
    public int InitialDayIndex { get; set; }
    public bool IsAdminMode { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public List<ActiveAppointmentSummary> ActiveAppointments { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays { get; set; } = Array.Empty<WeekDayInfo>();
    public IReadOnlyList<ClinicDoctorInfo> Doctors { get; set; } = Array.Empty<ClinicDoctorInfo>();
    public IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments { get; set; } =
        new Dictionary<string, ExtendedDepartmentInfo>();
}

public sealed class WorkspaceShellViewModel
{
    public AuthUser CurrentUser { get; set; } = new();
    public string ActiveDoctorName { get; set; } = string.Empty;
    public bool IsAdmin { get; set; }
    public string ActiveNav { get; set; } = string.Empty;
    public List<ClinicNotification> Notifications { get; set; } = new();
    public int UnreadNotificationCount { get; set; }
    public int PendingTicketCount { get; set; }
    public int PendingAppointmentCount { get; set; }
    public ScheduleModalViewModel ScheduleModal { get; set; } = new();
    public PrivacyPolicyViewModel PrivacyPolicy { get; set; } = new();
    public string UserInitials { get; set; } = "PA";
}

// ---------- API DTOs ----------

public sealed class Engine1Dto
{
    public string Status { get; set; } = "SUCCESS";
    public string? ErrorMessage { get; set; }
    public string FcpCalculation { get; set; } = string.Empty;
    public long FcpTotal { get; set; }
    public string PermutationCalculation { get; set; } = string.Empty;
    public long PermutationTotal { get; set; }
    public string CombinationCalculation { get; set; } = string.Empty;
    public long CombinationTotal { get; set; }
    public int EligibleSlotCount { get; set; }
    public int RequiredCount { get; set; }
    public int ValidCount { get; set; }
}

public sealed class ScheduleStepDto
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

public sealed class StructuralInductionProofDto
{
    public string Property { get; set; } = string.Empty;
    public string BasisStep { get; set; } = string.Empty;
    public string InductiveHypothesis { get; set; } = string.Empty;
    public string StructuralStep { get; set; } = string.Empty;
    public string Conclusion { get; set; } = string.Empty;
}

public sealed class EvaluatedScheduleDto
{
    public int Rank { get; set; }
    public bool IsOptimal { get; set; }
    public int TotalWaitMins { get; set; }
    public int FinishMins { get; set; }
    public string FinishLabel { get; set; } = string.Empty;
    public List<ScheduleStepDto> Steps { get; set; } = new();
    public List<string> RecursiveTrace { get; set; } = new();
    public InductionCheckResult InductionCheck { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
}

public sealed class Engine2Dto
{
    public string Status { get; set; } = "SUCCESS";
    public string ErrorMessage { get; set; } = string.Empty;
    public int TotalWaitMins { get; set; }
    public List<string> RecursiveTrace { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
    public StructuralInductionProofDto? StructuralInduction { get; set; }
    public List<EvaluatedScheduleDto> EvaluatedSchedules { get; set; } = new();
}

public sealed class Engine1SummaryDto
{
    public long FcpTotal { get; set; }
    public long PermutationTotal { get; set; }
    public long CombinationTotal { get; set; }
    public int ValidCount { get; set; }
}

public sealed class SuggestedCombinationDto
{
    public int SuggestionRank { get; set; }
    public List<string> DeptOrder { get; set; } = new();
    public string Label { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public bool IsExactUserOrder { get; set; }
    public bool IsZeroWait { get; set; }
    public EvaluatedScheduleDto Schedule { get; set; } = new();
    public Engine1SummaryDto Engine1Summary { get; set; } = new();
}

public sealed class ScheduleComputeRequestDto
{
    public List<string>? RequiredDepts { get; set; }
    public int? ArrivalMins { get; set; }
    public int? DayIndex { get; set; }
    public string? SelectedDoctor { get; set; }
}

public sealed class AlternativeDaySuggestionDto
{
    public int DayIndex { get; set; }
    public string ShortDate { get; set; } = string.Empty;
    public string FullDate { get; set; } = string.Empty;
    public int TotalWaitMins { get; set; }
    public string FinishLabel { get; set; } = string.Empty;
    public List<string> DeptOrder { get; set; } = new();
    public string StopSummary { get; set; } = string.Empty;
}

public sealed class RemainingDeptSlotDto
{
    public string DeptCode { get; set; } = string.Empty;
    public string DeptShortName { get; set; } = string.Empty;
    public int OpenCount { get; set; }
    public string FirstSlotId { get; set; } = string.Empty;
    public string FirstTimeRange { get; set; } = string.Empty;
    public string DoctorName { get; set; } = string.Empty;
}

public sealed class UnavailableDeptInfoDto
{
    public string DeptCode { get; set; } = string.Empty;
    public string DeptShortName { get; set; } = string.Empty;
    public string Reason { get; set; } = "no_slots";
    public int TakenCount { get; set; }
    public int ClosedCount { get; set; }
}

public sealed class PartialBookingOptionDto
{
    public List<string> DeptOrder { get; set; } = new();
    public List<string> DeptLabels { get; set; } = new();
    public EvaluatedScheduleDto Schedule { get; set; } = new();
    public string SummaryLabel { get; set; } = string.Empty;
}

public sealed class SeparateBookingOptionsDto
{
    public List<RemainingDeptSlotDto> AvailableDepts { get; set; } = new();
    public List<UnavailableDeptInfoDto> UnavailableDepts { get; set; } = new();
    public PartialBookingOptionDto? PartialPlan { get; set; }
}

public sealed class ScheduleComputeResponseDto
{
    public int ArrivalMins { get; set; }
    public List<string> RequiredDepts { get; set; } = new();
    public Engine1Dto Engine1 { get; set; } = new();
    public Engine2Dto Engine2 { get; set; } = new();
    public List<SuggestedCombinationDto> SuggestedCombinations { get; set; } = new();
    public List<AlternativeDaySuggestionDto> AlternativeDays { get; set; } = new();
    public SeparateBookingOptionsDto? SeparateBookingOptions { get; set; }
    public string? AvailabilityNotice { get; set; }
}

public sealed class OptimizeOrderResponseDto
{
    public List<string> BestDepts { get; set; } = new();
    public Engine1Dto Engine1 { get; set; } = new();
    public Engine2Dto Engine2 { get; set; } = new();
    public int TestedOrdersCount { get; set; }
    public List<SuggestedCombinationDto> SuggestedCombinations { get; set; } = new();
    public List<AlternativeDaySuggestionDto> AlternativeDays { get; set; } = new();
    public SeparateBookingOptionsDto? SeparateBookingOptions { get; set; }
    public string? AvailabilityNotice { get; set; }
}

public sealed class TestCaseSummaryDto
{
    public string Id { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public bool IsCoreValidation { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string InputSummary { get; set; } = string.Empty;
    public string ExpectedOutput { get; set; } = string.Empty;
    public string ActualOutput { get; set; } = string.Empty;
    public string PlainScenario { get; set; } = string.Empty;
    public string PlainInput { get; set; } = string.Empty;
    public string PlainExpected { get; set; } = string.Empty;
    public string PlainActual { get; set; } = string.Empty;
    public string PlainWhyMatters { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? ErrorMessage { get; set; }
    public string FcpCalculation { get; set; } = string.Empty;
    public string PermutationCalculation { get; set; } = string.Empty;
    public string CombinationCalculation { get; set; } = string.Empty;
    public string Engine2Status { get; set; } = string.Empty;
    public int TotalWaitMins { get; set; }
    public bool Passed { get; set; }
}

// ---------- MVC ViewModels ----------

public sealed class LoginViewModel
{
    public string Role { get; set; } = "Patient";
    public string Mode { get; set; } = "login";
    public string Email { get; set; } = string.Empty;
    public string SelectedDoctor { get; set; } = string.Empty;
    public bool RememberMe { get; set; } = true;
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool OfferCreateAccount { get; set; }
    public IReadOnlyList<ClinicDoctorInfo> Doctors { get; set; } = Array.Empty<ClinicDoctorInfo>();
    public PrivacyPolicyViewModel PrivacyPolicy { get; set; } = new();
}

public sealed class RegisterViewModel
{
    public string Role { get; set; } = "Patient";
    public string Mode { get; set; } = "register";
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public bool RememberMe { get; set; } = true;
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
}

public sealed class ForgotPasswordViewModel
{
    public string Email { get; set; } = string.Empty;
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool SmtpConfigured { get; set; }
}

public sealed class ResetPasswordViewModel
{
    public string Email { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
    public string? ErrorMessage { get; set; }
    public string? InfoMessage { get; set; }
    public bool HasVerifiedLink { get; set; }
}

public sealed class HomeIndexViewModel
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string FirstName { get; set; } = "Patient";
    public string TodayLabel { get; set; } = string.Empty;
    public int UpcomingCount { get; set; }
    public int ConfirmedCount { get; set; }
    public int PendingCount { get; set; }
    public List<PatientAppointment> SortedUpcoming { get; set; } = new();
    public PatientAppointment? NextUp { get; set; }
    public HashSet<string> CheckedInIds { get; set; } = new();
    public List<string> PrepTips { get; set; } = new();
}

public sealed class ScheduleIndexViewModel
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string SessionFilter { get; set; } = "all";
    public bool ShowOpenOverlay { get; set; }
    public List<PatientAppointment> VisibleAppointments { get; set; } = new();
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays { get; set; } = Array.Empty<WeekDayInfo>();
    public IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments { get; set; } =
        new Dictionary<string, ExtendedDepartmentInfo>();
    public string WeekRangeLabel { get; set; } = string.Empty;
    public int ConfirmedCount { get; set; }
    public int PendingCount { get; set; }
    public int TotalWaitMins { get; set; }
}

public sealed class AppointmentsIndexViewModel
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string SearchQuery { get; set; } = string.Empty;
    public string StatusFilter { get; set; } = "all";
    public string? HighlightedId { get; set; }
    public List<PatientAppointment> FilteredAppointments { get; set; } = new();
    public List<PatientAppointment> AllAppointments { get; set; } = new();
    public List<ScheduleTicket> Tickets { get; set; } = new();
    public List<ExtendedSlotRecord> AvailableSlots { get; set; } = new();
    public IReadOnlyList<WeekDayInfo> WeekDays { get; set; } = Array.Empty<WeekDayInfo>();
}

public sealed class QueueIndexViewModel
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

public sealed class AdminIndexViewModel
{
    public WorkspaceShellViewModel Shell { get; set; } = new();
    public string Section { get; set; } = "overview";
    public string SlotsTab { get; set; } = "pool";
    public int SlotDayFilter { get; set; }
    public List<PatientAppointment> Appointments { get; set; } = new();
    public List<PatientAppointment> PendingAppointments { get; set; } = new();
    public List<PatientAppointment> ApprovedAppointments { get; set; } = new();
    public List<ScheduleTicket> Tickets { get; set; } = new();
    public List<ScheduleTicket> PendingTickets { get; set; } = new();
    public QueueState QueueState { get; set; } = new();
    public HashSet<string> CheckedInIds { get; set; } = new();
    public List<ExtendedSlotRecord> AllSlots { get; set; } = new();
    public List<ExtendedSlotRecord> OpenSlots { get; set; } = new();
    public IReadOnlyList<ClinicDoctorInfo> Doctors { get; set; } = Array.Empty<ClinicDoctorInfo>();
    public IReadOnlyList<WeekDayInfo> WeekDays { get; set; } = Array.Empty<WeekDayInfo>();
    public string ShortWeekRangeLabel { get; set; } = string.Empty;
    public IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments { get; set; } =
        new Dictionary<string, ExtendedDepartmentInfo>();
    public List<TestCaseSummaryDto> TestResults { get; set; } = new();
}

public sealed class ErrorViewModel
{
    public string? RequestId { get; set; }
    public bool ShowRequestId => !string.IsNullOrEmpty(RequestId);
}
