using vacanTEE_DS2.Data;
using vacanTEE_DS2.Engines;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Services;

/// <summary>Outcome of validating and scoring an itinerary that a user is about to book.</summary>
public record ItineraryEvaluation(bool IsValid, string? Error, List<ScheduleStep> Steps, int TotalWaitMins);

/// <summary>
/// Integrates the C# CombinatoricsEngine and QueueRecurrenceEngine with the MVC controllers and Razor views.
/// Every number shown to the user (FCP, P(n, r), C(n, r), W_k, induction checks) comes from the engines;
/// nothing is computed in JavaScript and nothing is hardcoded.
/// </summary>
public class ScheduleCoordinatorService
{
    private readonly CombinatoricsEngine _engine1 = new();
    private readonly QueueRecurrenceEngine _engine2 = new();

    public ScheduleComputeResponseDto ComputeSchedule(
        List<ExtendedSlotRecord> daySlotRecords,
        List<string> requiredDepts,
        int arrivalMins)
    {
        daySlotRecords ??= new List<ExtendedSlotRecord>();
        requiredDepts ??= new List<string>();

        var rawSlots = daySlotRecords.Select(r => r.Slot).ToList();
        var recordBySlotId = daySlotRecords
            .GroupBy(r => r.Slot.SlotId)
            .ToDictionary(g => g.Key, g => g.First());
        var durations = BuildDurations(rawSlots);

        var e1 = _engine1.Run(rawSlots, requiredDepts, arrivalMins);
        var e2 = _engine2.Run(e1, arrivalMins, durations);

        var evaluated = e2.Status == "SUCCESS"
            ? e2.RankedSchedules.Select(rs => MapRankedSchedule(rs, recordBySlotId)).ToList()
            : new List<EvaluatedScheduleDto>();

        StructuralInductionProofDto? structuralProof = evaluated.Count > 0
            ? BuildStructuralInductionProof(evaluated[0].Steps, arrivalMins)
            : null;

        // Engine 1 succeeded but no arrangement is conflict-free: give a specific, user-facing reason.
        string e2Message = e1.Status == "SUCCESS" && e1.ValidCount == 0
            ? BuildNoValidScheduleMessage(e1, arrivalMins)
            : e2.ErrorMessage;

        return new ScheduleComputeResponseDto
        {
            ArrivalMins = arrivalMins,
            RequiredDepts = requiredDepts,
            Engine1 = MapEngine1(e1),
            Engine2 = new Engine2Dto
            {
                Status = e2.Status,
                ErrorMessage = e2Message,
                TotalWaitMins = e2.TotalWaitMins,
                RecursiveTrace = e2.RecursiveTrace,
                InductionProofSummary = e2.InductionProofSummary,
                StructuralInduction = structuralProof,
                EvaluatedSchedules = evaluated
            }
        };
    }

    public OptimizeOrderResponseDto OptimizeOrder(
        List<ExtendedSlotRecord> daySlotRecords,
        List<string> depts,
        int arrivalMins)
    {
        depts ??= new List<string>();
        var best = ComputeSchedule(daySlotRecords, depts, arrivalMins);

        // Invalid input (r = 0, r > n, unknown/duplicate codes, bad time): every ordering fails the same way.
        if (best.Engine1.Status != "SUCCESS")
        {
            return new OptimizeOrderResponseDto
            {
                BestDepts = new List<string>(depts),
                Engine1 = best.Engine1,
                Engine2 = best.Engine2,
                TestedOrdersCount = 0
            };
        }

        var orders = GenerateDepartmentPermutations(depts);
        var bestDepts = new List<string>(depts);

        foreach (var order in orders)
        {
            var candidate = ComputeSchedule(daySlotRecords, order, arrivalMins);
            if (candidate.Engine1.Status != "SUCCESS" || candidate.Engine1.ValidCount == 0) continue;
            if (candidate.Engine2.Status != "SUCCESS" || candidate.Engine2.EvaluatedSchedules.Count == 0) continue;

            if (best.Engine2.Status != "SUCCESS" || IsBetterOrdering(candidate, best))
            {
                bestDepts = order;
                best = candidate;
            }
        }

        return new OptimizeOrderResponseDto
        {
            BestDepts = bestDepts,
            Engine1 = best.Engine1,
            Engine2 = best.Engine2,
            TestedOrdersCount = orders.Count
        };
    }

    /// <summary>
    /// Validates a booked itinerary (slots in visiting order) with the same rules as Engine 1 and scores it with
    /// the Engine 2 recurrence, so stored wait times never come from the browser.
    /// </summary>
    public ItineraryEvaluation EvaluateItinerary(IReadOnlyList<ExtendedSlotRecord> orderedRecords, int arrivalMins)
    {
        var none = new List<ScheduleStep>();

        if (orderedRecords is null || orderedRecords.Count == 0)
            return new ItineraryEvaluation(false, "Select at least one procedure before scheduling an itinerary.", none, 0);

        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
            return new ItineraryEvaluation(false, "Enter a valid arrival time between 12:00 AM and 11:59 PM.", none, 0);

        if (orderedRecords.Select(r => r.Slot.SlotId).Distinct().Count() != orderedRecords.Count)
            return new ItineraryEvaluation(false, "The same slot cannot appear twice in one itinerary.", none, 0);

        if (orderedRecords.Select(r => r.DayIndex).Distinct().Count() != 1)
            return new ItineraryEvaluation(false, "All slots in an itinerary must be on the same day.", none, 0);

        var slots = orderedRecords.Select(r => r.Slot).ToList();
        var (depts, codeError) = CombinatoricsEngine.NormalizeDepartments(slots.Select(s => s.DeptCode));
        if (codeError is not null)
            return new ItineraryEvaluation(false, codeError, none, 0);

        if (!_engine1.IsValid(slots, depts, arrivalMins))
            return new ItineraryEvaluation(false,
                "That itinerary overlaps in time or starts before your arrival, so it cannot be scheduled.", none, 0);

        var steps = new List<ScheduleStep>();
        var trace = new List<string>();
        int total = _engine2.ComputeRecursiveWait(slots, slots.Count - 1, arrivalMins, BuildDurations(slots), steps, trace);
        return new ItineraryEvaluation(true, null, steps, total);
    }

    public List<TestCaseSummaryDto> RunVerificationSuite()
    {
        var baseline = ClinicMockData.GetOpenSlots();
        var specs = new (string Id, string Name, string Desc, List<string> Depts, int Arrival, string Expected, Func<Engine1Result, Engine2Result, bool> Verify)[]
        {
            (
                "TC-1",
                "Standard Morning Trio",
                "Blood Lab, X-Ray, and OPD Consult arriving at 08:00 AM",
                ["LAB", "RAD", "CON"],
                480,
                "12 raw combinations, P(7, 3) = 210, C(7, 3) = 35, 5 valid schedules; Engine 2 selects PGH-LAB-01 -> PGH-RAD-01 -> PGH-CON-01 (10 mins wait)",
                (e1, e2) => e1.Status == "SUCCESS" && e1.FcpTotal == 12 && e1.PermutationTotal == 210 && e1.CombinationTotal == 35
                    && e1.ValidCount == 5 && e2.Status == "SUCCESS" && e2.TotalWaitMins == 10
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-LAB-01>PGH-RAD-01>PGH-CON-01"
                    && e2.InductionCheck is { ClosedFormMatches: true, ZeroDelayTheoremHolds: true }
            ),
            (
                "TC-2",
                "Mid-Morning Filter",
                "Radiology X-Ray and OPD Consult arriving at 08:50 AM",
                ["RAD", "CON"],
                530,
                "Early slots excluded; 2 raw combinations, P(3, 2) = 6, C(3, 2) = 3, 1 valid schedule (PGH-RAD-02 -> PGH-CON-03)",
                (e1, e2) => e1.Status == "SUCCESS" && e1.FcpTotal == 2 && e1.PermutationTotal == 6 && e1.CombinationTotal == 3
                    && e1.ValidCount == 1 && e2.Status == "SUCCESS"
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-RAD-02>PGH-CON-03"
            ),
            (
                "TC-3",
                "Duplicate Department Guard",
                "LAB selected twice, arriving at 08:00 AM",
                ["LAB", "LAB"],
                480,
                "ERROR: Duplicate department code(s): LAB",
                (e1, e2) => e1.Status == "ERROR" && (e1.ErrorMessage?.Contains("Duplicate department") ?? false) && e2.Status == "ERROR"
            ),
            (
                "TC-4",
                "Unknown Department Guard",
                "LAB and an unknown code XYZ, arriving at 08:00 AM",
                ["LAB", "XYZ"],
                480,
                "ERROR: Unknown department code(s): XYZ",
                (e1, e2) => e1.Status == "ERROR" && (e1.ErrorMessage?.Contains("Unknown department") ?? false) && e2.Status == "ERROR"
            ),
            (
                "TC-5a",
                "Empty Procedure Guard (r = 0)",
                "No procedures selected, arriving at 08:00 AM",
                [],
                480,
                "ERROR: At least one procedure is required (r=0)",
                (e1, e2) => e1.Status == "ERROR" && e2.Status == "ERROR"
            ),
            (
                "TC-5b",
                "Late Arrival Exceedance (r > n, n = 0)",
                "LAB, RAD, CON arriving at 03:00 PM (no open slots left)",
                ["LAB", "RAD", "CON"],
                900,
                "ERROR: r cannot exceed n, where r is 3 and n is 0",
                (e1, e2) => e1.Status == "ERROR" && (e1.ErrorMessage?.Contains("r cannot exceed n") ?? false) && e2.Status == "ERROR"
            ),
            (
                "TC-5c",
                "Too Few Slots (r > n, n = 1)",
                "LAB, RAD, CON arriving at 02:30 PM (only PGH-CON-03 remains)",
                ["LAB", "RAD", "CON"],
                870,
                "ERROR: r cannot exceed n, where r is 3 and n is 1",
                (e1, e2) => e1.Status == "ERROR" && e1.EligibleSlotCount == 1
                    && (e1.ErrorMessage?.Contains("r cannot exceed n, where r is 3 and n is 1") ?? false) && e2.Status == "ERROR"
            ),
            (
                "TC-6",
                "Single Procedure Base Case (r = 1)",
                "OPD Consult only, arriving at 08:00 AM",
                ["CON"],
                480,
                "3 raw combinations, P(3, 1) = 3, C(3, 1) = 3, 3 valid schedules; Engine 2 selects PGH-CON-01 (45 mins wait)",
                (e1, e2) => e1.Status == "SUCCESS" && e1.FcpTotal == 3 && e1.PermutationTotal == 3 && e1.CombinationTotal == 3
                    && e1.ValidCount == 3 && e2.Status == "SUCCESS" && e2.TotalWaitMins == 45
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-CON-01"
            ),
            (
                "LARGE",
                "Full 5-Procedure Stress Test",
                "LAB, ECG, RAD, PUL, CON arriving at 08:00 AM",
                ["LAB", "ECG", "RAD", "PUL", "CON"],
                480,
                "24 raw combinations, P(10, 5) = 30,240 generated, C(10, 5) = 252, 0 valid sequences",
                (e1, e2) => e1.Status == "SUCCESS" && e1.FcpTotal == 24 && e1.PermutationTotal == 30240 && e1.CombinationTotal == 252
                    && e1.ValidCount == 0 && e2.Status == "ERROR"
            ),
            (
                "ZERO-WAIT",
                "Contiguous Zero-Wait Afternoon",
                "ECG and OPD Consult arriving at 01:00 PM",
                ["ECG", "CON"],
                780,
                "Total wait 0 mins (PGH-CON-02 starts at 01:15 PM right when PGH-ECG-02 ends)",
                (e1, e2) => e1.Status == "SUCCESS" && e2.Status == "SUCCESS" && e2.TotalWaitMins == 0
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-ECG-02>PGH-CON-02"
                    && e2.InductionCheck is { IsContiguous: true, ZeroDelayTheoremHolds: true, ClosedFormMatches: true }
            )
        };

        var results = new List<TestCaseSummaryDto>();
        foreach (var spec in specs)
        {
            var e1 = _engine1.Run(baseline, spec.Depts, spec.Arrival);
            var e2 = _engine2.Run(e1, spec.Arrival);

            results.Add(new TestCaseSummaryDto
            {
                Id = spec.Id,
                Name = spec.Name,
                Description = spec.Desc,
                Status = e1.Status,
                ErrorMessage = e1.ErrorMessage,
                FcpCalculation = e1.FcpCalculation,
                PermutationCalculation = e1.PermutationCalculation,
                CombinationCalculation = e1.CombinationCalculation,
                Engine2Status = e2.Status,
                TotalWaitMins = e2.TotalWaitMins,
                Passed = spec.Verify(e1, e2)
            });
        }
        return results;
    }

    /// <summary>
    /// Department durations S_k: the catalog defaults, overridden by the durations carried on the slots themselves,
    /// so Engine 1 (slot.DurationMins) and Engine 2 (duration map) always agree.
    /// </summary>
    private static Dictionary<string, int> BuildDurations(IEnumerable<ClinicSlot> slots)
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
        ValidCount = e1.ValidCount
    };

    private static EvaluatedScheduleDto MapRankedSchedule(RankedSchedule ranked, IReadOnlyDictionary<string, ExtendedSlotRecord> recordBySlotId)
    {
        var stepDtos = new List<ScheduleStepDto>();
        foreach (var st in ranked.Steps)
        {
            recordBySlotId.TryGetValue(st.Slot.SlotId, out var slotRec);
            var deptShort = ClinicCatalogService.Departments.TryGetValue(st.Slot.DeptCode, out var extDept)
                ? extDept.ShortName
                : st.Slot.DeptCode;
            var docName = slotRec?.DoctorName
                ?? ClinicCatalogService.DefaultDeptDoctors.GetValueOrDefault(st.Slot.DeptCode, "Patrick Dimandal");

            stepDtos.Add(new ScheduleStepDto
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
                CumulativeWaitMins = st.CumulativeWaitMins
            });
        }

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
            InductionProofSummary = ranked.InductionProofSummary
        };
    }

    /// <summary>Department-order candidate ranking: lower W_r, then earlier finish, then slot-ID order.</summary>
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
        string time = ClinicMockData.FormatMinutesTo12Hour(arrivalMins);

        if (e1.DepartmentsWithoutSlots.Count > 0)
        {
            return $"No valid schedule: {string.Join(", ", e1.DepartmentsWithoutSlots)} "
                + $"{(e1.DepartmentsWithoutSlots.Count == 1 ? "has" : "have")} no open slot at or after {time}. "
                + "Try an earlier arrival time, another day, or remove that procedure.";
        }

        return $"No valid schedule: none of the {e1.PermutationTotal:N0} ordered arrangements of the {e1.EligibleSlotCount} open slots "
            + $"fits the required department order without overlapping after {time}. "
            + "Try an earlier arrival time, reorder the procedures (Auto-Optimize), or pick another day.";
    }

    private static StructuralInductionProofDto BuildStructuralInductionProof(List<ScheduleStepDto> steps, int arrivalMins)
    {
        var first = steps.FirstOrDefault();
        var slotChain = string.Join(" → ", steps.Select(s => s.SlotId));
        int totalWait = steps.LastOrDefault()?.CumulativeWaitMins ?? 0;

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
            Conclusion = $"By Structural Induction over finite schedule lists, [{slotChain}] is verified valid and conflict-free with W(L) = {totalWait} mins."
        };
    }

    private static List<List<string>> GenerateDepartmentPermutations(List<string> depts)
    {
        var results = new List<List<string>>();
        var used = new bool[depts.Count];
        var current = new List<string>();

        void Build()
        {
            if (current.Count == depts.Count)
            {
                results.Add(new List<string>(current));
                return;
            }
            for (int i = 0; i < depts.Count; i++)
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
}
