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

    public List<PatientAppointment> GetAppointments()
    {
        lock (_lock)
        {
            return _appointments.Select(CloneAppointment).ToList();
        }
    }

    public List<ScheduleTicket> GetTickets()
    {
        lock (_lock)
        {
            return _tickets.Select(CloneTicket).ToList();
        }
    }

    public List<ClinicNotification> GetNotifications()
    {
        lock (_lock)
        {
            return _notifications.Select(CloneNotification).ToList();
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

    public List<ExtendedSlotRecord> GetAvailableSlotRecords()
    {
        lock (_lock)
        {
            return _slots.Where(s => !s.IsDisabled).Select(CloneSlotRecord).ToList();
        }
    }

    public void AddBookedAppointments(IEnumerable<PatientAppointment> items)
    {
        lock (_lock)
        {
            var list = items.ToList();
            if (list.Count == 0) return;
            _appointments.AddRange(list);
            _queueState.TotalIssued += 1;
        }
    }

    public void WithdrawPendingAppointment(string id)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id);
            if (target is null || target.Status == "Confirmed") return;
            _appointments.Remove(target);
            _checkedInIds.Remove(id);
        }
    }

    public void CheckInAppointment(string id)
    {
        lock (_lock)
        {
            if (_appointments.Any(a => a.Id == id))
            {
                _checkedInIds.Add(id);
            }
        }
    }

    public void ApproveAppointment(string id, string doctorName)
    {
        lock (_lock)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id);
            if (target is null) return;
            target.Status = "Confirmed";
            target.ApprovedBy = doctorName;

            PushNotificationLocked(
                $"{target.Title} Approved",
                $"{target.PatientName} · {target.DateLabel} at {target.TimeLabel} ({target.DurationMins}m).",
                doctorName,
                target.PatientName,
                target.Title,
                "approved");
        }
    }

    public void ApproveAllPendingAppointments(string doctorName)
    {
        lock (_lock)
        {
            foreach (var apt in _appointments.Where(a => a.Status == "Pending"))
            {
                apt.Status = "Confirmed";
                apt.ApprovedBy = doctorName;
                PushNotificationLocked(
                    $"{apt.Title} Approved",
                    $"{apt.PatientName} · {apt.DateLabel} at {apt.TimeLabel} ({apt.DurationMins}m).",
                    doctorName,
                    apt.PatientName,
                    apt.Title,
                    "approved");
            }
        }
    }

    public ScheduleTicket? FileTicket(
        string appointmentId,
        string requestType,
        int? requestedDayIndex,
        string? requestedSlotId,
        string reason)
    {
        lock (_lock)
        {
            var apt = _appointments.FirstOrDefault(a => a.Id == appointmentId);
            if (apt is null) return null;

            var chosenDay = requestedDayIndex.HasValue
                ? ClinicCatalogService.WeekDays.ElementAtOrDefault(requestedDayIndex.Value) ?? ClinicCatalogService.WeekDays[0]
                : ClinicCatalogService.WeekDays[0];
            var chosenSlot = !string.IsNullOrWhiteSpace(requestedSlotId)
                ? _slots.FirstOrDefault(s => s.Slot.SlotId == requestedSlotId)
                : null;

            string summary = requestType == "Cancel"
                ? "Cancel approved appointment"
                : chosenSlot is not null
                    ? $"{chosenDay.ShortDate} · {ClinicSlotFormatting.TrimLeadingZero(chosenSlot.Slot.TimeLabel)} ({chosenSlot.Slot.SlotId})"
                    : $"{chosenDay.ShortDate} · Next open slot";

            var ticket = new ScheduleTicket
            {
                Id = $"TKT-{Random.Shared.Next(1000, 9999)}",
                AppointmentId = apt.Id,
                AppointmentTitle = string.IsNullOrEmpty(apt.SlotId) ? apt.Title : $"{apt.Title} ({apt.SlotId})",
                PatientName = apt.PatientName,
                RequestType = requestType == "Cancel" ? "Cancel" : "Reschedule",
                CurrentDateTime = $"{apt.DateLabel} · {apt.TimeLabel}",
                RequestedDayIndex = requestType == "Reschedule" ? requestedDayIndex : null,
                RequestedStartMins = requestType == "Reschedule" ? chosenSlot?.Slot.StartMins : null,
                RequestedSlotId = requestType == "Reschedule" ? chosenSlot?.Slot.SlotId : null,
                RequestedSummary = summary,
                Reason = reason.Trim(),
                Status = "Pending",
                CreatedAt = $"Today, {DateTime.Now:h:mm tt}"
            };

            if (_queueState.AutoApproveTickets && CanAutoApproveLocked(ticket, new HashSet<string>()))
            {
                const string autoApprover = "Clinic Auto-Scheduler";
                ticket.Status = "Approved";
                ticket.ApprovedBy = autoApprover;
                ticket.Automated = true;
                ticket.AdminNote = "Automatically approved — no schedule conflict detected.";
                _tickets.Insert(0, ticket);
                ApplyApprovedTicketLocked(ticket, autoApprover, null, null);
                PushNotificationLocked(
                    $"Ticket {ticket.Id} Approved",
                    $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                    autoApprover,
                    ticket.PatientName,
                    ticket.AppointmentTitle,
                    "ticket_approved");
                return ticket;
            }

            _tickets.Insert(0, ticket);
            return ticket;
        }
    }

    public void ApproveTicket(string ticketId, string doctorName, int? overrideDayIndex, string? overrideSlotId, string? adminNote)
    {
        lock (_lock)
        {
            var ticket = _tickets.FirstOrDefault(t => t.Id == ticketId && t.Status == "Pending");
            if (ticket is null) return;

            int? finalDay = overrideDayIndex ?? ticket.RequestedDayIndex;
            string? finalSlotId = !string.IsNullOrWhiteSpace(overrideSlotId) ? overrideSlotId : ticket.RequestedSlotId;
            var chosenSlot = !string.IsNullOrWhiteSpace(finalSlotId)
                ? _slots.FirstOrDefault(s => s.Slot.SlotId == finalSlotId)
                : null;
            var chosenDay = finalDay.HasValue
                ? ClinicCatalogService.WeekDays.ElementAtOrDefault(finalDay.Value)
                : null;

            string updatedSummary = ticket.RequestType == "Cancel"
                ? ticket.RequestedSummary
                : chosenDay is not null && chosenSlot is not null
                    ? $"{chosenDay.ShortDate} · {ClinicSlotFormatting.TrimLeadingZero(chosenSlot.Slot.TimeLabel)} ({chosenSlot.Slot.SlotId})"
                    : ticket.RequestedSummary;

            ticket.Status = "Approved";
            ticket.ApprovedBy = doctorName;
            ticket.RequestedDayIndex = finalDay;
            ticket.RequestedSlotId = finalSlotId;
            ticket.RequestedStartMins = chosenSlot?.Slot.StartMins ?? ticket.RequestedStartMins;
            ticket.RequestedSummary = updatedSummary;
            ticket.AdminNote = string.IsNullOrWhiteSpace(adminNote)
                ? $"Approved by Dr. {doctorName}."
                : adminNote.Trim();

            ApplyApprovedTicketLocked(ticket, doctorName, finalDay, finalSlotId);
            PushNotificationLocked(
                $"Ticket {ticket.Id} Approved",
                $"{ticket.RequestType} for {ticket.AppointmentTitle} ({updatedSummary}).",
                doctorName,
                ticket.PatientName,
                ticket.AppointmentTitle,
                "ticket_approved");
        }
    }

    public void DeclineTicket(string ticketId, string doctorName, string? adminNote)
    {
        lock (_lock)
        {
            var ticket = _tickets.FirstOrDefault(t => t.Id == ticketId && t.Status == "Pending");
            if (ticket is null) return;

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
                "ticket_declined");
        }
    }

    public int RunAutoApprovalBatch(string doctorName)
    {
        lock (_lock)
        {
            int processed = 0;
            var claimed = new HashSet<string>();

            foreach (var ticket in _tickets.Where(t => t.Status == "Pending"))
            {
                if (!CanAutoApproveLocked(ticket, claimed)) continue;
                if (!string.IsNullOrEmpty(ticket.RequestedSlotId))
                {
                    claimed.Add($"{ticket.RequestedDayIndex ?? 0}:{ticket.RequestedSlotId}");
                }

                ticket.Status = "Approved";
                ticket.ApprovedBy = doctorName;
                ticket.Automated = true;
                ticket.AdminNote = $"Batch auto-approved under Dr. {doctorName} without OPD slot conflict.";

                ApplyApprovedTicketLocked(ticket, doctorName, null, null);
                PushNotificationLocked(
                    $"Ticket {ticket.Id} Auto-Approved",
                    $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                    doctorName,
                    ticket.PatientName,
                    ticket.AppointmentTitle,
                    "ticket_approved");
                processed++;
            }

            return processed;
        }
    }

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

    public void AdvanceQueue()
    {
        lock (_lock)
        {
            _queueState.NowServing += 1;
            _queueState.TotalIssued = Math.Max(_queueState.TotalIssued, _queueState.NowServing);
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public void ResetQueue()
    {
        lock (_lock)
        {
            _queueState = new QueueState();
        }
    }

    public void AutoCheckInAllConfirmed()
    {
        lock (_lock)
        {
            foreach (var apt in _appointments.Where(a => a.Status == "Confirmed"))
            {
                _checkedInIds.Add(apt.Id);
            }
        }
    }

    public void ToggleSlotAvailability(string slotId)
    {
        lock (_lock)
        {
            var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
            if (slot is not null)
            {
                slot.IsDisabled = !slot.IsDisabled;
            }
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
            if (_slots.Any(s => s.DayIndex == dayIndex && s.Slot.DeptCode == deptCode && s.Slot.StartMins == startMins))
            {
                var dayShort = ClinicCatalogService.WeekDays.ElementAtOrDefault(dayIndex)?.ShortDate ?? "selected day";
                return (false, $"A {deptCode} slot at {ClinicMockData.FormatMinutesTo12Hour(startMins)} on {dayShort} already exists.");
            }

            var dayInfo = ClinicCatalogService.WeekDays.ElementAtOrDefault(dayIndex) ?? ClinicCatalogService.WeekDays[0];
            string dayTag = dayInfo.Short.ToUpperInvariant();
            int count = _slots.Count(s => s.DayIndex == dayIndex && s.Slot.DeptCode == deptCode);
            string slotId = $"PGH-{dayTag}-{deptCode}-{(count + 1):D2}";
            string resolvedDoc = string.IsNullOrWhiteSpace(doctorName)
                ? ClinicCatalogService.DefaultDeptDoctors.GetValueOrDefault(deptCode, "Patrick Dimandal")
                : doctorName;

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
        }
    }

    public void MarkNotificationRead(string id)
    {
        lock (_lock)
        {
            var notif = _notifications.FirstOrDefault(n => n.Id == id);
            if (notif is not null) notif.Read = true;
        }
    }

    public void MarkAllNotificationsRead()
    {
        lock (_lock)
        {
            foreach (var n in _notifications) n.Read = true;
        }
    }

    public void ClearNotifications()
    {
        lock (_lock)
        {
            _notifications.Clear();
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

    private bool CanAutoApproveLocked(ScheduleTicket ticket, HashSet<string> claimedKeys)
    {
        if (ticket.RequestType == "Cancel") return true;
        if (string.IsNullOrEmpty(ticket.RequestedSlotId)) return false;

        var openSlot = _slots.FirstOrDefault(s => !s.IsDisabled && s.Slot.SlotId == ticket.RequestedSlotId);
        if (openSlot is null) return false;

        int targetDay = ticket.RequestedDayIndex ?? 0;
        string key = $"{targetDay}:{ticket.RequestedSlotId}";
        if (claimedKeys.Contains(key)) return false;

        int reqStart = openSlot.Slot.StartMins;
        int reqEnd = reqStart + openSlot.Slot.DurationMins;

        bool hasConflict = _appointments.Any(apt =>
        {
            if (apt.Id == ticket.AppointmentId || apt.DayIndex != targetDay) return false;
            int aptEnd = apt.StartMins + apt.DurationMins;
            return reqStart < aptEnd && reqEnd > apt.StartMins;
        });

        return !hasConflict;
    }

    private void ApplyApprovedTicketLocked(ScheduleTicket ticket, string approverName, int? overrideDay, string? overrideSlotId)
    {
        if (ticket.RequestType == "Cancel")
        {
            _appointments.RemoveAll(a => a.Id == ticket.AppointmentId);
            _checkedInIds.Remove(ticket.AppointmentId);
            return;
        }

        int dayIdx = overrideDay ?? ticket.RequestedDayIndex ?? 0;
        string? slotId = !string.IsNullOrWhiteSpace(overrideSlotId) ? overrideSlotId : ticket.RequestedSlotId;
        var chosenDay = ClinicCatalogService.WeekDays.ElementAtOrDefault(dayIdx) ?? ClinicCatalogService.WeekDays[0];
        var chosenSlot = !string.IsNullOrWhiteSpace(slotId)
            ? _slots.FirstOrDefault(s => s.Slot.SlotId == slotId)
            : null;

        foreach (var apt in _appointments.Where(a => a.Id == ticket.AppointmentId))
        {
            apt.DayIndex = chosenDay.Index;
            apt.DateLabel = chosenDay.ShortDate;
            apt.DayNum = chosenDay.Day;
            apt.Status = "Confirmed";
            apt.ApprovedBy = approverName;

            if (chosenSlot is not null)
            {
                var deptShort = ClinicCatalogService.Departments.TryGetValue(chosenSlot.Slot.DeptCode, out var ext)
                    ? ext.ShortName
                    : chosenSlot.Slot.DeptCode;
                apt.Title = deptShort;
                apt.DeptCode = chosenSlot.Slot.DeptCode;
                apt.PersonInCharge = chosenSlot.DoctorName;
                apt.DurationMins = chosenSlot.Slot.DurationMins;
                apt.StartMins = chosenSlot.Slot.StartMins;
                apt.TimeLabel = ClinicSlotFormatting.TrimLeadingZero(chosenSlot.Slot.TimeLabel);
                apt.SlotId = chosenSlot.Slot.SlotId;
            }
        }
    }

    private void PushNotificationLocked(
        string title,
        string message,
        string approvedBy,
        string? patientName,
        string? appointmentTitle,
        string kind)
    {
        _notifications.Insert(0, new ClinicNotification
        {
            Id = $"notif-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Random.Shared.Next(1000, 9999)}",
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
        IsDisabled = s.IsDisabled
    };
}
