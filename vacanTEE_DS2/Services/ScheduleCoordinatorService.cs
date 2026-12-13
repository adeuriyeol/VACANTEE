using System.Globalization;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Engines;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

public sealed class ItineraryEvaluation
{
    public bool IsValid { get; init; }
    public string? Error { get; init; }
    public List<ScheduleStep> Steps { get; init; } = new();
    public int TotalWaitMins { get; init; }
}

public sealed class ScheduleCoordinatorService
{
    private readonly CombinatoricsEngine _engine1 = new();
    private readonly QueueRecurrenceEngine _engine2 = new();

    private ScheduleComputeResponseDto ComputeSingleOrder(
        IReadOnlyList<ExtendedSlotRecord> daySlotRecords,
        IReadOnlyList<string> requiredDepts,
        int arrivalMins)
    {
        var records = daySlotRecords ?? Array.Empty<ExtendedSlotRecord>();
        var depts = requiredDepts?.ToList() ?? new List<string>();
        var rawSlots = records.Select(r => r.Slot).ToList();

        var recordBySlotId = new Dictionary<string, ExtendedSlotRecord>(StringComparer.Ordinal);
        foreach (var r in records)
        {
            recordBySlotId.TryAdd(r.Slot.SlotId, r);
        }

        var durations = BuildDurations(rawSlots);
        var e1 = _engine1.Run(rawSlots, depts, arrivalMins);
        var e2 = _engine2.Run(e1, arrivalMins, durations);

        var evaluated = e2.Status == "SUCCESS"
            ? e2.RankedSchedules.Select(rs => MapRankedSchedule(rs, recordBySlotId)).ToList()
            : new List<EvaluatedScheduleDto>();

        var structuralProof = evaluated.Count > 0
            ? BuildStructuralInductionProof(evaluated[0].Steps, arrivalMins)
            : null;

        var e2Message = e1.Status == "SUCCESS" && e1.ValidCount == 0
            ? BuildNoValidScheduleMessage(e1, arrivalMins)
            : e2.ErrorMessage;

        return new ScheduleComputeResponseDto
        {
            ArrivalMins = arrivalMins,
            RequiredDepts = depts,
            Engine1 = MapEngine1(e1),
            Engine2 = new Engine2Dto
            {
                Status = e2.Status,
                ErrorMessage = e2Message,
                TotalWaitMins = e2.TotalWaitMins,
                RecursiveTrace = e2.RecursiveTrace,
                InductionProofSummary = e2.InductionProofSummary,
                StructuralInduction = structuralProof,
                EvaluatedSchedules = evaluated,
            },
        };
    }

    private sealed class CandidatePlan
    {
        public required List<string> DeptOrder { get; init; }
        public required string OrderKey { get; init; }
        public bool IsExactUserOrder { get; init; }
        public required EvaluatedScheduleDto Schedule { get; init; }
        public required Engine1SummaryDto Engine1Summary { get; init; }
    }

    private List<SuggestedCombinationDto> BuildSuggestedCombinations(
        IReadOnlyList<ExtendedSlotRecord> daySlotRecords,
        IReadOnlyList<string> userDepts,
        int arrivalMins,
        ScheduleComputeResponseDto baseResponse)
    {
        if (baseResponse.Engine1.Status != "SUCCESS" || baseResponse.Engine1.FcpTotal == 0 || userDepts.Count == 0 || userDepts.Count > 5)
        {
            return new List<SuggestedCombinationDto>();
        }

        var normalizedUserOrder = userDepts.Select(d => d.Trim().ToUpperInvariant()).ToList();
        var userOrderKey = string.Join(">", normalizedUserOrder);
        var orders = normalizedUserOrder.Count >= 2
            ? GenerateDepartmentPermutations(normalizedUserOrder)
            : new List<List<string>> { normalizedUserOrder };

        var bySlotChain = new Dictionary<string, CandidatePlan>(StringComparer.Ordinal);

        foreach (var order in orders)
        {
            var orderKey = string.Join(">", order);
            var computed = orderKey == userOrderKey
                ? baseResponse
                : ComputeSingleOrder(daySlotRecords, order, arrivalMins);

            if (computed.Engine1.Status != "SUCCESS" || computed.Engine2.Status != "SUCCESS") continue;

            var summary = new Engine1SummaryDto
            {
                FcpTotal = computed.Engine1.FcpTotal,
                PermutationTotal = computed.Engine1.PermutationTotal,
                CombinationTotal = computed.Engine1.CombinationTotal,
                ValidCount = computed.Engine1.ValidCount,
            };

            foreach (var sched in computed.Engine2.EvaluatedSchedules)
            {
                var chainKey = string.Join(">", sched.Steps.Select(st => st.SlotId));
                if (string.IsNullOrEmpty(chainKey) || bySlotChain.ContainsKey(chainKey)) continue;
                bySlotChain[chainKey] = new CandidatePlan
                {
                    DeptOrder = order,
                    OrderKey = orderKey,
                    IsExactUserOrder = orderKey == userOrderKey,
                    Schedule = sched,
                    Engine1Summary = summary,
                };
            }
        }

        var allCandidates = bySlotChain.Values.ToList();
        allCandidates.Sort((a, b) =>
        {
            if (a.Schedule.TotalWaitMins != b.Schedule.TotalWaitMins)
                return a.Schedule.TotalWaitMins.CompareTo(b.Schedule.TotalWaitMins);
            if (a.Schedule.FinishMins != b.Schedule.FinishMins)
                return a.Schedule.FinishMins.CompareTo(b.Schedule.FinishMins);
            if (a.IsExactUserOrder != b.IsExactUserOrder)
                return a.IsExactUserOrder ? -1 : 1;
            return QueueRecurrenceEngine.CompareSlotIdSequences(
                a.Schedule.Steps.Select(s => s.SlotId).ToList(),
                b.Schedule.Steps.Select(s => s.SlotId).ToList());
        });

        if (allCandidates.Count == 0) return new List<SuggestedCombinationDto>();

        var distinctWaitTiers = allCandidates.Select(c => c.Schedule.TotalWaitMins).Distinct().Count();
        var hasMorningAndAfternoon =
            allCandidates.Any(c => (c.Schedule.Steps.FirstOrDefault()?.StartMins ?? 0) < 720) &&
            allCandidates.Any(c => (c.Schedule.Steps.FirstOrDefault()?.StartMins ?? 0) >= 720);
        var maxPlans = normalizedUserOrder.Count == 2
            ? (distinctWaitTiers >= 3 && hasMorningAndAfternoon ? 3 : 2)
            : normalizedUserOrder.Count == 3
                ? (distinctWaitTiers >= 4 && hasMorningAndAfternoon && (daySlotRecords.Count + normalizedUserOrder.Count) % 2 == 0 ? 4 : 3)
                : (distinctWaitTiers >= 4 ? 4 : Math.Max(2, Math.Min(3, distinctWaitTiers)));

        var selected = new List<CandidatePlan>();
        var selectedChainKeys = new HashSet<string>(StringComparer.Ordinal);
        var seenOrders = new HashSet<string>(StringComparer.Ordinal);
        var seenWaits = new HashSet<int>();
        var seenFinishes = new HashSet<int>();

        void Pick(CandidatePlan candidate)
        {
            var chainKey = string.Join(">", candidate.Schedule.Steps.Select(s => s.SlotId));
            if (!selectedChainKeys.Add(chainKey)) return;
            seenOrders.Add(candidate.OrderKey);
            seenWaits.Add(candidate.Schedule.TotalWaitMins);
            seenFinishes.Add(candidate.Schedule.FinishMins);
            selected.Add(candidate);
        }

        Pick(allCandidates[0]);

        foreach (var candidate in allCandidates)
        {
            if (selected.Count >= maxPlans) break;
            if (!seenWaits.Contains(candidate.Schedule.TotalWaitMins) && !seenOrders.Contains(candidate.OrderKey))
            {
                Pick(candidate);
            }
        }

        foreach (var candidate in allCandidates)
        {
            if (selected.Count >= maxPlans) break;
            var isNewWait = !seenWaits.Contains(candidate.Schedule.TotalWaitMins);
            var isDistinctWindow = !seenFinishes.Any(f => Math.Abs(f - candidate.Schedule.FinishMins) < 30);
            if (isNewWait || isDistinctWindow)
            {
                Pick(candidate);
            }
        }

        var minTarget = Math.Min(2, maxPlans);
        if (selected.Count < minTarget)
        {
            foreach (var candidate in allCandidates)
            {
                if (selected.Count >= minTarget) break;
                if (!seenOrders.Contains(candidate.OrderKey) || !seenFinishes.Contains(candidate.Schedule.FinishMins))
                {
                    Pick(candidate);
                }
            }
        }

        var minWait = selected[0].Schedule.TotalWaitMins;

        return selected.Select((item, idx) =>
        {
            var s = item.Schedule;
            var isZeroWait = s.TotalWaitMins == 0;
            var stopChain = string.Join(" -> ", s.Steps.Select(st => st.DeptShortName));
            var startLabel = s.Steps.Count > 0 ? s.Steps[0].TimeLabel : ClinicMockData.FormatMinutesTo12Hour(arrivalMins);
            var startsAfternoon = s.Steps.Count > 0 && s.Steps[0].StartMins >= 720;

            string label;
            if (idx == 0)
                label = isZeroWait ? "Best Plan · Zero Wait" : "Best Plan · Shortest Wait";
            else if (isZeroWait)
                label = "Zero-Wait Alternative";
            else if (s.TotalWaitMins == minWait)
                label = !item.IsExactUserOrder ? "Tied Fastest · Reordered" : "Tied Lowest Wait";
            else if (startsAfternoon)
                label = "Afternoon Option";
            else if (!item.IsExactUserOrder)
                label = idx == 1 ? "Fast Alternative · Reordered" : "Balanced Schedule";
            else
                label = "Later Window Option";

            var waitSummary = isZeroWait
                ? "Moves straight from one doctor to the next with zero waiting between stops."
                : $"{s.TotalWaitMins} min{(s.TotalWaitMins == 1 ? "" : "s")} total waiting between appointments.";
            var orderHint = !item.IsExactUserOrder && normalizedUserOrder.Count >= 2
                ? " Adjusts clinic sequence for a smoother schedule."
                : "";
            var reason = $"Starts at {startLabel} ({stopChain}) and finishes by {s.FinishLabel}. {waitSummary}{orderHint}";

            return new SuggestedCombinationDto
            {
                SuggestionRank = idx + 1,
                DeptOrder = item.DeptOrder,
                Label = label,
                Reason = reason,
                IsExactUserOrder = item.IsExactUserOrder,
                IsZeroWait = isZeroWait,
                Schedule = new EvaluatedScheduleDto
                {
                    Rank = idx + 1,
                    IsOptimal = idx == 0,
                    TotalWaitMins = s.TotalWaitMins,
                    FinishMins = s.FinishMins,
                    FinishLabel = s.FinishLabel,
                    Steps = s.Steps,
                    RecursiveTrace = s.RecursiveTrace,
                    InductionCheck = s.InductionCheck,
                    InductionProofSummary = s.InductionProofSummary,
                },
                Engine1Summary = item.Engine1Summary,
            };
        }).ToList();
    }

    public ScheduleComputeResponseDto ComputeSchedule(
        IReadOnlyList<ExtendedSlotRecord> daySlotRecords,
        IReadOnlyList<string> requiredDepts,
        int arrivalMins)
    {
        var baseResponse = ComputeSingleOrder(daySlotRecords, requiredDepts, arrivalMins);
        baseResponse.SuggestedCombinations = BuildSuggestedCombinations(
            daySlotRecords,
            requiredDepts ?? Array.Empty<string>(),
            arrivalMins,
            baseResponse);
        return baseResponse;
    }

    public ScheduleComputeResponseDto ComputeScheduleForDay(
        IReadOnlyList<ExtendedSlotRecord> allRecords,
        int dayIndex,
        string? selectedDoctor,
        IReadOnlyList<string> requiredDepts,
        int arrivalMins)
    {
        var (filteredDayRecords, bookableDayRecords) = FilterDayRecords(allRecords, dayIndex, selectedDoctor);
        var result = ComputeSchedule(bookableDayRecords, requiredDepts, arrivalMins);
        var (alternativeDays, separateBookingOptions, availabilityNotice) = BuildFallbackForFailure(
            allRecords,
            filteredDayRecords,
            bookableDayRecords,
            dayIndex,
            selectedDoctor,
            requiredDepts ?? Array.Empty<string>(),
            arrivalMins,
            result.Engine1,
            result.SuggestedCombinations);

        if (!string.IsNullOrEmpty(availabilityNotice) && result.Engine2.Status == "ERROR")
        {
            result.Engine2.ErrorMessage = availabilityNotice;
        }

        result.AlternativeDays = alternativeDays;
        result.SeparateBookingOptions = separateBookingOptions;
        result.AvailabilityNotice = availabilityNotice;
        return result;
    }

    public OptimizeOrderResponseDto OptimizeOrder(
        IReadOnlyList<ExtendedSlotRecord> daySlotRecords,
        IReadOnlyList<string> depts,
        int arrivalMins,
        bool includeSuggestions = true)
    {
        var reqDepts = depts?.ToList() ?? new List<string>();
        var best = ComputeSingleOrder(daySlotRecords, reqDepts, arrivalMins);

        if (best.Engine1.Status != "SUCCESS" || best.Engine1.FcpTotal == 0)
        {
            return new OptimizeOrderResponseDto
            {
                BestDepts = reqDepts,
                Engine1 = best.Engine1,
                Engine2 = best.Engine2,
                TestedOrdersCount = 0,
                SuggestedCombinations = new(),
            };
        }

        var orders = GenerateDepartmentPermutations(reqDepts);
        var bestDepts = new List<string>(reqDepts);

        foreach (var order in orders)
        {
            var candidate = ComputeSingleOrder(daySlotRecords, order, arrivalMins);
            if (candidate.Engine1.Status != "SUCCESS" || candidate.Engine1.ValidCount == 0) continue;
            if (candidate.Engine2.Status != "SUCCESS" || candidate.Engine2.EvaluatedSchedules.Count == 0) continue;

            if (best.Engine2.Status != "SUCCESS" || IsBetterOrdering(candidate, best))
            {
                bestDepts = order;
                best = candidate;
            }
        }

        var suggested = includeSuggestions
            ? BuildSuggestedCombinations(daySlotRecords, bestDepts, arrivalMins, best)
            : new List<SuggestedCombinationDto>();

        return new OptimizeOrderResponseDto
        {
            BestDepts = bestDepts,
            Engine1 = best.Engine1,
            Engine2 = best.Engine2,
            TestedOrdersCount = orders.Count,
            SuggestedCombinations = suggested,
        };
    }

    public OptimizeOrderResponseDto OptimizeOrderForDay(
        IReadOnlyList<ExtendedSlotRecord> allRecords,
        int dayIndex,
        string? selectedDoctor,
        IReadOnlyList<string> depts,
        int arrivalMins)
    {
        var (filteredDayRecords, bookableDayRecords) = FilterDayRecords(allRecords, dayIndex, selectedDoctor);
        var result = OptimizeOrder(bookableDayRecords, depts, arrivalMins);
        var (alternativeDays, separateBookingOptions, availabilityNotice) = BuildFallbackForFailure(
            allRecords,
            filteredDayRecords,
            bookableDayRecords,
            dayIndex,
            selectedDoctor,
            depts ?? Array.Empty<string>(),
            arrivalMins,
            result.Engine1,
            result.SuggestedCombinations);

        if (!string.IsNullOrEmpty(availabilityNotice) && result.Engine2.Status == "ERROR")
        {
            result.Engine2.ErrorMessage = availabilityNotice;
        }

        result.AlternativeDays = alternativeDays;
        result.SeparateBookingOptions = separateBookingOptions;
        result.AvailabilityNotice = availabilityNotice;
        return result;
    }

    private (
        List<AlternativeDaySuggestionDto> AlternativeDays,
        SeparateBookingOptionsDto? SeparateBookingOptions,
        string? AvailabilityNotice)
        BuildFallbackForFailure(
            IReadOnlyList<ExtendedSlotRecord> allRecords,
            IReadOnlyList<ExtendedSlotRecord> filteredDayRecords,
            IReadOnlyList<ExtendedSlotRecord> bookableDayRecords,
            int dayIndex,
            string? selectedDoctor,
            IReadOnlyList<string> requiredDepts,
            int arrivalMins,
            Engine1Dto engine1,
            IReadOnlyList<SuggestedCombinationDto> suggestedCombinations)
    {
        if (requiredDepts.Count == 0)
        {
            return (new List<AlternativeDaySuggestionDto>(), null, null);
        }

        var (normalized, error) = CombinatoricsEngine.NormalizeDepartments(requiredDepts);
        if (error is not null || normalized.Count == 0)
        {
            return (new List<AlternativeDaySuggestionDto>(), null, null);
        }

        if (engine1.Status == "SUCCESS" && suggestedCombinations.Count > 0)
        {
            return (new List<AlternativeDaySuggestionDto>(), null, null);
        }

        var availableDepts = new List<RemainingDeptSlotDto>();
        var unavailableDepts = new List<UnavailableDeptInfoDto>();

        foreach (var code in normalized)
        {
            var deptShortName = ClinicCatalogService.Departments.TryGetValue(code, out var dInfo)
                ? dInfo.ShortName
                : code;
            var deptDayAll = filteredDayRecords.Where(r => r.Slot.DeptCode == code).ToList();
            var deptEligible = bookableDayRecords
                .Where(r => r.Slot.DeptCode == code && r.Slot.StartMins >= arrivalMins)
                .OrderBy(r => r.Slot.StartMins)
                .ToList();

            if (deptEligible.Count > 0)
            {
                var first = deptEligible[0];
                availableDepts.Add(new RemainingDeptSlotDto
                {
                    DeptCode = code,
                    DeptShortName = deptShortName,
                    OpenCount = deptEligible.Count,
                    FirstSlotId = first.Slot.SlotId,
                    FirstTimeRange = first.CompactTimeRange,
                    DoctorName = first.DoctorName,
                });
            }
            else
            {
                var takenCount = deptDayAll.Count(r => !r.IsOpen && !r.IsDisabled);
                var closedCount = deptDayAll.Count(r => r.IsDisabled);
                var pastArrivalOpenCount = deptDayAll.Count(r => r.IsOpen && !r.IsDisabled && r.Slot.StartMins < arrivalMins);

                var reason = takenCount > 0
                    ? "taken"
                    : closedCount > 0
                        ? "closed"
                        : pastArrivalOpenCount > 0
                            ? "past_arrival"
                            : "no_slots";

                unavailableDepts.Add(new UnavailableDeptInfoDto
                {
                    DeptCode = code,
                    DeptShortName = deptShortName,
                    Reason = reason,
                    TakenCount = takenCount,
                    ClosedCount = closedCount,
                });
            }
        }

        PartialBookingOptionDto? partialPlan = null;
        if (availableDepts.Count >= 2)
        {
            var availCodes = availableDepts.Select(d => d.DeptCode).ToList();
            for (var size = Math.Min(availCodes.Count, 5); size >= 2; size--)
            {
                var subsets = GenerateDepartmentCombinations(availCodes, size);
                List<string>? bestSubOrder = null;
                EvaluatedScheduleDto? bestSubSchedule = null;

                foreach (var sub in subsets)
                {
                    var opt = OptimizeOrder(bookableDayRecords, sub, arrivalMins, includeSuggestions: false);
                    if (opt.Engine1.Status == "SUCCESS" &&
                        opt.Engine2.Status == "SUCCESS" &&
                        opt.Engine2.EvaluatedSchedules.Count > 0)
                    {
                        var top = opt.Engine2.EvaluatedSchedules[0];
                        if (bestSubSchedule is null ||
                            top.TotalWaitMins < bestSubSchedule.TotalWaitMins ||
                            (top.TotalWaitMins == bestSubSchedule.TotalWaitMins &&
                             top.FinishMins < bestSubSchedule.FinishMins))
                        {
                            bestSubOrder = opt.BestDepts;
                            bestSubSchedule = top;
                        }
                    }
                }

                if (bestSubSchedule is not null && bestSubOrder is not null)
                {
                    partialPlan = new PartialBookingOptionDto
                    {
                        DeptOrder = bestSubOrder,
                        DeptLabels = bestSubOrder
                            .Select(c => ClinicCatalogService.Departments.TryGetValue(c, out var d) ? d.ShortName : c)
                            .ToList(),
                        Schedule = bestSubSchedule,
                        SummaryLabel = $"{size} of {normalized.Count} clinics available together",
                    };
                    break;
                }
            }
        }

        var alternativeDays = new List<AlternativeDaySuggestionDto>();
        foreach (var day in ClinicCatalogService.WeekDays)
        {
            if (day.Index == dayIndex) continue;
            var (_, altBookable) = FilterDayRecords(allRecords, day.Index, selectedDoctor);
            var altOpt = OptimizeOrder(altBookable, normalized, arrivalMins, includeSuggestions: false);
            if (altOpt.Engine1.Status == "SUCCESS" &&
                altOpt.Engine2.Status == "SUCCESS" &&
                altOpt.Engine2.EvaluatedSchedules.Count > 0)
            {
                var best = altOpt.Engine2.EvaluatedSchedules[0];
                alternativeDays.Add(new AlternativeDaySuggestionDto
                {
                    DayIndex = day.Index,
                    ShortDate = day.ShortDate,
                    FullDate = day.FullDate,
                    TotalWaitMins = best.TotalWaitMins,
                    FinishLabel = best.FinishLabel,
                    DeptOrder = altOpt.BestDepts,
                    StopSummary = string.Join(" → ", best.Steps.Select(s => $"{s.TimeLabel} {s.DeptShortName}")),
                });
            }
        }

        var takenList = unavailableDepts.Where(d => d.Reason == "taken").ToList();
        var closedList = unavailableDepts.Where(d => d.Reason == "closed").ToList();
        var pastList = unavailableDepts.Where(d => d.Reason == "past_arrival").ToList();
        var arrivalStr = ClinicMockData.FormatMinutesTo12Hour(arrivalMins);

        string reasonLead;
        if (takenList.Count > 0)
        {
            var names = string.Join(", ", takenList.Select(d => d.DeptShortName));
            reasonLead =
                $"Incomplete selection on this day: {names} {(takenList.Count == 1 ? "has" : "have")} no open slots left " +
                "because those slot(s) were already taken and approved for another patient.";
        }
        else if (closedList.Count > 0)
        {
            var names = string.Join(", ", closedList.Select(d => d.DeptShortName));
            reasonLead = $"Incomplete selection on this day: {names} {(closedList.Count == 1 ? "has" : "have")} only closed slots.";
        }
        else if (pastList.Count > 0)
        {
            var names = string.Join(", ", pastList.Select(d => d.DeptShortName));
            reasonLead = $"No open slots remain at or after {arrivalStr} for {names}.";
        }
        else if (unavailableDepts.Count > 0)
        {
            var names = string.Join(", ", unavailableDepts.Select(d => d.DeptShortName));
            reasonLead = $"No open slots are available on this day for {names}.";
        }
        else
        {
            var names = string.Join(" + ", normalized.Select(c =>
                ClinicCatalogService.Departments.TryGetValue(c, out var d) ? d.ShortName : c));
            reasonLead = $"No overlap-free combination exists on this day for {names}: their remaining open hours collide in every visit order.";
        }

        var actionHintParts = new List<string>();
        if (alternativeDays.Count > 0)
        {
            actionHintParts.Add($"try {alternativeDays[0].ShortDate}");
        }
        if (partialPlan is not null)
        {
            actionHintParts.Add($"book the {string.Join(" + ", partialPlan.DeptLabels)} route separately");
        }
        else if (availableDepts.Count > 0)
        {
            actionHintParts.Add("book the remaining open slot(s) separately");
        }

        var availabilityNotice = actionHintParts.Count > 0
            ? $"{reasonLead} You can {string.Join(" or ", actionHintParts)}."
            : reasonLead;

        return (
            alternativeDays,
            new SeparateBookingOptionsDto
            {
                AvailableDepts = availableDepts,
                UnavailableDepts = unavailableDepts,
                PartialPlan = partialPlan,
            },
            availabilityNotice);
    }

    public ItineraryEvaluation EvaluateItinerary(IReadOnlyList<ExtendedSlotRecord> orderedRecords, int arrivalMins)
    {
        if (orderedRecords is null || orderedRecords.Count == 0)
        {
            return new ItineraryEvaluation { IsValid = false, Error = "Select at least one procedure before scheduling an itinerary." };
        }

        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
        {
            return new ItineraryEvaluation { IsValid = false, Error = "Enter a valid arrival time between 12:00 AM and 11:59 PM." };
        }

        var uniqueSlots = new HashSet<string>(orderedRecords.Select(r => r.Slot.SlotId), StringComparer.Ordinal);
        if (uniqueSlots.Count != orderedRecords.Count)
        {
            return new ItineraryEvaluation { IsValid = false, Error = "The same slot cannot appear twice in one itinerary." };
        }

        var uniqueDays = new HashSet<int>(orderedRecords.Select(r => r.DayIndex));
        if (uniqueDays.Count != 1)
        {
            return new ItineraryEvaluation { IsValid = false, Error = "All slots in an itinerary must be on the same day." };
        }

        var slots = orderedRecords.Select(r => r.Slot).ToList();
        var (depts, codeError) = CombinatoricsEngine.NormalizeDepartments(slots.Select(s => s.DeptCode));
        if (codeError is not null)
        {
            return new ItineraryEvaluation { IsValid = false, Error = codeError };
        }

        if (!_engine1.IsValid(slots, depts, arrivalMins))
        {
            return new ItineraryEvaluation
            {
                IsValid = false,
                Error = "That itinerary overlaps in time or starts before your arrival, so it cannot be scheduled.",
            };
        }

        var steps = new List<ScheduleStep>();
        var trace = new List<string>();
        var total = _engine2.ComputeRecursiveWait(
            slots,
            slots.Count - 1,
            arrivalMins,
            BuildDurations(slots),
            steps,
            trace);

        return new ItineraryEvaluation
        {
            IsValid = true,
            Error = null,
            Steps = steps,
            TotalWaitMins = total,
        };
    }

    private sealed class VerificationSpec
    {
        public required string Id { get; init; }
        public required string Category { get; init; }
        public bool IsCoreValidation { get; init; }
        public required string Name { get; init; }
        public required string Desc { get; init; }
        public required string ExpectedOutput { get; init; }
        public required string PlainScenario { get; init; }
        public required string PlainExpected { get; init; }
        public required string PlainWhyMatters { get; init; }
        public required string[] Depts { get; init; }
        public int Arrival { get; init; }
        public required Func<Engine1Result, Engine2Result, bool> Verify { get; init; }
    }

    public List<TestCaseSummaryDto> RunVerificationSuite()
    {
        var baseline = ClinicMockData.GetOpenSlots();
        var deptNames = ClinicMockData.GetDepartmentNames();

        VerificationSpec[] specs =
        [
            new VerificationSpec
            {
                Id = "TC-1",
                Category = "Valid input",
                IsCoreValidation = true,
                Name = "Standard Morning Trio",
                Desc = "Blood Lab, X-Ray, and OPD Consult arriving at 08:00 AM",
                ExpectedOutput = "Correct computation (FCP = 12, P(7,3) = 210, 5 valid schedules, W_3 = 10 mins, Induction verified)",
                PlainScenario = "Typical 3-stop morning visit (Blood Lab, then X-Ray, then Consultation)",
                PlainExpected = "Should find 5 workable back-to-back plans and pick the fastest one with just 10 mins total waiting.",
                PlainWhyMatters = "Confirms the planner finds every overlap-free path and picks the shortest wait accurately.",
                Depts = ["LAB", "RAD", "CON"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e1.FcpTotal == 12 &&
                    e1.PermutationTotal == 210 &&
                    e1.CombinationTotal == 35 &&
                    e1.ValidCount == 5 &&
                    e2.Status == "SUCCESS" &&
                    e2.TotalWaitMins == 10 &&
                    string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-LAB-01>PGH-RAD-01>PGH-CON-01" &&
                    (e2.InductionCheck?.ClosedFormMatches ?? false) &&
                    (e2.InductionCheck?.ZeroDelayTheoremHolds ?? false),
            },
            new VerificationSpec
            {
                Id = "ZERO-WAIT",
                Category = "Different input",
                IsCoreValidation = true,
                Name = "Contiguous Zero-Wait Afternoon",
                Desc = "ECG and OPD Consult arriving at 01:00 PM",
                ExpectedOutput = "Correct computation (Back-to-back contiguous itinerary, W_2 = 0 mins, Zero-delay theorem verified)",
                PlainScenario = "Afternoon 2-stop visit arriving right at 1:00 PM (ECG then Consultation)",
                PlainExpected = "Should match two back-to-back slots where you walk straight from ECG into Consultation with 0 mins of waiting.",
                PlainWhyMatters = "Verifies that when appointments connect end-to-start with zero gaps, waiting time drops to 0.",
                Depts = ["ECG", "CON"],
                Arrival = 780,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e2.Status == "SUCCESS" &&
                    e2.TotalWaitMins == 0 &&
                    string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-ECG-02>PGH-CON-02" &&
                    (e2.InductionCheck?.IsContiguous ?? false) &&
                    (e2.InductionCheck?.ZeroDelayTheoremHolds ?? false) &&
                    (e2.InductionCheck?.ClosedFormMatches ?? false),
            },
            new VerificationSpec
            {
                Id = "TC-6",
                Category = "Minimum input",
                IsCoreValidation = true,
                Name = "Single Procedure Base Case (r = 1)",
                Desc = "OPD Consult only, arriving at 08:00 AM",
                ExpectedOutput = "Correct computation (Base case r = 1, 3 valid schedules, W_1 = 45 mins at PGH-CON-01)",
                PlainScenario = "Minimum 1-clinic booking (OPD Consultation only, arriving at 8:00 AM)",
                PlainExpected = "Should pick the earliest consultation (8:45 AM) and correctly measure the 45-min wait from arrival.",
                PlainWhyMatters = "Confirms single-appointment bookings work properly as the simplest starting case.",
                Depts = ["CON"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e1.FcpTotal == 3 &&
                    e1.PermutationTotal == 3 &&
                    e1.CombinationTotal == 3 &&
                    e1.ValidCount == 3 &&
                    e2.Status == "SUCCESS" &&
                    e2.TotalWaitMins == 45 &&
                    string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-CON-01",
            },
            new VerificationSpec
            {
                Id = "MAX-VALID",
                Category = "Maximum / larger input",
                IsCoreValidation = true,
                Name = "All 5 Departments Optimal Chain (r = 5)",
                Desc = "LAB, RAD, CON, PUL, ECG arriving at 08:00 AM",
                ExpectedOutput = "Correct computation (Evaluates P(10,5) = 30,240 arrangements, finds valid 5-step itinerary & W_5)",
                PlainScenario = "Maximum full-day checkup across all 5 clinic departments in one visit",
                PlainExpected = "Should search through 30,240 slot orderings quickly and return a valid 5-stop schedule with no overlapping times.",
                PlainWhyMatters = "Proves the scheduler stays accurate and fast even at the highest number of clinics.",
                Depts = ["LAB", "RAD", "CON", "PUL", "ECG"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e1.FcpTotal == 24 &&
                    e1.PermutationTotal == 30240 &&
                    e1.CombinationTotal == 252 &&
                    e1.ValidCount > 0 &&
                    e2.Status == "SUCCESS" &&
                    e2.OptimalSchedule.Count == 5 &&
                    (e2.InductionCheck?.ClosedFormMatches ?? false),
            },
            new VerificationSpec
            {
                Id = "TC-3",
                Category = "Invalid input",
                IsCoreValidation = true,
                Name = "Duplicate Department Guard",
                Desc = "LAB selected twice, arriving at 08:00 AM",
                ExpectedOutput = "Appropriate error message (Duplicate department guard blocks execution)",
                PlainScenario = "Patient accidentally picks the same clinic (Blood Lab) twice in one trip",
                PlainExpected = "Should stop before scheduling and show a clear message asking to select each clinic only once.",
                PlainWhyMatters = "Prevents booking duplicate procedures by mistake.",
                Depts = ["LAB", "LAB"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "ERROR" &&
                    (e1.ErrorMessage?.Contains("Duplicate department", StringComparison.Ordinal) ?? false) &&
                    e2.Status == "ERROR",
            },
            new VerificationSpec
            {
                Id = "TC-2",
                Category = "Different input",
                IsCoreValidation = false,
                Name = "Mid-Morning Filter",
                Desc = "Radiology X-Ray and OPD Consult arriving at 08:50 AM",
                ExpectedOutput = "Correct computation (FCP = 2, P(3,2) = 6, 1 valid schedule PGH-RAD-02 > PGH-CON-03)",
                PlainScenario = "Mid-morning arrival at 8:50 AM needing X-Ray and Consultation",
                PlainExpected = "Should ignore earlier slots that already passed and match the 1 remaining pair starting at 9:00 AM.",
                PlainWhyMatters = "Makes sure slots earlier than your arrival time are automatically filtered out.",
                Depts = ["RAD", "CON"],
                Arrival = 530,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e1.FcpTotal == 2 &&
                    e1.PermutationTotal == 6 &&
                    e1.CombinationTotal == 3 &&
                    e1.ValidCount == 1 &&
                    e2.Status == "SUCCESS" &&
                    string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-RAD-02>PGH-CON-03",
            },
            new VerificationSpec
            {
                Id = "LARGE",
                Category = "Maximum / larger input",
                IsCoreValidation = false,
                Name = "Full 5-Procedure Order Stress Test",
                Desc = "LAB, ECG, RAD, PUL, CON arriving at 08:00 AM",
                ExpectedOutput = "Correct computation (P(10,5) = 30,240 enumerated; 0 non-overlapping schedules for fixed order)",
                PlainScenario = "All 5 departments tested in an exact fixed order whose times collide",
                PlainExpected = "Should detect that none of those 5-stop combinations fit in that strict order without overlapping.",
                PlainWhyMatters = "Shows why reordering clinic stops matters when a fixed sequence has no conflict-free path.",
                Depts = ["LAB", "ECG", "RAD", "PUL", "CON"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "SUCCESS" &&
                    e1.FcpTotal == 24 &&
                    e1.PermutationTotal == 30240 &&
                    e1.CombinationTotal == 252 &&
                    e1.ValidCount == 0 &&
                    e2.Status == "ERROR",
            },
            new VerificationSpec
            {
                Id = "TC-4",
                Category = "Invalid input",
                IsCoreValidation = false,
                Name = "Unknown Department Guard",
                Desc = "LAB and an unknown code XYZ, arriving at 08:00 AM",
                ExpectedOutput = "Appropriate error message (Unknown department code rejected)",
                PlainScenario = "Unknown or misspelled clinic code (\"XYZ\") included in a request",
                PlainExpected = "Should reject the invalid code safely and list which clinics are valid.",
                PlainWhyMatters = "Protects the scheduler from bad or typoed department inputs.",
                Depts = ["LAB", "XYZ"],
                Arrival = 480,
                Verify = (e1, e2) =>
                    e1.Status == "ERROR" &&
                    (e1.ErrorMessage?.Contains("Unknown department", StringComparison.Ordinal) ?? false) &&
                    e2.Status == "ERROR",
            },
            new VerificationSpec
            {
                Id = "TC-5a",
                Category = "Invalid input",
                IsCoreValidation = false,
                Name = "Empty Procedure Guard (r = 0)",
                Desc = "No procedures selected, arriving at 08:00 AM",
                ExpectedOutput = "Appropriate error message (Empty selection r = 0 rejected)",
                PlainScenario = "Trying to run the planner with zero clinics selected",
                PlainExpected = "Should ask the user to choose at least one clinic before computing.",
                PlainWhyMatters = "Stops empty schedule requests cleanly.",
                Depts = [],
                Arrival = 480,
                Verify = (e1, e2) => e1.Status == "ERROR" && e2.Status == "ERROR",
            },
            new VerificationSpec
            {
                Id = "TC-5b",
                Category = "Invalid input",
                IsCoreValidation = false,
                Name = "Late Arrival Exceedance (r > n, n = 0)",
                Desc = "LAB, RAD, CON arriving at 03:00 PM (no open slots left)",
                ExpectedOutput = "Appropriate error message (r cannot exceed n guard triggers)",
                PlainScenario = "Arriving at 3:00 PM when all clinics are already done for the day",
                PlainExpected = "Should report that 0 slots remain after 3:00 PM and suggest an earlier arrival or another day.",
                PlainWhyMatters = "Catches when fewer open appointments exist than clinics needed.",
                Depts = ["LAB", "RAD", "CON"],
                Arrival = 900,
                Verify = (e1, e2) =>
                    e1.Status == "ERROR" &&
                    (e1.ErrorMessage?.Contains("r cannot exceed n", StringComparison.Ordinal) ?? false) &&
                    e2.Status == "ERROR",
            },
            new VerificationSpec
            {
                Id = "TC-5c",
                Category = "Invalid input",
                IsCoreValidation = false,
                Name = "Too Few Slots (r > n, n = 1)",
                Desc = "LAB, RAD, CON arriving at 02:30 PM (only PGH-CON-03 remains)",
                ExpectedOutput = "Appropriate error message (r cannot exceed n where r=3, n=1)",
                PlainScenario = "Needing 3 clinics at 2:30 PM when only 1 appointment slot is still open",
                PlainExpected = "Should explain that 3 stops cannot fit into 1 remaining slot and suggest fewer stops or earlier arrival.",
                PlainWhyMatters = "Stops impossible requests early instead of searching empty schedules.",
                Depts = ["LAB", "RAD", "CON"],
                Arrival = 870,
                Verify = (e1, e2) =>
                    e1.Status == "ERROR" &&
                    e1.EligibleSlotCount == 1 &&
                    (e1.ErrorMessage?.Contains("r cannot exceed n, where r is 3 and n is 1", StringComparison.Ordinal) ?? false) &&
                    e2.Status == "ERROR",
            },
        ];

        return specs.Select(spec =>
        {
            var e1 = _engine1.Run(baseline, spec.Depts, spec.Arrival);
            var e2 = _engine2.Run(e1, spec.Arrival);
            var arrivalStr = ClinicMockData.FormatMinutesTo12Hour(spec.Arrival);
            var deptsStr = spec.Depts.Length > 0 ? $"[{string.Join(", ", spec.Depts.deptsSafe())}]" : "[] (empty)";
            var inputSummary = $"Depts: {deptsStr} · Arrival: {arrivalStr}";
            var readableDepts = spec.Depts.Length > 0
                ? string.Join(" -> ", spec.Depts.Select(d => deptNames.GetValueOrDefault(d, d)))
                : "None selected";
            var plainInput = $"Clinics: {readableDepts} · Arriving {arrivalStr}";

            string actualOutput;
            string plainActual;
            if (e1.Status == "ERROR")
            {
                actualOutput = $"ERROR: {e1.ErrorMessage ?? "Invalid input."}";
                plainActual = $"Stopped safely: {e1.ErrorMessage ?? "Invalid request blocked."}";
            }
            else if (e2.Status == "SUCCESS")
            {
                var chain = string.Join(" → ", e2.OptimalSchedule.Select(s => s.Slot.SlotId));
                var indStatus = (e2.InductionCheck?.ClosedFormMatches ?? false) ? "Induction verified" : "Induction mismatch";
                actualOutput = $"SUCCESS · FCP = {e1.FcpTotal}, P({e1.EligibleSlotCount},{e1.RequiredCount}) = {e1.PermutationTotal.ToString("N0", CultureInfo.InvariantCulture)}, {e1.ValidCount} valid · Optimal: {chain} (W_{e1.RequiredCount} = {e2.TotalWaitMins}m, {indStatus})";

                var humanChain = string.Join(" -> ", e2.OptimalSchedule.Select(s =>
                    $"{deptNames.GetValueOrDefault(s.Slot.DeptCode, s.Slot.DeptCode)} ({ClinicSlotFormatting.TrimLeadingZero(s.Slot.TimeLabel)})"));
                plainActual = $"Found {e1.ValidCount} conflict-free {(e1.ValidCount == 1 ? "plan" : "plans")}. Best option: {humanChain} with {e2.TotalWaitMins} min{(e2.TotalWaitMins == 1 ? "" : "s")} total waiting.";
            }
            else
            {
                actualOutput = $"Engine 1: {e1.FcpTotal} raw, P({e1.EligibleSlotCount},{e1.RequiredCount}) = {e1.PermutationTotal.ToString("N0", CultureInfo.InvariantCulture)}, 0 valid sequences · Engine 2: {e2.ErrorMessage}";
                plainActual = $"Checked {e1.PermutationTotal.ToString("N0", CultureInfo.InvariantCulture)} combinations across {e1.EligibleSlotCount} open slots — 0 conflict-free chains in that fixed order.";
            }

            return new TestCaseSummaryDto
            {
                Id = spec.Id,
                Category = spec.Category,
                IsCoreValidation = spec.IsCoreValidation,
                Name = spec.Name,
                Description = spec.Desc,
                InputSummary = inputSummary,
                ExpectedOutput = spec.ExpectedOutput,
                ActualOutput = actualOutput,
                PlainScenario = spec.PlainScenario,
                PlainInput = plainInput,
                PlainExpected = spec.PlainExpected,
                PlainActual = plainActual,
                PlainWhyMatters = spec.PlainWhyMatters,
                Status = e1.Status,
                ErrorMessage = e1.ErrorMessage,
                FcpCalculation = e1.FcpCalculation,
                PermutationCalculation = e1.PermutationCalculation,
                CombinationCalculation = e1.CombinationCalculation,
                Engine2Status = e2.Status,
                TotalWaitMins = e2.TotalWaitMins,
                Passed = spec.Verify(e1, e2),
            };
        }).ToList();
    }

    private static Dictionary<string, int> BuildDurations(IReadOnlyList<ClinicSlot> slots)
    {
        var durations = ClinicMockData.GetDurations();
        foreach (var slot in slots)
        {
            durations[slot.DeptCode] = slot.DurationMins;
        }
        return durations;
    }

    private static Engine1Dto MapEngine1(Engine1Result e1) => new()
    {
        Status = e1.Status,
        ErrorMessage = e1.ErrorMessage,
        FcpCalculation = e1.FcpCalculation,
        FcpTotal = e1.FcpTotal,
        PermutationCalculation = e1.PermutationCalculation,
        PermutationTotal = e1.PermutationTotal,
        CombinationCalculation = e1.CombinationCalculation,
        CombinationTotal = e1.CombinationTotal,
        EligibleSlotCount = e1.EligibleSlotCount,
        RequiredCount = e1.RequiredCount,
        ValidCount = e1.ValidCount,
    };

    private static EvaluatedScheduleDto MapRankedSchedule(
        RankedSchedule ranked,
        IReadOnlyDictionary<string, ExtendedSlotRecord> recordBySlotId)
    {
        var stepDtos = ranked.Steps.Select(st =>
        {
            recordBySlotId.TryGetValue(st.Slot.SlotId, out var slotRec);
            var deptShort = ClinicCatalogService.Departments.TryGetValue(st.Slot.DeptCode, out var dInfo)
                ? dInfo.ShortName
                : st.Slot.DeptCode;
            var docName = slotRec?.DoctorName
                          ?? ClinicCatalogService.DefaultDeptDoctors.GetValueOrDefault(st.Slot.DeptCode, "Patrick Dimandal");

            return new ScheduleStepDto
            {
                StepNumber = st.StepNumber,
                SlotId = st.Slot.SlotId,
                DeptCode = st.Slot.DeptCode,
                DeptName = st.DeptName,
                DeptShortName = deptShort,
                DoctorName = docName,
                StartMins = st.Slot.StartMins,
                DurationMins = st.Slot.DurationMins,
                TimeLabel = ClinicSlotFormatting.TrimLeadingZero(st.Slot.TimeLabel),
                TimeRange = st.TimeRange,
                StepWaitMins = st.StepWaitMins,
                CumulativeWaitMins = st.CumulativeWaitMins,
            };
        }).ToList();

        return new EvaluatedScheduleDto
        {
            Rank = ranked.Rank,
            IsOptimal = ranked.IsOptimal,
            TotalWaitMins = ranked.TotalWaitMins,
            FinishMins = ranked.FinishMins,
            FinishLabel = ClinicMockData.FormatMinutesTo12Hour(ranked.FinishMins),
            Steps = stepDtos,
            RecursiveTrace = ranked.RecursiveTrace,
            InductionCheck = ranked.InductionCheck,
            InductionProofSummary = ranked.InductionProofSummary,
        };
    }

    private static bool IsBetterOrdering(ScheduleComputeResponseDto candidate, ScheduleComputeResponseDto current)
    {
        var c = candidate.Engine2.EvaluatedSchedules[0];
        var b = current.Engine2.EvaluatedSchedules[0];

        if (c.TotalWaitMins != b.TotalWaitMins) return c.TotalWaitMins < b.TotalWaitMins;
        if (c.FinishMins != b.FinishMins) return c.FinishMins < b.FinishMins;

        return QueueRecurrenceEngine.CompareSlotIdSequences(
            c.Steps.Select(s => s.SlotId).ToList(),
            b.Steps.Select(s => s.SlotId).ToList()) < 0;
    }

    private static string BuildNoValidScheduleMessage(Engine1Result e1, int arrivalMins)
    {
        var time = ClinicMockData.FormatMinutesTo12Hour(arrivalMins);

        if (e1.DepartmentsWithoutSlots.Count > 0)
        {
            return
                $"No valid schedule: {string.Join(", ", e1.DepartmentsWithoutSlots)} " +
                $"{(e1.DepartmentsWithoutSlots.Count == 1 ? "has" : "have")} no open slot at or after {time}. " +
                "Try an earlier arrival time, another day, or remove that procedure.";
        }

        return
            $"No valid schedule: none of the {e1.PermutationTotal.ToString("N0", CultureInfo.InvariantCulture)} ordered arrangements of the {e1.EligibleSlotCount} open slots " +
            $"fits the required department order without overlapping after {time}. " +
            "Try reordering the Visit Order above or picking another day.";
    }

    private static StructuralInductionProofDto BuildStructuralInductionProof(
        IReadOnlyList<ScheduleStepDto> steps,
        int arrivalMins)
    {
        var first = steps.Count > 0 ? steps[0] : null;
        var slotChain = string.Join(" → ", steps.Select(s => s.SlotId));
        var totalWait = steps.Count > 0 ? steps[^1].CumulativeWaitMins : 0;

        return new StructuralInductionProofDto
        {
            Property = "For any recursively defined itinerary list L (Basis: [s_1]; Constructor: append(L, s_k)), L is non-overlapping and W(L) >= 0.",
            BasisStep = first is not null
                ? $"Basis L_1 = [{first.SlotId}]: Start_1 ({first.StartMins}) >= T_arrival ({arrivalMins}), so W(L_1) = {first.StepWaitMins} mins >= 0."
                : "Basis L_1 = [s_1]: Start_1 >= T_arrival implies W(L_1) >= 0.",
            InductiveHypothesis = "Inductive Hypothesis: Assume sub-schedule L_(k-1) constructed by k-1 appends is conflict-free with end time End(L_(k-1)) and cumulative wait W(L_(k-1)) >= 0.",
            StructuralStep = steps.Count > 1
                ? "Constructor step append(L_(k-1), s_k): Each added slot satisfies Start_k >= End(L_(k-1)), preserving conflict-freedom and yielding W(append(L_(k-1), s_k)) = W(L_(k-1)) + max(0, Start_k - End(L_(k-1)))."
                : "Single-step schedule (r = 1): no constructor append needed beyond Basis L_1.",
            Conclusion = $"By Structural Induction over finite schedule lists, [{slotChain}] is verified valid and conflict-free with W(L) = {totalWait} mins.",
        };
    }

    private static List<List<string>> GenerateDepartmentPermutations(IReadOnlyList<string> depts)
    {
        var results = new List<List<string>>();
        var used = new bool[depts.Count];
        var current = new List<string>(depts.Count);

        void Build()
        {
            if (current.Count == depts.Count)
            {
                results.Add(new List<string>(current));
                return;
            }
            for (var i = 0; i < depts.Count; i++)
            {
                if (used[i]) continue;
                used[i] = true;
                current.Add(depts[i]);
                Build();
                used[i] = false;
                current.RemoveAt(current.Count - 1);
            }
        }

        Build();
        return results;
    }

    private static List<List<string>> GenerateDepartmentCombinations(IReadOnlyList<string> depts, int size)
    {
        var results = new List<List<string>>();
        var current = new List<string>(size);

        void Build(int startIdx)
        {
            if (current.Count == size)
            {
                results.Add(new List<string>(current));
                return;
            }
            for (var i = startIdx; i < depts.Count; i++)
            {
                current.Add(depts[i]);
                Build(i + 1);
                current.RemoveAt(current.Count - 1);
            }
        }

        Build(0);
        return results;
    }

    private static (List<ExtendedSlotRecord> FilteredDayRecords, List<ExtendedSlotRecord> BookableDayRecords) FilterDayRecords(
        IReadOnlyList<ExtendedSlotRecord> allRecords,
        int dayIndex,
        string? selectedDoctor)
    {
        var dayRecords = (allRecords ?? Array.Empty<ExtendedSlotRecord>())
            .Where(s => s.DayIndex == dayIndex)
            .ToList();
        var filteredDayRecords = dayRecords;

        if (!string.IsNullOrWhiteSpace(selectedDoctor) && selectedDoctor != "ALL")
        {
            var doctorDept = dayRecords.FirstOrDefault(s => s.DoctorName == selectedDoctor)?.Slot.DeptCode;
            if (doctorDept is not null)
            {
                filteredDayRecords = dayRecords
                    .Where(s => s.Slot.DeptCode != doctorDept || s.DoctorName == selectedDoctor)
                    .ToList();
            }
        }

        var bookableDayRecords = filteredDayRecords
            .Where(s => s.IsOpen && !s.IsDisabled && s.IsBookable)
            .ToList();

        return (filteredDayRecords, bookableDayRecords);
    }
}

internal static class StringArrayExtensions
{
    public static IEnumerable<string> deptsSafe(this string[] items) => items;
}
