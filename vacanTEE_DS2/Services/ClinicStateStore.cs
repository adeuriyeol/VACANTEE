using System.Security.Cryptography;
using System.Text;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

/// <summary>
/// Server-side in-memory clinic operational store (accounts, bookings, tickets, notifications, queue state, and slot catalog).
/// Replaces browser localStorage state for pure ASP.NET Core MVC execution.
/// </summary>
public class ClinicStateStore
{
    private sealed class PasswordResetChallenge
    {
        public string Email { get; init; } = string.Empty;
        public byte[] CodeHash { get; init; } = [];
        public byte[] TokenHash { get; init; } = [];
        public DateTime ExpiresAtUtc { get; init; }
        public int Attempts { get; set; }
    }

    private readonly object _lock = new();
    private readonly List<RegisteredPatientAccount> _accounts = new();
    private readonly Dictionary<string, PasswordResetChallenge> _resetChallenges = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<PatientAppointment> _appointments = new();
    private readonly List<ScheduleTicket> _tickets = new();
    private readonly List<ClinicNotification> _notifications = new();
    private readonly HashSet<string> _checkedInIds = new();
    private List<ExtendedSlotRecord> _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
    private QueueState _queueState = new();
    private DateTime _lastAutoAdvanceUtc = DateTime.UtcNow;

    public RegisteredPatientAccount? FindAccountByEmail(string email)
    {
        lock (_lock)
        {
            return _accounts.FirstOrDefault(a =>
                string.Equals(a.Email, email.Trim(), StringComparison.OrdinalIgnoreCase));
        }
    }

    public bool HasAnyPatientAccounts()
    {
        lock (_lock)
        {
            return _accounts.Count > 0;
        }
    }

    public RegisteredPatientAccount RegisterPatientAccount(string? fullName, string email, string password)
    {
        lock (_lock)
        {
            var trimmedEmail = email.Trim();
            var derivedName = string.IsNullOrWhiteSpace(fullName)
                ? DeriveNameFromEmail(trimmedEmail)
                : fullName.Trim();

            var account = new RegisteredPatientAccount
            {
                Name = derivedName,
                Email = trimmedEmail,
                Password = HashPassword(password),
                CreatedAt = DateTime.UtcNow
            };
            _accounts.Add(account);
            return account;
        }
    }

    public bool VerifyPatientPassword(RegisteredPatientAccount account, string password)
    {
        if (string.IsNullOrEmpty(password)) return false;
        if (account.Password.StartsWith("pbkdf2:", StringComparison.Ordinal))
        {
            var parts = account.Password.Split(':', 3);
            if (parts.Length != 3) return false;
            byte[] salt = Convert.FromHexString(parts[1]);
            byte[] expected = Convert.FromHexString(parts[2]);
            byte[] derived = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
            return CryptographicOperations.FixedTimeEquals(derived, expected);
        }
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(account.Password),
            Encoding.UTF8.GetBytes(password));
    }

    public (string Code, string Token)? CreatePasswordResetChallenge(string email)
    {
        lock (_lock)
        {
            var account = _accounts.FirstOrDefault(a =>
                string.Equals(a.Email, email.Trim(), StringComparison.OrdinalIgnoreCase));
            if (account is null) return null;

            string code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            string token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

            _resetChallenges[account.Email] = new PasswordResetChallenge
            {
                Email = account.Email,
                CodeHash = SHA256.HashData(Encoding.UTF8.GetBytes(code)),
                TokenHash = SHA256.HashData(Encoding.UTF8.GetBytes(token)),
                ExpiresAtUtc = DateTime.UtcNow.AddMinutes(15),
                Attempts = 0
            };

            return (code, token);
        }
    }

    public void ClearPasswordResetChallenge(string email)
    {
        lock (_lock)
        {
            _resetChallenges.Remove(email.Trim());
        }
    }

    public (bool Success, string Message) ResetPasswordWithChallenge(
        string email,
        string? code,
        string? token,
        string newPassword)
    {
        lock (_lock)
        {
            string key = email.Trim();
            if (!_resetChallenges.TryGetValue(key, out var challenge)
                || challenge.ExpiresAtUtc <= DateTime.UtcNow)
            {
                _resetChallenges.Remove(key);
                return (false, "Verification code or reset link is invalid or expired. Request a new email.");
            }

            if (challenge.Attempts >= 5)
            {
                _resetChallenges.Remove(key);
                return (false, "Too many invalid attempts. Please request a new reset code.");
            }

            bool codeMatch = !string.IsNullOrWhiteSpace(code) && CryptographicOperations.FixedTimeEquals(
                SHA256.HashData(Encoding.UTF8.GetBytes(code.Trim())),
                challenge.CodeHash);

            bool tokenMatch = !string.IsNullOrWhiteSpace(token) && CryptographicOperations.FixedTimeEquals(
                SHA256.HashData(Encoding.UTF8.GetBytes(token.Trim())),
                challenge.TokenHash);

            if (!codeMatch && !tokenMatch)
            {
                challenge.Attempts += 1;
                if (challenge.Attempts >= 5) _resetChallenges.Remove(key);
                return (false, "Invalid verification code. Please check your inbox and try again.");
            }

            var account = _accounts.FirstOrDefault(a =>
                string.Equals(a.Email, key, StringComparison.OrdinalIgnoreCase));
            if (account is null)
            {
                _resetChallenges.Remove(key);
                return (false, "No patient account found for that email address.");
            }

            account.Password = HashPassword(newPassword);
            _resetChallenges.Remove(key);
            return (true, "Your password has been reset. You can now log in with your new password.");
        }
    }

    private static string HashPassword(string password)
    {
        byte[] salt = RandomNumberGenerator.GetBytes(16);
        byte[] derived = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2:{Convert.ToHexString(salt)}:{Convert.ToHexString(derived)}";
    }

    // ------------------------------------------------------------------
    // Ownership helpers
    // ------------------------------------------------------------------

    private static bool IsAdmin(AuthUser user) => user.Role == "Admin";

    private static bool SameEmail(string? a, string? b) =>
        !string.IsNullOrWhiteSpace(a) && string.Equals(a.Trim(), b?.Trim(), StringComparison.OrdinalIgnoreCase);

    private static bool Owns(PatientAppointment appointment, AuthUser user) => SameEmail(appointment.PatientEmail, user.Email);

    // ------------------------------------------------------------------
    // Reads. Patients only ever see their own records; admins see everything.
    // ------------------------------------------------------------------

    /// <summary>Every appointment in the clinic (admin views).</summary>
    public List<PatientAppointment> GetAppointments()
    {
        lock (_lock)
        {
            return _appointments.Select(CloneAppointment).ToList();
        }
    }

    public List<PatientAppointment> GetAppointmentsForUser(AuthUser user)
    {
        lock (_lock)
        {
            return _appointments
                .Where(a => IsAdmin(user) || Owns(a, user))
                .Select(CloneAppointment)
                .ToList();
        }
    }

    public List<ScheduleTicket> GetTickets()
    {
        lock (_lock)
        {
            return _tickets.Select(CloneTicket).ToList();
        }
    }

    public List<ScheduleTicket> GetTicketsForUser(AuthUser user)
    {
        lock (_lock)
        {
            return _tickets
                .Where(t => IsAdmin(user) || SameEmail(t.PatientEmail, user.Email))
                .Select(CloneTicket)
                .ToList();
        }
    }

    public List<ClinicNotification> GetNotificationsForUser(AuthUser user)
    {
        lock (_lock)
        {
            return _notifications
                .Where(n => IsAdmin(user) || SameEmail(n.RecipientEmail, user.Email))
                .Select(CloneNotification)
                .ToList();
        }
    }

    public HashSet<string> GetCheckedInIds()
    {
        lock (_lock)
        {
            return new HashSet<string>(_checkedInIds);
        }
    }

    public QueueState GetQueueState()
    {
        lock (_lock)
        {
            MaybeAutoAdvanceLocked();
            return new QueueState
            {
                NowServing = _queueState.NowServing,
                TotalIssued = _queueState.TotalIssued,
                AutoAdvanceEnabled = _queueState.AutoAdvanceEnabled,
                IntervalSeconds = _queueState.IntervalSeconds,
                AutoApproveTickets = _queueState.AutoApproveTickets,
                LastUpdatedLabel = _queueState.LastUpdatedLabel
            };
        }
    }

    public List<ExtendedSlotRecord> GetAllSlotRecords()
    {
        lock (_lock)
        {
            return _slots.Select(CloneSlotRecord).ToList();
        }
    }

    /// <summary>Slots patients can still request: not closed by an admin and not locked by a doctor-approved booking.</summary>
    public List<ExtendedSlotRecord> GetAvailableSlotRecords()
    {
        lock (_lock)
        {
            return _slots.Where(s => s.IsBookable).Select(CloneSlotRecord).ToList();
        }
    }

    public ExtendedSlotRecord? FindSlotRecord(string? slotId)
    {
        if (string.IsNullOrWhiteSpace(slotId)) return null;
        lock (_lock)
        {
            var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
            return slot is null ? null : CloneSlotRecord(slot);
        }
    }

    // ------------------------------------------------------------------
    // Booking
    // ------------------------------------------------------------------

    /// <summary>
    /// Books one or more slots for a single patient as one all-or-nothing operation.
    /// Pending requests keep <c>slot.IsOpen = true</c> for other patients until a doctor approves one,
    /// while still blocking the same patient from rebooking a slot they already hold.
    /// </summary>
    public (bool Success, string Message) TryBookAppointments(IReadOnlyList<PatientAppointment> items)
    {
        if (items is null || items.Count == 0)
        {
            return (false, "Select at least one clinic slot to book.");
        }

        lock (_lock)
        {
            string owner = items[0].PatientEmail;
            if (string.IsNullOrWhiteSpace(owner) || items.Any(i => !SameEmail(i.PatientEmail, owner)))
            {
                return (false, "Your session could not be verified. Please log in again.");
            }

            var staged = new List<(ExtendedSlotRecord Slot, PatientAppointment Item)>();

            foreach (var item in items)
            {
                if (string.IsNullOrWhiteSpace(item.SlotId))
                {
                    return (false, "That booking request did not include a clinic slot.");
                }

                var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == item.SlotId);
                if (slot is null)
                {
                    return (false, $"Slot {item.SlotId} does not exist.");
                }

                if (staged.Any(x => x.Slot.Slot.SlotId == slot.Slot.SlotId))
                {
                    return (false, $"Slot {slot.Slot.SlotId} appears more than once in this request.");
                }

                var alreadyHeld = _appointments.FirstOrDefault(a => a.IsActive && SameEmail(a.PatientEmail, owner) && a.SlotId == slot.Slot.SlotId);
                if (alreadyHeld is not null)
                {
                    return (false, $"You already have an active ({alreadyHeld.Status.ToLowerInvariant()}) appointment for slot {slot.Slot.SlotId}: {DescribeAppointment(alreadyHeld)}. Withdraw it or wait for a doctor's response before booking it again.");
                }

                if (slot.IsDisabled)
                {
                    return (false, $"Slot {slot.Slot.SlotId} has been closed by the clinic. Please choose another slot.");
                }

                if (!slot.IsOpen)
                {
                    return (false, $"Slot {slot.Slot.SlotId} has already been approved and locked for another patient. Please choose another slot.");
                }

                int start = slot.Slot.StartMins;
                int end = start + slot.Slot.DurationMins;

                var conflict = FindOverlapLocked(owner, slot.DayIndex, start, end, null);
                if (conflict is not null)
                {
                    return (false, $"Slot {slot.Slot.SlotId} ({ClinicMockData.FormatTimeRange(start, slot.Slot.DurationMins)}) overlaps your active appointment {DescribeAppointment(conflict)}. Choose a time that does not overlap.");
                }

                var overlappingStep = staged.FirstOrDefault(x =>
                    x.Slot.DayIndex == slot.DayIndex
                    && start < x.Slot.Slot.StartMins + x.Slot.Slot.DurationMins
                    && end > x.Slot.Slot.StartMins);
                if (overlappingStep.Slot is not null)
                {
                    return (false, $"Slots {overlappingStep.Slot.Slot.SlotId} and {slot.Slot.SlotId} overlap in time, so they cannot be booked together.");
                }

                staged.Add((slot, item));
            }

            foreach (var (slot, item) in staged)
            {
                item.DayIndex = slot.DayIndex;
                item.StartMins = slot.Slot.StartMins;
                item.DurationMins = slot.Slot.DurationMins;
                item.Status = item.Status == AppointmentStatus.Confirmed ? AppointmentStatus.Confirmed : AppointmentStatus.Pending;
                _appointments.Add(item);

                // Only doctor-confirmed bookings lock and remove the slot from other patients' choices.
                if (item.Status == AppointmentStatus.Confirmed)
                {
                    slot.IsOpen = false;
                    DeclineCompetingPendingLocked(slot.Slot.SlotId, item.Id, item.ApprovedBy ?? "Clinic Admin");
                }
            }

            IssueQueueTicketsLocked(staged.Count);
            return (true, string.Empty);
        }
    }

    public (bool Success, string Message) WithdrawPendingAppointment(string id, AuthUser user)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id && Owns(a, user));
            if (target is null)
            {
                return (false, "That appointment could not be found in your account.");
            }

            if (target.Status == AppointmentStatus.Confirmed)
            {
                return (false, "Approved appointments are locked. File a change ticket to reschedule or cancel instead.");
            }

            if (target.Status != AppointmentStatus.Pending)
            {
                return (false, $"This appointment is already {target.Status.ToLowerInvariant()} and cannot be withdrawn.");
            }

            _appointments.Remove(target);
            _checkedInIds.Remove(target.Id);
            ReleaseSlotLocked(target.SlotId);
            RetireQueueTicketLocked();
            return (true, $"Withdrew your pending {target.Title} request. Slot {target.SlotId} is available.");
        }
    }

    public (bool Success, string Message) CheckInAppointment(string id, AuthUser user)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id && Owns(a, user));
            if (target is null)
            {
                return (false, "That appointment could not be found in your account.");
            }

            if (!target.IsActive)
            {
                return (false, $"A {target.Status.ToLowerInvariant()} appointment cannot be checked in to the queue.");
            }

            _checkedInIds.Add(target.Id);
            return (true, $"You are checked in for {target.Title}.");
        }
    }

    // ------------------------------------------------------------------
    // Admin review of booking requests
    // ------------------------------------------------------------------

    public (bool Success, string Message) ApproveAppointment(string id, string doctorName)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id);
            if (target is null)
            {
                return (false, "That booking no longer exists.");
            }

            if (target.Status != AppointmentStatus.Pending)
            {
                return (false, $"This booking is already {target.Status.ToLowerInvariant()}; only pending bookings can be approved.");
            }

            return ApproveSinglePendingLocked(target, doctorName);
        }
    }

    public int ApproveAllPendingAppointments(string doctorName)
    {
        lock (_lock)
        {
            int count = 0;
            foreach (var apt in _appointments.Where(a => a.Status == AppointmentStatus.Pending).ToList())
            {
                if (apt.Status != AppointmentStatus.Pending) continue;
                if (ApproveSinglePendingLocked(apt, doctorName).Success)
                {
                    count++;
                }
            }
            return count;
        }
    }

    /// <summary>
    /// Rejects a pending booking: records the reviewing doctor, keeps/re-opens the slot and notifies the patient.
    /// </summary>
    public (bool Success, string Message) DeclineAppointment(string id, string doctorName, string? note = null)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id);
            if (target is null)
            {
                return (false, "That booking no longer exists.");
            }

            if (target.Status != AppointmentStatus.Pending)
            {
                return (false, $"This booking is already {target.Status.ToLowerInvariant()}; only pending bookings can be declined.");
            }

            target.Status = AppointmentStatus.Declined;
            target.ApprovedBy = doctorName;
            _checkedInIds.Remove(target.Id);
            ReleaseSlotLocked(target.SlotId);
            RetireQueueTicketLocked();

            string detail = string.IsNullOrWhiteSpace(note) ? "Please choose another available slot." : note.Trim();
            PushNotificationLocked(
                $"{target.Title} Declined",
                $"{target.PatientName} · {target.DateLabel} at {target.TimeLabel} ({target.DurationMins}m). {detail}",
                doctorName,
                target.PatientName,
                target.Title,
                NotificationKinds.Declined,
                target.PatientEmail);

            return (true, $"Declined {target.Title} for {target.PatientName}. Slot {target.SlotId} remains open.");
        }
    }

    // ------------------------------------------------------------------
    // Schedule change tickets
    // ------------------------------------------------------------------

    public (ScheduleTicket? Ticket, string? Error) FileTicket(
        AuthUser user,
        string appointmentId,
        string requestType,
        string? requestedSlotId,
        string reason)
    {
        lock (_lock)
        {
            if (string.IsNullOrWhiteSpace(reason))
            {
                return (null, "Please explain why you need to change this appointment.");
            }

            var apt = _appointments.FirstOrDefault(a => a.Id == appointmentId && Owns(a, user));
            if (apt is null)
            {
                return (null, "That appointment could not be found in your account.");
            }

            if (apt.Status != AppointmentStatus.Confirmed)
            {
                return (null, apt.Status == AppointmentStatus.Pending
                    ? "Only approved appointments need a change ticket. Withdraw a pending request instead."
                    : $"This appointment is {apt.Status.ToLowerInvariant()}, so it can no longer be changed.");
            }

            if (_tickets.Any(t => t.AppointmentId == apt.Id && t.Status == "Pending"))
            {
                return (null, "A change ticket for this appointment is already pending. Wait for the admin's decision before filing another.");
            }

            bool isCancel = string.Equals(requestType, "Cancel", StringComparison.OrdinalIgnoreCase);
            if (!isCancel && !string.Equals(requestType, "Reschedule", StringComparison.OrdinalIgnoreCase))
            {
                return (null, "Choose whether to reschedule or cancel this appointment.");
            }

            ExtendedSlotRecord? target = null;
            if (!isCancel)
            {
                if (string.IsNullOrWhiteSpace(requestedSlotId))
                {
                    return (null, "Choose an open clinic slot to reschedule to.");
                }

                target = _slots.FirstOrDefault(s => s.Slot.SlotId == requestedSlotId);
                if (target is null)
                {
                    return (null, $"Slot {requestedSlotId} does not exist.");
                }

                var targetError = ValidateRescheduleTargetLocked(apt, target);
                if (targetError is not null)
                {
                    return (null, targetError);
                }
            }

            var targetDay = target is null ? null : ClinicCatalogService.WeekDays.ElementAtOrDefault(target.DayIndex);
            string summary = isCancel
                ? "Cancel approved appointment"
                : $"{targetDay?.ShortDate ?? "Selected day"} · {ClinicSlotFormatting.TrimLeadingZero(target!.Slot.TimeLabel)} ({target.Slot.SlotId})";

            var ticket = new ScheduleTicket
            {
                Id = NewTicketIdLocked(),
                AppointmentId = apt.Id,
                AppointmentTitle = string.IsNullOrEmpty(apt.SlotId) ? apt.Title : $"{apt.Title} ({apt.SlotId})",
                PatientName = apt.PatientName,
                PatientEmail = apt.PatientEmail,
                RequestType = isCancel ? "Cancel" : "Reschedule",
                CurrentDateTime = $"{apt.DateLabel} · {apt.TimeLabel}",
                RequestedDayIndex = target?.DayIndex,
                RequestedStartMins = target?.Slot.StartMins,
                RequestedSlotId = target?.Slot.SlotId,
                RequestedSummary = summary,
                Reason = reason.Trim(),
                Status = "Pending",
                CreatedAt = $"Today, {DateTime.Now:h:mm tt}"
            };

            if (_queueState.AutoApproveTickets && CanAutoApproveLocked(ticket))
            {
                const string autoApprover = "Clinic Auto-Scheduler";
                ticket.Status = "Approved";
                ticket.ApprovedBy = autoApprover;
                ticket.Automated = true;
                ticket.AdminNote = "Automatically approved — no schedule conflict detected.";
                _tickets.Insert(0, ticket);
                ApplyApprovedTicketLocked(ticket, apt, autoApprover, target);
                PushNotificationLocked(
                    $"Ticket {ticket.Id} Approved",
                    $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                    autoApprover,
                    ticket.PatientName,
                    ticket.AppointmentTitle,
                    NotificationKinds.TicketApproved,
                    ticket.PatientEmail);
                return (ticket, null);
            }

            _tickets.Insert(0, ticket);
            return (ticket, null);
        }
    }

    public (bool Success, string Message) ApproveTicket(string ticketId, string doctorName, string? overrideSlotId, string? adminNote)
    {
        lock (_lock)
        {
            var ticket = _tickets.FirstOrDefault(t => t.Id == ticketId && t.Status == "Pending");
            if (ticket is null)
            {
                return (false, "That ticket is no longer pending.");
            }

            var apt = _appointments.FirstOrDefault(a => a.Id == ticket.AppointmentId);
            if (apt is null || apt.Status != AppointmentStatus.Confirmed)
            {
                return (false, "The appointment for this ticket is no longer active. Decline the ticket instead.");
            }

            ExtendedSlotRecord? target = null;
            if (ticket.RequestType == "Reschedule")
            {
                string? finalSlotId = !string.IsNullOrWhiteSpace(overrideSlotId) ? overrideSlotId : ticket.RequestedSlotId;
                if (string.IsNullOrWhiteSpace(finalSlotId))
                {
                    return (false, "Choose the slot to move this appointment to before approving.");
                }

                target = _slots.FirstOrDefault(s => s.Slot.SlotId == finalSlotId);
                if (target is null)
                {
                    return (false, $"Slot {finalSlotId} does not exist.");
                }

                var targetError = ValidateRescheduleTargetLocked(apt, target);
                if (targetError is not null)
                {
                    return (false, $"Cannot approve: {targetError}");
                }
            }

            if (target is not null)
            {
                var day = ClinicCatalogService.WeekDays.ElementAtOrDefault(target.DayIndex);
                ticket.RequestedDayIndex = target.DayIndex;
                ticket.RequestedSlotId = target.Slot.SlotId;
                ticket.RequestedStartMins = target.Slot.StartMins;
                ticket.RequestedSummary = $"{day?.ShortDate ?? "Selected day"} · {ClinicSlotFormatting.TrimLeadingZero(target.Slot.TimeLabel)} ({target.Slot.SlotId})";
            }

            ticket.Status = "Approved";
            ticket.ApprovedBy = doctorName;
            ticket.AdminNote = string.IsNullOrWhiteSpace(adminNote)
                ? $"Approved by Dr. {doctorName}."
                : adminNote.Trim();

            ApplyApprovedTicketLocked(ticket, apt, doctorName, target);
            PushNotificationLocked(
                $"Ticket {ticket.Id} Approved",
                $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                doctorName,
                ticket.PatientName,
                ticket.AppointmentTitle,
                NotificationKinds.TicketApproved,
                ticket.PatientEmail);

            return (true, $"Approved ticket {ticket.Id} ({ticket.RequestType.ToLowerInvariant()}).");
        }
    }

    public (bool Success, string Message) DeclineTicket(string ticketId, string doctorName, string? adminNote)
    {
        lock (_lock)
        {
            var ticket = _tickets.FirstOrDefault(t => t.Id == ticketId && t.Status == "Pending");
            if (ticket is null)
            {
                return (false, "That ticket is no longer pending.");
            }

            ticket.Status = "Declined";
            ticket.ApprovedBy = doctorName;
            ticket.AdminNote = string.IsNullOrWhiteSpace(adminNote)
                ? $"Declined by Dr. {doctorName}."
                : adminNote.Trim();

            PushNotificationLocked(
                $"Ticket {ticket.Id} Declined",
                $"{ticket.RequestType} for {ticket.AppointmentTitle}.",
                doctorName,
                ticket.PatientName,
                ticket.AppointmentTitle,
                NotificationKinds.Declined,
                ticket.PatientEmail);

            return (true, $"Declined ticket {ticket.Id}.");
        }
    }

    public int RunAutoApprovalBatch(string doctorName)
    {
        lock (_lock)
        {
            int processed = 0;

            foreach (var ticket in _tickets.Where(t => t.Status == "Pending").ToList())
            {
                if (!CanAutoApproveLocked(ticket)) continue;

                var apt = _appointments.First(a => a.Id == ticket.AppointmentId);
                var target = ticket.RequestType == "Reschedule"
                    ? _slots.First(s => s.Slot.SlotId == ticket.RequestedSlotId)
                    : null;

                ticket.Status = "Approved";
                ticket.ApprovedBy = doctorName;
                ticket.Automated = true;
                ticket.AdminNote = $"Batch auto-approved under Dr. {doctorName} without OPD slot conflict.";

                ApplyApprovedTicketLocked(ticket, apt, doctorName, target);
                PushNotificationLocked(
                    $"Ticket {ticket.Id} Auto-Approved",
                    $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                    doctorName,
                    ticket.PatientName,
                    ticket.AppointmentTitle,
                    NotificationKinds.TicketApproved,
                    ticket.PatientEmail);
                processed++;
            }

            return processed;
        }
    }

    // ------------------------------------------------------------------
    // Queue
    // ------------------------------------------------------------------

    public void ToggleAutoApproveTickets()
    {
        lock (_lock)
        {
            _queueState.AutoApproveTickets = !_queueState.AutoApproveTickets;
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public void ToggleAutoQueue()
    {
        lock (_lock)
        {
            _queueState.AutoAdvanceEnabled = !_queueState.AutoAdvanceEnabled;
            _lastAutoAdvanceUtc = DateTime.UtcNow;
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public void SetQueueInterval(int seconds)
    {
        lock (_lock)
        {
            _queueState.IntervalSeconds = Math.Clamp(seconds, 2, 60);
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    /// <summary>Calls the next ticket. Does nothing (with a message) when no issued ticket is waiting.</summary>
    public (bool Success, string Message) AdvanceQueue()
    {
        lock (_lock)
        {
            if (_queueState.NowServing >= _queueState.TotalIssued)
            {
                return (false, _queueState.TotalIssued == 0
                    ? "The queue is idle: no tickets have been issued yet."
                    : "The queue is caught up: every issued ticket has already been called.");
            }

            _queueState.NowServing += 1;
            _queueState.LastUpdatedLabel = "Just now";
            return (true, $"Now serving ticket #{_queueState.NowServing}.");
        }
    }

    /// <summary>Restarts numbering at 0 while keeping one ticket for every booking that is still active.</summary>
    public void ResetQueue()
    {
        lock (_lock)
        {
            _queueState = new QueueState
            {
                AutoApproveTickets = _queueState.AutoApproveTickets,
                IntervalSeconds = _queueState.IntervalSeconds,
                TotalIssued = _appointments.Count(a => a.IsActive)
            };
            _lastAutoAdvanceUtc = DateTime.UtcNow;
        }
    }

    public int AutoCheckInAllConfirmed()
    {
        lock (_lock)
        {
            int added = 0;
            foreach (var apt in _appointments.Where(a => a.Status == AppointmentStatus.Confirmed))
            {
                if (_checkedInIds.Add(apt.Id)) added++;
            }
            return added;
        }
    }

    // ------------------------------------------------------------------
    // Slot pool
    // ------------------------------------------------------------------

    /// <summary>Opens or closes a slot. A slot that holds an active booking cannot be closed.</summary>
    public (bool Success, string Message) ToggleSlotAvailability(string slotId)
    {
        lock (_lock)
        {
            var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
            if (slot is null)
            {
                return (false, $"Slot {slotId} does not exist.");
            }

            if (!slot.IsDisabled)
            {
                var holder = _appointments.FirstOrDefault(a => a.IsActive && a.SlotId == slotId);
                if (holder is not null)
                {
                    return (false, $"Slot {slotId} cannot be closed: it holds a {holder.Status.ToLowerInvariant()} booking for {holder.PatientName}. Decline or cancel that booking first.");
                }
            }

            slot.IsDisabled = !slot.IsDisabled;
            return (true, slot.IsDisabled ? $"Closed slot {slotId}." : $"Re-opened slot {slotId}.");
        }
    }

    public (bool Success, string Message) AddCustomSlot(int dayIndex, string deptCode, string doctorName, string timeHhMm)
    {
        lock (_lock)
        {
            int startMins = ClinicMockData.ParseTimeInputToMinutes(timeHhMm);
            if (startMins < 0)
            {
                return (false, "Enter a valid HH:MM time.");
            }
            if (string.IsNullOrWhiteSpace(deptCode)
                || !ClinicCatalogService.Departments.TryGetValue(deptCode.Trim().ToUpperInvariant(), out var dept))
            {
                return (false, "Invalid department code.");
            }
            deptCode = dept.Code;
            if (dayIndex < 0 || dayIndex >= ClinicCatalogService.WeekDays.Count)
            {
                return (false, "Choose a day between Mon, Nov 23 and Sun, Nov 29.");
            }
            int endMins = startMins + dept.DurationMins;
            if (endMins > 24 * 60)
            {
                return (false, $"A {deptCode} slot starting at {ClinicMockData.FormatMinutesTo12Hour(startMins)} would run past midnight.");
            }

            var dayInfo = ClinicCatalogService.WeekDays[dayIndex];

            string resolvedDoc = string.IsNullOrWhiteSpace(doctorName)
                ? ClinicCatalogService.DefaultDeptDoctors.GetValueOrDefault(deptCode, "Patrick Dimandal")
                : doctorName.Trim();

            var doctor = ClinicCatalogService.Doctors.FirstOrDefault(d => d.Name == resolvedDoc);
            if (doctor is null)
            {
                return (false, $"Unknown doctor: {resolvedDoc}.");
            }
            if (doctor.DeptCode != deptCode)
            {
                return (false, $"Dr. {doctor.Name} is assigned to {doctor.DeptCode}, not {deptCode}. Pick a {deptCode} doctor.");
            }

            if (_slots.Any(s => s.DayIndex == dayIndex && s.Slot.DeptCode == deptCode && s.Slot.StartMins == startMins))
            {
                return (false, $"A {deptCode} slot at {ClinicMockData.FormatMinutesTo12Hour(startMins)} on {dayInfo.ShortDate} already exists.");
            }

            var overlapping = _slots.FirstOrDefault(s =>
                s.DayIndex == dayIndex
                && s.DoctorName == resolvedDoc
                && startMins < s.Slot.StartMins + s.Slot.DurationMins
                && endMins > s.Slot.StartMins);
            if (overlapping is not null)
            {
                return (false, $"Dr. {resolvedDoc} already has {overlapping.Slot.SlotId} ({ClinicMockData.FormatTimeRange(overlapping.Slot.StartMins, overlapping.Slot.DurationMins)}) on {dayInfo.ShortDate}. Slots for the same doctor cannot overlap.");
            }

            string dayTag = dayInfo.Short.ToUpperInvariant();
            int sequence = _slots.Count(s => s.DayIndex == dayIndex && s.Slot.DeptCode == deptCode) + 1;
            string slotId = $"PGH-{dayTag}-{deptCode}-{sequence:D2}";
            while (_slots.Any(s => s.Slot.SlotId == slotId))
            {
                sequence++;
                slotId = $"PGH-{dayTag}-{deptCode}-{sequence:D2}";
            }

            _slots.Add(new ExtendedSlotRecord
            {
                Slot = new ClinicSlot
                {
                    SlotId = slotId,
                    DeptCode = deptCode,
                    DeptName = dept.Name,
                    StartMins = startMins,
                    DurationMins = dept.DurationMins,
                    TimeLabel = ClinicMockData.FormatMinutesTo12Hour(startMins)
                },
                DoctorName = resolvedDoc,
                DayIndex = dayIndex,
                Session = startMins < 720 ? "Morning OPD" : "Afternoon OPD"
            });

            return (true, $"Added {slotId} ({resolvedDoc}) on {dayInfo.ShortDate} at {ClinicMockData.FormatMinutesTo12Hour(startMins)}.");
        }
    }

    public void ResetDefaultSlots()
    {
        lock (_lock)
        {
            _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
            SyncSlotOpenStateLocked();
        }
    }

    public void ResetAllSystemData()
    {
        lock (_lock)
        {
            _appointments.Clear();
            _tickets.Clear();
            _notifications.Clear();
            _checkedInIds.Clear();
            _queueState = new QueueState();
            _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
            SyncSlotOpenStateLocked();
        }
    }

    // ------------------------------------------------------------------
    // Notifications (scoped to the signed-in user; admins manage all)
    // ------------------------------------------------------------------

    public void MarkNotificationRead(string id, AuthUser user)
    {
        lock (_lock)
        {
            var notif = _notifications.FirstOrDefault(n => n.Id == id && (IsAdmin(user) || SameEmail(n.RecipientEmail, user.Email)));
            if (notif is not null) notif.Read = true;
        }
    }

    public void MarkAllNotificationsRead(AuthUser user)
    {
        lock (_lock)
        {
            foreach (var n in _notifications.Where(n => IsAdmin(user) || SameEmail(n.RecipientEmail, user.Email)))
            {
                n.Read = true;
            }
        }
    }

    public void ClearNotifications(AuthUser user)
    {
        lock (_lock)
        {
            _notifications.RemoveAll(n => IsAdmin(user) || SameEmail(n.RecipientEmail, user.Email));
        }
    }

    // ------------------------------------------------------------------
    // Internal helpers (callers hold _lock)
    // ------------------------------------------------------------------

    private (bool Success, string Message) ApproveSinglePendingLocked(PatientAppointment target, string doctorName)
    {
        var slot = string.IsNullOrWhiteSpace(target.SlotId)
            ? null
            : _slots.FirstOrDefault(s => s.Slot.SlotId == target.SlotId);

        if (slot is not null && !slot.IsOpen)
        {
            return (false, $"Slot {target.SlotId} is already locked by another approved booking. Decline this request instead.");
        }

        target.Status = AppointmentStatus.Confirmed;
        target.ApprovedBy = doctorName;

        if (slot is not null)
        {
            slot.IsOpen = false;
            DeclineCompetingPendingLocked(slot.Slot.SlotId, target.Id, doctorName);
        }

        PushNotificationLocked(
            $"{target.Title} Approved",
            $"{target.PatientName} · {target.DateLabel} at {target.TimeLabel} ({target.DurationMins}m).",
            doctorName,
            target.PatientName,
            target.Title,
            NotificationKinds.Approved,
            target.PatientEmail);

        return (true, $"Approved {target.Title} for {target.PatientName}.");
    }

    /// <summary>
    /// Once a slot is approved for one patient, automatically declines any competing pending
    /// requests from other patients for that same slot so they can pick a different time.
    /// </summary>
    private void DeclineCompetingPendingLocked(string slotId, string winnerAppointmentId, string doctorName)
    {
        var competing = _appointments
            .Where(a => a.Status == AppointmentStatus.Pending && a.SlotId == slotId && a.Id != winnerAppointmentId)
            .ToList();

        foreach (var other in competing)
        {
            other.Status = AppointmentStatus.Declined;
            other.ApprovedBy = doctorName;
            _checkedInIds.Remove(other.Id);
            RetireQueueTicketLocked();

            PushNotificationLocked(
                $"{other.Title} Declined",
                $"{other.PatientName} · {other.DateLabel} at {other.TimeLabel} ({other.DurationMins}m). This slot was approved for another patient; please book another available slot.",
                doctorName,
                other.PatientName,
                other.Title,
                NotificationKinds.Declined,
                other.PatientEmail);
        }
    }

    private void MaybeAutoAdvanceLocked()
    {
        if (!_queueState.AutoAdvanceEnabled) return;
        int interval = Math.Max(2, _queueState.IntervalSeconds);
        if ((DateTime.UtcNow - _lastAutoAdvanceUtc).TotalSeconds < interval) return;

        _lastAutoAdvanceUtc = DateTime.UtcNow;
        if (_queueState.NowServing >= _queueState.TotalIssued)
        {
            _queueState.AutoAdvanceEnabled = false;
            _queueState.LastUpdatedLabel = "Queue caught up";
            return;
        }

        _queueState.NowServing += 1;
        _queueState.LastUpdatedLabel = DateTime.Now.ToString("h:mm tt");
    }

    private void IssueQueueTicketsLocked(int count)
    {
        _queueState.TotalIssued += count;
    }

    /// <summary>A booking that no longer holds a slot gives its queue ticket back, never dropping below NowServing.</summary>
    private void RetireQueueTicketLocked()
    {
        _queueState.TotalIssued = Math.Max(_queueState.NowServing, _queueState.TotalIssued - 1);
    }

    /// <summary>Re-opens a slot unless a doctor-confirmed booking still holds it.</summary>
    private void ReleaseSlotLocked(string? slotId)
    {
        if (string.IsNullOrWhiteSpace(slotId)) return;
        var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
        if (slot is null) return;
        if (_appointments.Any(a => a.Status == AppointmentStatus.Confirmed && a.SlotId == slotId)) return;
        slot.IsOpen = true;
    }

    /// <summary>Recomputes every slot's IsOpen from doctor-confirmed bookings (used after a slot-pool rebuild).</summary>
    private void SyncSlotOpenStateLocked()
    {
        foreach (var slot in _slots)
        {
            slot.IsOpen = !_appointments.Any(a => a.Status == AppointmentStatus.Confirmed && a.SlotId == slot.Slot.SlotId);
        }
    }

    private PatientAppointment? FindOverlapLocked(string patientEmail, int dayIndex, int startMins, int endMins, string? ignoreAppointmentId)
    {
        return _appointments.FirstOrDefault(a =>
            a.IsActive
            && SameEmail(a.PatientEmail, patientEmail)
            && a.DayIndex == dayIndex
            && a.Id != ignoreAppointmentId
            && startMins < a.StartMins + a.DurationMins
            && endMins > a.StartMins);
    }

    private static string DescribeAppointment(PatientAppointment a) =>
        $"{a.Title} ({ClinicMockData.FormatTimeRange(a.StartMins, a.DurationMins)}, {a.DateLabel})";

    /// <summary>Returns why an appointment cannot move to the target slot, or null when the move is allowed.</summary>
    private string? ValidateRescheduleTargetLocked(PatientAppointment apt, ExtendedSlotRecord target)
    {
        string id = target.Slot.SlotId;

        if (string.Equals(id, apt.SlotId, StringComparison.Ordinal))
        {
            return "You already hold that slot. Choose a different slot to reschedule.";
        }
        if (target.IsDisabled)
        {
            return $"Slot {id} has been closed by the clinic.";
        }
        if (!target.IsOpen)
        {
            return $"Slot {id} is already booked. Choose another open slot.";
        }
        if (!string.IsNullOrEmpty(apt.DeptCode) && target.Slot.DeptCode != apt.DeptCode)
        {
            return $"A reschedule must stay in the same department ({apt.DeptCode}); slot {id} belongs to {target.Slot.DeptCode}.";
        }

        var conflict = FindOverlapLocked(
            apt.PatientEmail,
            target.DayIndex,
            target.Slot.StartMins,
            target.Slot.StartMins + target.Slot.DurationMins,
            apt.Id);
        if (conflict is not null)
        {
            return $"Slot {id} overlaps another active appointment: {DescribeAppointment(conflict)}.";
        }

        return null;
    }

    private bool CanAutoApproveLocked(ScheduleTicket ticket)
    {
        var apt = _appointments.FirstOrDefault(a => a.Id == ticket.AppointmentId);
        if (apt is null || apt.Status != AppointmentStatus.Confirmed) return false;
        if (ticket.RequestType == "Cancel") return true;
        if (string.IsNullOrEmpty(ticket.RequestedSlotId)) return false;

        var target = _slots.FirstOrDefault(s => s.Slot.SlotId == ticket.RequestedSlotId);
        return target is not null && ValidateRescheduleTargetLocked(apt, target) is null;
    }

    /// <summary>
    /// Cancel: the appointment becomes "Cancelled" and its slot re-opens.
    /// Reschedule: the new slot closes (and auto-declines competing pending requests) and the previous slot re-opens.
    /// </summary>
    private void ApplyApprovedTicketLocked(ScheduleTicket ticket, PatientAppointment apt, string approverName, ExtendedSlotRecord? target)
    {
        _checkedInIds.Remove(apt.Id);

        if (ticket.RequestType == "Cancel" || target is null)
        {
            string? heldSlotId = apt.SlotId;
            apt.Status = AppointmentStatus.Cancelled;
            apt.ApprovedBy = approverName;
            ReleaseSlotLocked(heldSlotId);
            RetireQueueTicketLocked();
            return;
        }

        string? previousSlotId = apt.SlotId;
        var day = ClinicCatalogService.WeekDays.ElementAtOrDefault(target.DayIndex) ?? ClinicCatalogService.WeekDays[0];
        var deptShort = ClinicCatalogService.Departments.TryGetValue(target.Slot.DeptCode, out var ext)
            ? ext.ShortName
            : target.Slot.DeptCode;

        apt.DayIndex = day.Index;
        apt.DateLabel = day.ShortDate;
        apt.DayNum = day.Day;
        apt.Status = AppointmentStatus.Confirmed;
        apt.ApprovedBy = approverName;
        apt.Title = deptShort;
        apt.DeptCode = target.Slot.DeptCode;
        apt.PersonInCharge = target.DoctorName;
        apt.DurationMins = target.Slot.DurationMins;
        apt.StartMins = target.Slot.StartMins;
        apt.TimeLabel = ClinicSlotFormatting.TrimLeadingZero(target.Slot.TimeLabel);
        apt.SlotId = target.Slot.SlotId;

        target.IsOpen = false;
        DeclineCompetingPendingLocked(target.Slot.SlotId, apt.Id, approverName);
        ReleaseSlotLocked(previousSlotId);
    }

    private string NewTicketIdLocked()
    {
        string id;
        do
        {
            id = $"TKT-{Random.Shared.Next(1000, 9999)}";
        }
        while (_tickets.Any(t => t.Id == id));
        return id;
    }

    private void PushNotificationLocked(
        string title,
        string message,
        string approvedBy,
        string? patientName,
        string? appointmentTitle,
        string kind,
        string recipientEmail)
    {
        _notifications.Insert(0, new ClinicNotification
        {
            Id = $"notif-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Random.Shared.Next(1000, 9999)}",
            RecipientEmail = recipientEmail,
            Title = title,
            Message = message,
            ApprovedBy = approvedBy,
            PatientName = patientName,
            AppointmentTitle = appointmentTitle,
            Timestamp = DateTime.Now.ToString("h:mm tt"),
            Read = false,
            Kind = kind
        });

        if (_notifications.Count > 40)
        {
            _notifications.RemoveRange(40, _notifications.Count - 40);
        }
    }

    private static string DeriveNameFromEmail(string email)
    {
        string local = email.Split('@')[0].Trim();
        if (string.IsNullOrEmpty(local)) return "Patient";
        var parts = local.Split(['.', '_', '-'], StringSplitOptions.RemoveEmptyEntries);
        return string.Join(' ', parts.Select(p => char.ToUpperInvariant(p[0]) + p[1..]));
    }

    private static PatientAppointment CloneAppointment(PatientAppointment a) => new()
    {
        Id = a.Id,
        PatientName = a.PatientName,
        PatientEmail = a.PatientEmail,
        Title = a.Title,
        DeptCode = a.DeptCode,
        PersonInCharge = a.PersonInCharge,
        DurationMins = a.DurationMins,
        DateLabel = a.DateLabel,
        MonthShort = a.MonthShort,
        DayNum = a.DayNum,
        DayIndex = a.DayIndex,
        StartMins = a.StartMins,
        TimeLabel = a.TimeLabel,
        Status = a.Status,
        ApprovedBy = a.ApprovedBy,
        SlotId = a.SlotId,
        WaitMins = a.WaitMins
    };

    private static ScheduleTicket CloneTicket(ScheduleTicket t) => new()
    {
        Id = t.Id,
        AppointmentId = t.AppointmentId,
        AppointmentTitle = t.AppointmentTitle,
        PatientName = t.PatientName,
        PatientEmail = t.PatientEmail,
        RequestType = t.RequestType,
        CurrentDateTime = t.CurrentDateTime,
        RequestedDayIndex = t.RequestedDayIndex,
        RequestedStartMins = t.RequestedStartMins,
        RequestedSlotId = t.RequestedSlotId,
        RequestedSummary = t.RequestedSummary,
        Reason = t.Reason,
        Status = t.Status,
        ApprovedBy = t.ApprovedBy,
        AdminNote = t.AdminNote,
        CreatedAt = t.CreatedAt,
        Automated = t.Automated
    };

    private static ClinicNotification CloneNotification(ClinicNotification n) => new()
    {
        Id = n.Id,
        RecipientEmail = n.RecipientEmail,
        Title = n.Title,
        Message = n.Message,
        ApprovedBy = n.ApprovedBy,
        PatientName = n.PatientName,
        AppointmentTitle = n.AppointmentTitle,
        Timestamp = n.Timestamp,
        Read = n.Read,
        Kind = n.Kind
    };

    private static ExtendedSlotRecord CloneSlotRecord(ExtendedSlotRecord s) => new()
    {
        Slot = new ClinicSlot
        {
            SlotId = s.Slot.SlotId,
            DeptCode = s.Slot.DeptCode,
            DeptName = s.Slot.DeptName,
            StartMins = s.Slot.StartMins,
            DurationMins = s.Slot.DurationMins,
            TimeLabel = s.Slot.TimeLabel
        },
        DoctorName = s.DoctorName,
        DayIndex = s.DayIndex,
        Session = s.Session,
        IsDisabled = s.IsDisabled,
        IsOpen = s.IsOpen
    };
}