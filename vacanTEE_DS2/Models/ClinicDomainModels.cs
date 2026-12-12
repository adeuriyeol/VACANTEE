using vacanTEE_DS2.Data;

namespace vacanTEE_DS2.Models;

public class AuthUser
{
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = "Patient"; // "Patient" | "Admin"
    public string? DoctorName { get; set; }
}

public class RegisteredPatientAccount
{
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Appointment lifecycle states stored in <see cref="PatientAppointment.Status"/>.</summary>
public static class AppointmentStatus
{
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string Declined = "Declined";
    public const string Cancelled = "Cancelled";
}

/// <summary>Notification kinds. Declined notifications share one red style in the UI.</summary>
public static class NotificationKinds
{
    public const string Approved = "approved";
    public const string TicketApproved = "ticket_approved";
    public const string Declined = "ticket_declined";
}

public class ClinicNotification
{
    public string Id { get; set; } = string.Empty;
    /// <summary>Email of the patient this notification is for. Admins see every notification.</summary>
    public string RecipientEmail { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string ApprovedBy { get; set; } = string.Empty;
    public string? PatientName { get; set; }
    public string? AppointmentTitle { get; set; }
    public string Timestamp { get; set; } = string.Empty;
    public bool Read { get; set; }
    public string Kind { get; set; } = "approved"; // "approved" | "ticket_approved" | "ticket_declined"
}

public class PatientAppointment
{
    public string Id { get; set; } = string.Empty;
    public string PatientName { get; set; } = string.Empty;
    /// <summary>Email of the signed-in account that owns this booking (used for ownership checks).</summary>
    public string PatientEmail { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? DeptCode { get; set; }
    public string PersonInCharge { get; set; } = string.Empty;
    public int DurationMins { get; set; }
    public string DateLabel { get; set; } = string.Empty;
    public string MonthShort { get; set; } = "NOV";
    public string DayNum { get; set; } = "23";
    public int DayIndex { get; set; }
    public int StartMins { get; set; }
    public string TimeLabel { get; set; } = string.Empty;
    public string Status { get; set; } = AppointmentStatus.Pending; // Pending | Confirmed | Declined | Cancelled
    /// <summary>Doctor who approved the booking, or reviewed it when it was declined.</summary>
    public string? ApprovedBy { get; set; }
    public string? SlotId { get; set; }
    public int? WaitMins { get; set; }

    /// <summary>True while the booking still holds its slot (Pending or Confirmed).</summary>
    public bool IsActive => Status == AppointmentStatus.Pending || Status == AppointmentStatus.Confirmed;
}

public class ScheduleTicket
{
    public string Id { get; set; } = string.Empty;
    public string AppointmentId { get; set; } = string.Empty;
    public string AppointmentTitle { get; set; } = string.Empty;
    public string PatientName { get; set; } = string.Empty;
    public string PatientEmail { get; set; } = string.Empty;
    public string RequestType { get; set; } = "Reschedule"; // "Reschedule" | "Cancel"
    public string CurrentDateTime { get; set; } = string.Empty;
    public int? RequestedDayIndex { get; set; }
    public int? RequestedStartMins { get; set; }
    public string? RequestedSlotId { get; set; }
    public string RequestedSummary { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending"; // "Pending" | "Approved" | "Declined"
    public string? ApprovedBy { get; set; }
    public string? AdminNote { get; set; }
    public string CreatedAt { get; set; } = string.Empty;
    public bool Automated { get; set; }
}

public class QueueState
{
    public int NowServing { get; set; }
    public int TotalIssued { get; set; }
    public bool AutoAdvanceEnabled { get; set; }
    public int IntervalSeconds { get; set; } = 5;
    public bool AutoApproveTickets { get; set; }
    public string LastUpdatedLabel { get; set; } = "Idle";
}

public class ClinicDoctorInfo
{
    public string Name { get; set; } = string.Empty;
    public string DeptCode { get; set; } = string.Empty;
    public string Specialty { get; set; } = string.Empty;
}

public class ExtendedDepartmentInfo
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ShortName { get; set; } = string.Empty;
    public int DurationMins { get; set; }
    public string PrepInstruction { get; set; } = string.Empty;
}

public class ExtendedSlotRecord
{
    public ClinicSlot Slot { get; set; } = new();
    public string DoctorName { get; set; } = string.Empty;
    public int DayIndex { get; set; }
    public string Session { get; set; } = "Morning OPD";

    /// <summary>Closed by an admin (slot pool toggle). Independent of bookings.</summary>
    public bool IsDisabled { get; set; }

    /// <summary>
    /// False while an active (Pending or Confirmed) appointment holds this slot, so it is hidden from
    /// the schedule modal and calendar. Restored to true when that booking is withdrawn, declined or cancelled.
    /// </summary>
    public bool IsOpen { get; set; } = true;

    /// <summary>True when patients can book the slot: not closed by an admin and not already booked.</summary>
    public bool IsBookable => IsOpen && !IsDisabled;

    public string CompactTimeRange => ClinicSlotFormatting.CompactRange(Slot.StartMins, Slot.DurationMins);
}

public class WeekDayInfo
{
    public int Index { get; set; }
    public string Short { get; set; } = string.Empty;
    public string Day { get; set; } = string.Empty;
    public string Full { get; set; } = string.Empty;
    public string ShortDate { get; set; } = string.Empty;
    public string FullDate { get; set; } = string.Empty;
}

public static class ClinicSlotFormatting
{
    public static string TrimLeadingZero(string label)
    {
        if (string.IsNullOrEmpty(label)) return label;
        return label.StartsWith('0') ? label[1..] : label;
    }

    public static string CompactRange(int startMins, int durationMins)
    {
        var startStr = TrimLeadingZero(ClinicMockData.FormatMinutesTo12Hour(startMins));
        var endStr = TrimLeadingZero(ClinicMockData.FormatMinutesTo12Hour(startMins + durationMins));
        if (startStr.Length >= 3 && endStr.Length >= 3 && startStr[^2..] == endStr[^2..])
        {
            return $"{startStr[..^3]} - {endStr}";
        }
        return $"{startStr} - {endStr}";
    }
}
