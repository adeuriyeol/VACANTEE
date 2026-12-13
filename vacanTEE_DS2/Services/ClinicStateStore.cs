using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

public sealed class ClinicStateStore
{
    private sealed class PasswordResetChallenge
    {
        public string Email { get; init; } = string.Empty;
        public byte[] CodeHash { get; init; } = Array.Empty<byte>();
        public byte[] TokenHash { get; init; } = Array.Empty<byte>();
        public long ExpiresAtMs { get; init; }
        public int Attempts { get; set; }
    }

    private readonly object _sync = new();
    private readonly List<RegisteredPatientAccount> _accounts = new();
    private readonly Dictionary<string, PasswordResetChallenge> _resetChallenges = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<PatientAppointment> _appointments = new();
    private readonly List<ScheduleTicket> _tickets = new();
    private readonly List<ClinicNotification> _notifications = new();
    private readonly HashSet<string> _checkedInIds = new(StringComparer.Ordinal);
    private List<ExtendedSlotRecord> _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
    private QueueState _queueState = new()
    {
        NowServing = 0,
        TotalIssued = 0,
        AutoAdvanceEnabled = false,
        IntervalSeconds = 5,
        AutoApproveTickets = false,
        LastUpdatedLabel = "Idle",
    };
    private long _lastAutoAdvanceMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private static bool SameEmail(string? a, string? b)
    {
        if (string.IsNullOrWhiteSpace(a) || string.IsNullOrWhiteSpace(b)) return false;
        return string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    private static string FormatCurrentTime() =>
        DateTime.Now.ToString("h:mm tt", CultureInfo.InvariantCulture);

    private static string DeriveNameFromEmail(string email)
    {
        var local = email.Split('@')[0].Trim();
        if (string.IsNullOrEmpty(local)) return "Patient";
        var parts = local.Split(new[] { '.', '_', '-' }, StringSplitOptions.RemoveEmptyEntries);
        return string.Join(" ", parts.Select(p => char.ToUpperInvariant(p[0]) + p[1..]));
    }

    private static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var derived = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2:{Convert.ToHexString(salt)}:{Convert.ToHexString(derived)}";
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
        WaitMins = a.WaitMins,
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
        Automated = t.Automated,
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
        Kind = n.Kind,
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
            TimeLabel = s.Slot.TimeLabel,
        },
        DoctorName = s.DoctorName,
        DayIndex = s.DayIndex,
        Session = s.Session,
        IsDisabled = s.IsDisabled,
        IsOpen = s.IsOpen,
        IsBookable = s.IsOpen && !s.IsDisabled,
        CompactTimeRange = ClinicSlotFormatting.CompactRange(s.Slot.StartMins, s.Slot.DurationMins),
    };

    private static string DescribeAppointment(PatientAppointment a) =>
        $"{a.Title} ({ClinicMockData.FormatTimeRange(a.StartMins, a.DurationMins)}, {a.DateLabel})";

    public RegisteredPatientAccount? FindAccountByEmail(string email)
    {
        lock (_sync)
        {
            var target = email.Trim();
            return _accounts.FirstOrDefault(a => string.Equals(a.Email, target, StringComparison.OrdinalIgnoreCase));
        }
    }

    public bool HasAnyPatientAccounts()
    {
        lock (_sync)
        {
            return _accounts.Count > 0;
        }
    }

    public RegisteredPatientAccount RegisterPatientAccount(string? fullName, string email, string password)
    {
        lock (_sync)
        {
            var trimmedEmail = email.Trim();
            var derivedName = string.IsNullOrWhiteSpace(fullName) ? DeriveNameFromEmail(trimmedEmail) : fullName.Trim();
            var account = new RegisteredPatientAccount
            {
                Name = derivedName,
                Email = trimmedEmail,
                Password = HashPassword(password),
                CreatedAt = DateTime.UtcNow,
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
            var salt = Convert.FromHexString(parts[1]);
            var expected = Convert.FromHexString(parts[2]);
            var derived = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
            return CryptographicOperations.FixedTimeEquals(derived, expected);
        }

        var a = Encoding.UTF8.GetBytes(account.Password);
        var b = Encoding.UTF8.GetBytes(password);
        return CryptographicOperations.FixedTimeEquals(a, b);
    }

    public (string Code, string Token)? CreatePasswordResetChallenge(string email)
    {
        lock (_sync)
        {
            var account = _accounts.FirstOrDefault(a => string.Equals(a.Email, email.Trim(), StringComparison.OrdinalIgnoreCase));
            if (account is null) return null;

            var code = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString(CultureInfo.InvariantCulture);
            var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

            _resetChallenges[account.Email] = new PasswordResetChallenge
            {
                Email = account.Email,
                CodeHash = SHA256.HashData(Encoding.UTF8.GetBytes(code)),
                TokenHash = SHA256.HashData(Encoding.UTF8.GetBytes(token)),
                ExpiresAtMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + 15 * 60 * 1000,
                Attempts = 0,
            };

            return (code, token);
        }
    }

    public void ClearPasswordResetChallenge(string email)
    {
        lock (_sync)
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
        lock (_sync)
        {
            var key = email.Trim();
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            if (!_resetChallenges.TryGetValue(key, out var challenge) || challenge.ExpiresAtMs <= nowMs)
            {
                _resetChallenges.Remove(key);
                return (false, "Verification code or reset link is invalid or expired. Request a new email.");
            }

            if (challenge.Attempts >= 5)
            {
                _resetChallenges.Remove(key);
                return (false, "Too many invalid attempts. Please request a new reset code.");
            }

            var codeMatch = !string.IsNullOrWhiteSpace(code) &&
                            CryptographicOperations.FixedTimeEquals(
                                SHA256.HashData(Encoding.UTF8.GetBytes(code.Trim())),
                                challenge.CodeHash);

            var tokenMatch = !string.IsNullOrWhiteSpace(token) &&
                             CryptographicOperations.FixedTimeEquals(
                                 SHA256.HashData(Encoding.UTF8.GetBytes(token.Trim())),
                                 challenge.TokenHash);

            if (!codeMatch && !tokenMatch)
            {
                challenge.Attempts++;
                if (challenge.Attempts >= 5) _resetChallenges.Remove(key);
                return (false, "Invalid verification code. Please check your inbox and try again.");
            }

            var account = _accounts.FirstOrDefault(a => string.Equals(a.Email, key, StringComparison.OrdinalIgnoreCase));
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

    public List<PatientAppointment> GetAppointments()
    {
        lock (_sync)
        {
            return _appointments.Select(CloneAppointment).ToList();
        }
    }

    public List<PatientAppointment> GetAppointmentsForUser(AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            return _appointments
                .Where(a => isAdmin || SameEmail(a.PatientEmail, user.Email))
                .Select(CloneAppointment)
                .ToList();
        }
    }

    public List<ScheduleTicket> GetTickets()
    {
        lock (_sync)
        {
            return _tickets.Select(CloneTicket).ToList();
        }
    }

    public List<ScheduleTicket> GetTicketsForUser(AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            return _tickets
                .Where(t => isAdmin || SameEmail(t.PatientEmail, user.Email))
                .Select(CloneTicket)
                .ToList();
        }
    }

    public List<ClinicNotification> GetNotificationsForUser(AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            return _notifications
                .Where(n => isAdmin || SameEmail(n.RecipientEmail, user.Email))
                .Select(CloneNotification)
                .ToList();
        }
    }

    public HashSet<string> GetCheckedInIds()
    {
        lock (_sync)
        {
            return new HashSet<string>(_checkedInIds, StringComparer.Ordinal);
        }
    }

    public QueueState GetQueueState()
    {
        lock (_sync)
        {
            MaybeAutoAdvance();
            return new QueueState
            {
                NowServing = _queueState.NowServing,
                TotalIssued = _queueState.TotalIssued,
                AutoAdvanceEnabled = _queueState.AutoAdvanceEnabled,
                IntervalSeconds = _queueState.IntervalSeconds,
                AutoApproveTickets = _queueState.AutoApproveTickets,
                LastUpdatedLabel = _queueState.LastUpdatedLabel,
            };
        }
    }

    public List<ExtendedSlotRecord> GetAllSlotRecords()
    {
        lock (_sync)
        {
            return _slots.Select(CloneSlotRecord).ToList();
        }
    }

    public List<ExtendedSlotRecord> GetAvailableSlotRecords()
    {
        lock (_sync)
        {
            return _slots.Where(s => s.IsOpen && !s.IsDisabled).Select(CloneSlotRecord).ToList();
        }
    }

    public ExtendedSlotRecord? FindSlotRecord(string? slotId)
    {
        if (string.IsNullOrWhiteSpace(slotId)) return null;
        lock (_sync)
        {
            var found = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
            return found is null ? null : CloneSlotRecord(found);
        }
    }

    public (bool Success, string Message) TryBookAppointments(IReadOnlyList<PatientAppointment> items)
    {
        lock (_sync)
        {
            if (items is null || items.Count == 0)
            {
                return (false, "Select at least one clinic slot to book.");
            }

            var owner = items[0].PatientEmail;
            if (string.IsNullOrWhiteSpace(owner) || items.Any(i => !SameEmail(i.PatientEmail, owner)))
            {
                return (false, "Your session could not be verified. Please log in again.");
            }

            var staged = new List<(ExtendedSlotRecord Slot, PatientAppointment Item)>(items.Count);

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

                var alreadyHeld = _appointments.FirstOrDefault(a =>
                    AppointmentStatus.IsActive(a) && SameEmail(a.PatientEmail, owner) && a.SlotId == slot.Slot.SlotId);
                if (alreadyHeld is not null)
                {
                    return (false,
                        $"You already have an active ({alreadyHeld.Status.ToLowerInvariant()}) appointment for slot {slot.Slot.SlotId}: {DescribeAppointment(alreadyHeld)}. Withdraw it or wait for a doctor's response before booking it again.");
                }

                if (slot.IsDisabled)
                {
                    return (false, $"Slot {slot.Slot.SlotId} has been closed by the clinic. Please choose another slot.");
                }

                if (!slot.IsOpen)
                {
                    return (false, $"Slot {slot.Slot.SlotId} has already been approved and locked for another patient. Please choose another slot.");
                }

                var start = slot.Slot.StartMins;
                var end = start + slot.Slot.DurationMins;

                var conflict = FindOverlap(owner, slot.DayIndex, start, end, null);
                if (conflict is not null)
                {
                    return (false,
                        $"Slot {slot.Slot.SlotId} ({ClinicMockData.FormatTimeRange(start, slot.Slot.DurationMins)}) overlaps your active appointment {DescribeAppointment(conflict)}. Choose a time that does not overlap.");
                }

                var overlappingStep = staged.FirstOrDefault(x =>
                    x.Slot.DayIndex == slot.DayIndex &&
                    start < x.Slot.Slot.StartMins + x.Slot.Slot.DurationMins &&
                    end > x.Slot.Slot.StartMins);
                if (overlappingStep.Slot is not null)
                {
                    return (false,
                        $"Slots {overlappingStep.Slot.Slot.SlotId} and {slot.Slot.SlotId} overlap in time, so they cannot be booked together.");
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

                if (item.Status == AppointmentStatus.Confirmed)
                {
                    slot.IsOpen = false;
                    slot.IsBookable = false;
                    DeclineCompetingPending(slot.Slot.SlotId, item.Id, item.ApprovedBy ?? "Clinic Admin");
                }
            }

            IssueQueueTickets(staged.Count);
            return (true, string.Empty);
        }
    }

    public (bool Success, string Message) WithdrawPendingAppointment(string id, AuthUser user)
    {
        lock (_sync)
        {
            var idx = _appointments.FindIndex(a => a.Id == id && SameEmail(a.PatientEmail, user.Email));
            if (idx == -1)
            {
                return (false, "That appointment could not be found in your account.");
            }

            var target = _appointments[idx];
            if (target.Status == AppointmentStatus.Confirmed)
            {
                return (false, "Approved appointments are locked. File a change ticket to reschedule or cancel instead.");
            }

            if (target.Status != AppointmentStatus.Pending)
            {
                return (false, $"This appointment is already {target.Status.ToLowerInvariant()} and cannot be withdrawn.");
            }

            _appointments.RemoveAt(idx);
            _checkedInIds.Remove(target.Id);
            ReleaseSlot(target.SlotId);
            RetireQueueTicket();
            return (true, $"Withdrew your pending {target.Title} request. Slot {target.SlotId} is available.");
        }
    }

    public (bool Success, string Message) CheckInAppointment(string id, AuthUser user)
    {
        lock (_sync)
        {
            var target = _appointments.FirstOrDefault(a => a.Id == id && SameEmail(a.PatientEmail, user.Email));
            if (target is null)
            {
                return (false, "That appointment could not be found in your account.");
            }

            if (!AppointmentStatus.IsActive(target))
            {
                return (false, $"A {target.Status.ToLowerInvariant()} appointment cannot be checked in to the queue.");
            }

            _checkedInIds.Add(target.Id);
            return (true, $"You are checked in for {target.Title}.");
        }
    }

    public (bool Success, string Message) ApproveAppointment(string id, string doctorName)
    {
        lock (_sync)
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
            return ApproveSinglePending(target, doctorName);
        }
    }

    public int ApproveAllPendingAppointments(string doctorName)
    {
        lock (_sync)
        {
            var count = 0;
            foreach (var apt in _appointments.Where(a => a.Status == AppointmentStatus.Pending).ToList())
            {
                if (apt.Status != AppointmentStatus.Pending) continue;
                if (ApproveSinglePending(apt, doctorName).Success)
                {
                    count++;
                }
            }
            return count;
        }
    }

    public (bool Success, string Message) DeclineAppointment(string id, string doctorName, string? note = null)
    {
        lock (_sync)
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
            ReleaseSlot(target.SlotId);
            RetireQueueTicket();

            var detail = string.IsNullOrWhiteSpace(note) ? "Please choose another available slot." : note.Trim();
            PushNotification(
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

    public (ScheduleTicket? Ticket, string? Error) FileTicket(
        AuthUser user,
        string appointmentId,
        string requestType,
        string? requestedSlotId,
        string reason)
    {
        lock (_sync)
        {
            if (string.IsNullOrWhiteSpace(reason))
            {
                return (null, "Please explain why you need to change this appointment.");
            }

            var apt = _appointments.FirstOrDefault(a => a.Id == appointmentId && SameEmail(a.PatientEmail, user.Email));
            if (apt is null)
            {
                return (null, "That appointment could not be found in your account.");
            }

            if (apt.Status != AppointmentStatus.Confirmed)
            {
                return (null,
                    apt.Status == AppointmentStatus.Pending
                        ? "Only approved appointments need a change ticket. Withdraw a pending request instead."
                        : $"This appointment is {apt.Status.ToLowerInvariant()}, so it can no longer be changed.");
            }

            if (_tickets.Any(t => t.AppointmentId == apt.Id && t.Status == "Pending"))
            {
                return (null, "A change ticket for this appointment is already pending. Wait for the admin's decision before filing another.");
            }

            var isCancel = string.Equals(requestType, "cancel", StringComparison.OrdinalIgnoreCase);
            if (!isCancel && !string.Equals(requestType, "reschedule", StringComparison.OrdinalIgnoreCase))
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

                var targetError = ValidateRescheduleTarget(apt, target);
                if (targetError is not null)
                {
                    return (null, targetError);
                }
            }

            var targetDay = target is not null && target.DayIndex >= 0 && target.DayIndex < ClinicCatalogService.WeekDays.Count
                ? ClinicCatalogService.WeekDays[target.DayIndex]
                : null;

            var summary = isCancel
                ? "Cancel approved appointment"
                : $"{targetDay?.ShortDate ?? "Selected day"} · {ClinicSlotFormatting.TrimLeadingZero(target!.Slot.TimeLabel)} ({target.Slot.SlotId})";

            var ticket = new ScheduleTicket
            {
                Id = NewTicketId(),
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
                ApprovedBy = null,
                AdminNote = null,
                CreatedAt = $"Today, {FormatCurrentTime()}",
                Automated = false,
            };

            if (_queueState.AutoApproveTickets && CanAutoApprove(ticket))
            {
                const string autoApprover = "Clinic Auto-Scheduler";
                ticket.Status = "Approved";
                ticket.ApprovedBy = autoApprover;
                ticket.Automated = true;
                ticket.AdminNote = "Automatically approved — no schedule conflict detected.";
                _tickets.Insert(0, ticket);
                ApplyApprovedTicket(ticket, apt, autoApprover, target);
                PushNotification(
                    $"Ticket {ticket.Id} Approved",
                    $"{ticket.RequestType} for {ticket.AppointmentTitle} ({ticket.RequestedSummary}).",
                    autoApprover,
                    ticket.PatientName,
                    ticket.AppointmentTitle,
                    NotificationKinds.TicketApproved,
                    ticket.PatientEmail);
                return (CloneTicket(ticket), null);
            }

            _tickets.Insert(0, ticket);
            return (CloneTicket(ticket), null);
        }
    }

    public (bool Success, string Message) ApproveTicket(
        string ticketId,
        string doctorName,
        string? overrideSlotId,
        string? adminNote)
    {
        lock (_sync)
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
                var finalSlotId = !string.IsNullOrWhiteSpace(overrideSlotId) ? overrideSlotId : ticket.RequestedSlotId;
                if (string.IsNullOrWhiteSpace(finalSlotId))
                {
                    return (false, "Choose the slot to move this appointment to before approving.");
                }

                target = _slots.FirstOrDefault(s => s.Slot.SlotId == finalSlotId);
                if (target is null)
                {
                    return (false, $"Slot {finalSlotId} does not exist.");
                }

                var targetError = ValidateRescheduleTarget(apt, target);
                if (targetError is not null)
                {
                    return (false, $"Cannot approve: {targetError}");
                }
            }

            if (target is not null)
            {
                var day = ClinicCatalogService.WeekDays[target.DayIndex];
                ticket.RequestedDayIndex = target.DayIndex;
                ticket.RequestedSlotId = target.Slot.SlotId;
                ticket.RequestedStartMins = target.Slot.StartMins;
                ticket.RequestedSummary = $"{day.ShortDate} · {ClinicSlotFormatting.TrimLeadingZero(target.Slot.TimeLabel)} ({target.Slot.SlotId})";
            }

            ticket.Status = "Approved";
            ticket.ApprovedBy = doctorName;
            ticket.AdminNote = string.IsNullOrWhiteSpace(adminNote) ? $"Approved by Dr. {doctorName}." : adminNote.Trim();

            ApplyApprovedTicket(ticket, apt, doctorName, target);
            PushNotification(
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
        lock (_sync)
        {
            var ticket = _tickets.FirstOrDefault(t => t.Id == ticketId && t.Status == "Pending");
            if (ticket is null)
            {
                return (false, "That ticket is no longer pending.");
            }

            ticket.Status = "Declined";
            ticket.ApprovedBy = doctorName;
            ticket.AdminNote = string.IsNullOrWhiteSpace(adminNote) ? $"Declined by Dr. {doctorName}." : adminNote.Trim();

            PushNotification(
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
        lock (_sync)
        {
            var processed = 0;
            foreach (var ticket in _tickets.Where(t => t.Status == "Pending").ToList())
            {
                if (!CanAutoApprove(ticket)) continue;

                var apt = _appointments.First(a => a.Id == ticket.AppointmentId);
                var target = ticket.RequestType == "Reschedule"
                    ? _slots.FirstOrDefault(s => s.Slot.SlotId == ticket.RequestedSlotId)
                    : null;

                ticket.Status = "Approved";
                ticket.ApprovedBy = doctorName;
                ticket.Automated = true;
                ticket.AdminNote = $"Batch auto-approved under Dr. {doctorName} without OPD slot conflict.";

                ApplyApprovedTicket(ticket, apt, doctorName, target);
                PushNotification(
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

    public void ToggleAutoApproveTickets()
    {
        lock (_sync)
        {
            _queueState.AutoApproveTickets = !_queueState.AutoApproveTickets;
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public void ToggleAutoQueue()
    {
        lock (_sync)
        {
            _queueState.AutoAdvanceEnabled = !_queueState.AutoAdvanceEnabled;
            _lastAutoAdvanceMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public void SetQueueInterval(int seconds)
    {
        lock (_sync)
        {
            _queueState.IntervalSeconds = Math.Clamp(seconds, 2, 60);
            _queueState.LastUpdatedLabel = "Just now";
        }
    }

    public (bool Success, string Message) AdvanceQueue()
    {
        lock (_sync)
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

    public void ResetQueue()
    {
        lock (_sync)
        {
            _queueState = new QueueState
            {
                NowServing = 0,
                TotalIssued = _appointments.Count(AppointmentStatus.IsActive),
                AutoAdvanceEnabled = false,
                IntervalSeconds = _queueState.IntervalSeconds,
                AutoApproveTickets = _queueState.AutoApproveTickets,
                LastUpdatedLabel = "Idle",
            };
            _lastAutoAdvanceMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        }
    }

    public int AutoCheckInAllConfirmed()
    {
        lock (_sync)
        {
            var added = 0;
            foreach (var apt in _appointments.Where(a => a.Status == AppointmentStatus.Confirmed))
            {
                if (_checkedInIds.Add(apt.Id))
                {
                    added++;
                }
            }
            return added;
        }
    }

    public (bool Success, string Message) ToggleSlotAvailability(string slotId)
    {
        lock (_sync)
        {
            var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
            if (slot is null)
            {
                return (false, $"Slot {slotId} does not exist.");
            }

            if (!slot.IsDisabled)
            {
                var holder = _appointments.FirstOrDefault(a => AppointmentStatus.IsActive(a) && a.SlotId == slotId);
                if (holder is not null)
                {
                    return (false,
                        $"Slot {slotId} cannot be closed: it holds a {holder.Status.ToLowerInvariant()} booking for {holder.PatientName}. Decline or cancel that booking first.");
                }
            }

            slot.IsDisabled = !slot.IsDisabled;
            slot.IsBookable = slot.IsOpen && !slot.IsDisabled;
            return (true, slot.IsDisabled ? $"Closed slot {slotId}." : $"Re-opened slot {slotId}.");
        }
    }

    public (bool Success, string Message) AddCustomSlot(int dayIndex, string deptCode, string doctorName, string timeHhMm)
    {
        lock (_sync)
        {
            var startMins = ClinicMockData.ParseTimeInputToMinutes(timeHhMm);
            if (startMins < 0)
            {
                return (false, "Enter a valid HH:MM time.");
            }

            var normalizedDept = (deptCode ?? string.Empty).Trim().ToUpperInvariant();
            if (!ClinicCatalogService.Departments.TryGetValue(normalizedDept, out var dept))
            {
                return (false, "Invalid department code.");
            }

            var weekDays = ClinicCatalogService.WeekDays;
            if (dayIndex < 0 || dayIndex >= weekDays.Count)
            {
                return (false,
                    $"Choose a day between {weekDays[0].ShortDate} and {weekDays[^1].ShortDate}.");
            }

            var endMins = startMins + dept.DurationMins;
            if (endMins > 24 * 60)
            {
                return (false, $"A {dept.Code} slot starting at {ClinicMockData.FormatMinutesTo12Hour(startMins)} would run past midnight.");
            }

            var dayInfo = weekDays[dayIndex];
            var resolvedDoc = string.IsNullOrWhiteSpace(doctorName)
                ? ClinicCatalogService.DefaultDeptDoctors.GetValueOrDefault(dept.Code, "Patrick Dimandal")
                : doctorName.Trim();

            var doctor = ClinicCatalogService.Doctors.FirstOrDefault(d => d.Name == resolvedDoc);
            if (doctor is null)
            {
                return (false, $"Unknown doctor: {resolvedDoc}.");
            }
            if (doctor.DeptCode != dept.Code)
            {
                return (false, $"Dr. {doctor.Name} is assigned to {doctor.DeptCode}, not {dept.Code}. Pick a {dept.Code} doctor.");
            }

            if (_slots.Any(s => s.DayIndex == dayIndex && s.Slot.DeptCode == dept.Code && s.Slot.StartMins == startMins))
            {
                return (false, $"A {dept.Code} slot at {ClinicMockData.FormatMinutesTo12Hour(startMins)} on {dayInfo.ShortDate} already exists.");
            }

            var overlapping = _slots.FirstOrDefault(s =>
                s.DayIndex == dayIndex &&
                s.DoctorName == resolvedDoc &&
                startMins < s.Slot.StartMins + s.Slot.DurationMins &&
                endMins > s.Slot.StartMins);
            if (overlapping is not null)
            {
                return (false,
                    $"Dr. {resolvedDoc} already has {overlapping.Slot.SlotId} ({ClinicMockData.FormatTimeRange(overlapping.Slot.StartMins, overlapping.Slot.DurationMins)}) on {dayInfo.ShortDate}. Slots for the same doctor cannot overlap.");
            }

            var dayTag = dayInfo.Short.ToUpperInvariant();
            var sequence = _slots.Count(s => s.DayIndex == dayIndex && s.Slot.DeptCode == dept.Code) + 1;
            var slotId = $"PGH-{dayTag}-{dept.Code}-{sequence:D2}";
            while (_slots.Any(s => s.Slot.SlotId == slotId))
            {
                sequence++;
                slotId = $"PGH-{dayTag}-{dept.Code}-{sequence:D2}";
            }

            _slots.Add(new ExtendedSlotRecord
            {
                Slot = new ClinicSlot
                {
                    SlotId = slotId,
                    DeptCode = dept.Code,
                    DeptName = dept.Name,
                    StartMins = startMins,
                    DurationMins = dept.DurationMins,
                    TimeLabel = ClinicMockData.FormatMinutesTo12Hour(startMins),
                },
                DoctorName = resolvedDoc,
                DayIndex = dayIndex,
                Session = startMins < 720 ? "Morning OPD" : "Afternoon OPD",
                IsDisabled = false,
                IsOpen = true,
                IsBookable = true,
                CompactTimeRange = ClinicSlotFormatting.CompactRange(startMins, dept.DurationMins),
            });

            return (true, $"Added {slotId} ({resolvedDoc}) on {dayInfo.ShortDate} at {ClinicMockData.FormatMinutesTo12Hour(startMins)}.");
        }
    }

    public void ResetDefaultSlots()
    {
        lock (_sync)
        {
            _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
            SyncSlotOpenState();
        }
    }

    public void ResetAllSystemData()
    {
        lock (_sync)
        {
            _appointments.Clear();
            _tickets.Clear();
            _notifications.Clear();
            _checkedInIds.Clear();
            _queueState = new QueueState
            {
                NowServing = 0,
                TotalIssued = 0,
                AutoAdvanceEnabled = false,
                IntervalSeconds = 5,
                AutoApproveTickets = false,
                LastUpdatedLabel = "Idle",
            };
            _slots = ClinicCatalogService.BuildDefaultExtendedSlots();
            SyncSlotOpenState();
        }
    }

    public void MarkNotificationRead(string id, AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            var notif = _notifications.FirstOrDefault(n =>
                n.Id == id && (isAdmin || SameEmail(n.RecipientEmail, user.Email)));
            if (notif is not null) notif.Read = true;
        }
    }

    public void MarkAllNotificationsRead(AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            foreach (var n in _notifications)
            {
                if (isAdmin || SameEmail(n.RecipientEmail, user.Email))
                {
                    n.Read = true;
                }
            }
        }
    }

    public void ClearNotifications(AuthUser user)
    {
        lock (_sync)
        {
            var isAdmin = user.Role == "Admin";
            _notifications.RemoveAll(n => isAdmin || SameEmail(n.RecipientEmail, user.Email));
        }
    }

    // ---------- Private Helpers (called inside _sync lock) ----------

    private (bool Success, string Message) ApproveSinglePending(PatientAppointment target, string doctorName)
    {
        var slot = !string.IsNullOrEmpty(target.SlotId)
            ? _slots.FirstOrDefault(s => s.Slot.SlotId == target.SlotId)
            : null;

        if (slot is not null && !slot.IsOpen)
        {
            return (false, $"Slot {target.SlotId} is already locked by another approved booking. Decline this request instead.");
        }

        target.Status = AppointmentStatus.Confirmed;
        target.ApprovedBy = doctorName;

        if (slot is not null)
        {
            slot.IsOpen = false;
            slot.IsBookable = false;
            DeclineCompetingPending(slot.Slot.SlotId, target.Id, doctorName);
        }

        PushNotification(
            $"{target.Title} Approved",
            $"{target.PatientName} · {target.DateLabel} at {target.TimeLabel} ({target.DurationMins}m).",
            doctorName,
            target.PatientName,
            target.Title,
            NotificationKinds.Approved,
            target.PatientEmail);

        return (true, $"Approved {target.Title} for {target.PatientName}.");
    }

    private void DeclineCompetingPending(string slotId, string winnerAppointmentId, string doctorName)
    {
        var competing = _appointments
            .Where(a => a.Status == AppointmentStatus.Pending && a.SlotId == slotId && a.Id != winnerAppointmentId)
            .ToList();

        foreach (var other in competing)
        {
            other.Status = AppointmentStatus.Declined;
            other.ApprovedBy = doctorName;
            _checkedInIds.Remove(other.Id);
            RetireQueueTicket();

            PushNotification(
                $"{other.Title} Declined",
                $"{other.PatientName} · {other.DateLabel} at {other.TimeLabel} ({other.DurationMins}m). This slot was approved for another patient; please book another available slot.",
                doctorName,
                other.PatientName,
                other.Title,
                NotificationKinds.Declined,
                other.PatientEmail);
        }
    }

    private void MaybeAutoAdvance()
    {
        if (!_queueState.AutoAdvanceEnabled) return;
        var intervalMs = Math.Max(2, _queueState.IntervalSeconds) * 1000L;
        var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if (nowMs - _lastAutoAdvanceMs < intervalMs) return;

        _lastAutoAdvanceMs = nowMs;
        if (_queueState.NowServing >= _queueState.TotalIssued)
        {
            _queueState.AutoAdvanceEnabled = false;
            _queueState.LastUpdatedLabel = "Queue caught up";
            return;
        }

        _queueState.NowServing += 1;
        _queueState.LastUpdatedLabel = FormatCurrentTime();
    }

    private void IssueQueueTickets(int count) => _queueState.TotalIssued += count;

    private void RetireQueueTicket() =>
        _queueState.TotalIssued = Math.Max(_queueState.NowServing, _queueState.TotalIssued - 1);

    private void ReleaseSlot(string? slotId)
    {
        if (string.IsNullOrWhiteSpace(slotId)) return;
        var slot = _slots.FirstOrDefault(s => s.Slot.SlotId == slotId);
        if (slot is null) return;
        if (_appointments.Any(a => a.Status == AppointmentStatus.Confirmed && a.SlotId == slotId)) return;
        slot.IsOpen = true;
        slot.IsBookable = !slot.IsDisabled;
    }

    private void SyncSlotOpenState()
    {
        foreach (var slot in _slots)
        {
            slot.IsOpen = !_appointments.Any(a =>
                a.Status == AppointmentStatus.Confirmed && a.SlotId == slot.Slot.SlotId);
            slot.IsBookable = slot.IsOpen && !slot.IsDisabled;
        }
    }

    private PatientAppointment? FindOverlap(
        string patientEmail,
        int dayIndex,
        int startMins,
        int endMins,
        string? ignoreAppointmentId) =>
        _appointments.FirstOrDefault(a =>
            AppointmentStatus.IsActive(a) &&
            SameEmail(a.PatientEmail, patientEmail) &&
            a.DayIndex == dayIndex &&
            a.Id != ignoreAppointmentId &&
            startMins < a.StartMins + a.DurationMins &&
            endMins > a.StartMins);

    private string? ValidateRescheduleTarget(PatientAppointment apt, ExtendedSlotRecord target)
    {
        var id = target.Slot.SlotId;
        if (id == apt.SlotId)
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

        var conflict = FindOverlap(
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

    private bool CanAutoApprove(ScheduleTicket ticket)
    {
        var apt = _appointments.FirstOrDefault(a => a.Id == ticket.AppointmentId);
        if (apt is null || apt.Status != AppointmentStatus.Confirmed) return false;
        if (ticket.RequestType == "Cancel") return true;
        if (string.IsNullOrEmpty(ticket.RequestedSlotId)) return false;

        var target = _slots.FirstOrDefault(s => s.Slot.SlotId == ticket.RequestedSlotId);
        return target is not null && ValidateRescheduleTarget(apt, target) is null;
    }

    private void ApplyApprovedTicket(
        ScheduleTicket ticket,
        PatientAppointment apt,
        string approverName,
        ExtendedSlotRecord? target)
    {
        _checkedInIds.Remove(apt.Id);

        if (ticket.RequestType == "Cancel" || target is null)
        {
            var heldSlotId = apt.SlotId;
            apt.Status = AppointmentStatus.Cancelled;
            apt.ApprovedBy = approverName;
            ReleaseSlot(heldSlotId);
            RetireQueueTicket();
            return;
        }

        var previousSlotId = apt.SlotId;
        var day = ClinicCatalogService.WeekDays[target.DayIndex];
        var deptShort = ClinicCatalogService.Departments.TryGetValue(target.Slot.DeptCode, out var deptInfo)
            ? deptInfo.ShortName
            : target.Slot.DeptCode;

        apt.DayIndex = day.Index;
        apt.DateLabel = day.ShortDate;
        apt.MonthShort = day.MonthShort;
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
        target.IsBookable = false;
        DeclineCompetingPending(target.Slot.SlotId, apt.Id, approverName);
        ReleaseSlot(previousSlotId);
    }

    private string NewTicketId()
    {
        string id;
        do
        {
            id = $"TKT-{RandomNumberGenerator.GetInt32(1000, 10000)}";
        } while (_tickets.Any(t => t.Id == id));
        return id;
    }

    private void PushNotification(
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
            Id = $"notif-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{RandomNumberGenerator.GetInt32(1000, 10000)}",
            RecipientEmail = recipientEmail,
            Title = title,
            Message = message,
            ApprovedBy = approvedBy,
            PatientName = patientName,
            AppointmentTitle = appointmentTitle,
            Timestamp = FormatCurrentTime(),
            Read = false,
            Kind = kind,
        });

        if (_notifications.Count > 40)
        {
            _notifications.RemoveRange(40, _notifications.Count - 40);
        }
    }
}
