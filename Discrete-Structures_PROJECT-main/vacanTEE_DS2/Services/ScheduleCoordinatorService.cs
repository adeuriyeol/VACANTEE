using vacanTEE_DS2.Data;
using vacanTEE_DS2.Engines;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Services;

/// <summary>
/// Integrates existing C# CombinatoricsEngine & QueueRecurrenceEngine directly with MVC controllers and Razor views
/// without modifying the original engine classes or duplicating any algorithms in JavaScript.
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
        var rawSlots = daySlotRecords.Select(r => r.Slot).ToList();
        var recordBySlotId = daySlotRecords.ToDictionary(r => r.Slot.SlotId, r => r);
        var durations = ClinicMockData.GetDurations();
        foreach (var slot in rawSlots)
        {
            durations[slot.DeptCode] = slot.DurationMins;
        }

        var e1Raw = _engine1.Run(rawSlots, requiredDepts, arrivalMins);
        var eligibleSlots = requiredDepts.Count > 0 && arrivalMins >= 0 && arrivalMins < 1440
            ? rawSlots.Where(s => requiredDepts.Contains(s.DeptCode) && s.StartMins >= arrivalMins).ToList()
            : new List<ClinicSlot>();

        var n = eligibleSlots.Count;
        var r = requiredDepts.Count;

        var fcp = r > 0 && e1Raw.Status == "SUCCESS"
            ? _engine1.CountFcp(eligibleSlots, requiredDepts)
            : (Total: 0, Explanation: e1Raw.FcpCalculation);
        var perm = r > 0 && e1Raw.Status == "SUCCESS"
            ? _engine1.CountPermutations(n, r)
            : (Total: 0L, Explanation: e1Raw.PermutationCalculation);
        var comb = r > 0 && e1Raw.Status == "SUCCESS"
            ? CountCombinations(n, r)
            : (Total: 0L, Explanation: string.Empty);

        var e2Raw = _engine2.Run(e1Raw, arrivalMins, durations);

        var evaluated = new List<EvaluatedScheduleDto>();
        if (e1Raw.Status == "SUCCESS" && e1Raw.ValidSchedules.Count > 0)
        {
            var rawEvaluations = new List<(int TotalWait, int FinishMins, List<ScheduleStepDto> Steps, List<string> Trace)>();
            foreach (var seq in e1Raw.ValidSchedules)
            {
                var steps = new List<ScheduleStep>();
                var trace = new List<string>();
                int totalWait = _engine2.ComputeRecursiveWait(seq, seq.Count - 1, arrivalMins, durations, steps, trace);

                var last = seq[^1];
                int finishMins = last.StartMins + durations[last.DeptCode];

                var stepDtos = new List<ScheduleStepDto>();
                int prevWait = 0;
                foreach (var st in steps)
                {
                    int stepWait = st.CumulativeWaitMins - prevWait;
                    prevWait = st.CumulativeWaitMins;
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
                        StepWaitMins = stepWait,
                        CumulativeWaitMins = st.CumulativeWaitMins
                    });
                }

                rawEvaluations.Add((totalWait, finishMins, stepDtos, trace));
            }

            var ordered = rawEvaluations
                .OrderBy(ev => ev.TotalWait)
                .ThenBy(ev => ev.FinishMins)
                .ToList();

            for (int idx = 0; idx < ordered.Count; idx++)
            {
                var ev = ordered[idx];
                evaluated.Add(new EvaluatedScheduleDto
                {
                    Rank = idx + 1,
                    IsOptimal = idx == 0,
                    TotalWaitMins = ev.TotalWait,
                    FinishMins = ev.FinishMins,
                    FinishLabel = ClinicMockData.FormatMinutesTo12Hour(ev.FinishMins),
                    Steps = ev.Steps,
                    RecursiveTrace = ev.Trace
                });
            }
        }

        StructuralInductionProofDto? structuralProof = null;
        if (e2Raw.Status == "SUCCESS" && evaluated.Count > 0)
        {
            structuralProof = BuildStructuralInductionProof(evaluated[0].Steps, arrivalMins);
        }

        return new ScheduleComputeResponseDto
        {
            ArrivalMins = arrivalMins,
            RequiredDepts = requiredDepts,
            Engine1 = new Engine1Dto
            {
                Status = e1Raw.Status,
                ErrorMessage = e1Raw.ErrorMessage,
                FcpCalculation = e1Raw.FcpCalculation,
                FcpTotal = fcp.Total,
                PermutationCalculation = e1Raw.PermutationCalculation,
                PermutationTotal = perm.Total,
                CombinationCalculation = comb.Explanation,
                CombinationTotal = comb.Total,
                EligibleSlotCount = n,
                ValidCount = e1Raw.ValidCount
            },
            Engine2 = new Engine2Dto
            {
                Status = e2Raw.Status,
                ErrorMessage = e2Raw.ErrorMessage,
                TotalWaitMins = e2Raw.TotalWaitMins,
                RecursiveTrace = e2Raw.RecursiveTrace,
                InductionProofSummary = e2Raw.InductionProofSummary,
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
        var orders = GenerateDepartmentPermutations(depts);
        var bestDepts = new List<string>(depts);
        var best = ComputeSchedule(daySlotRecords, depts, arrivalMins);
        int bestFinish = best.Engine2.Status == "SUCCESS" && best.Engine2.EvaluatedSchedules.Count > 0
            ? best.Engine2.EvaluatedSchedules[0].FinishMins
            : int.MaxValue;

        foreach (var order in orders)
        {
            var candidate = ComputeSchedule(daySlotRecords, order, arrivalMins);
            if (candidate.Engine1.Status != "SUCCESS" || candidate.Engine1.ValidCount == 0) continue;
            if (candidate.Engine2.Status != "SUCCESS" || candidate.Engine2.EvaluatedSchedules.Count == 0) continue;

            int finish = candidate.Engine2.EvaluatedSchedules[0].FinishMins;
            if (best.Engine2.Status != "SUCCESS"
                || candidate.Engine2.TotalWaitMins < best.Engine2.TotalWaitMins
                || (candidate.Engine2.TotalWaitMins == best.Engine2.TotalWaitMins && finish < bestFinish))
            {
                bestDepts = order;
                best = candidate;
                bestFinish = finish;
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
                "12 raw combinations, P(7, 3) = 210, 5 valid schedules; Engine 2 selects PGH-LAB-01 -> PGH-RAD-01 -> PGH-CON-01 (10 mins wait)",
                (e1, e2) => e1.Status == "SUCCESS" && e1.ValidCount == 5 && e2.Status == "SUCCESS" && e2.TotalWaitMins == 10
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-LAB-01>PGH-RAD-01>PGH-CON-01"
            ),
            (
                "TC-2",
                "Mid-Morning Filter",
                "Radiology X-Ray and OPD Consult arriving at 08:50 AM",
                ["RAD", "CON"],
                530,
                "Early slots excluded; 2 raw combinations, P(3, 2) = 6, 1 valid schedule (PGH-RAD-02 -> PGH-CON-03)",
                (e1, e2) => e1.Status == "SUCCESS" && e1.ValidCount == 1 && e2.Status == "SUCCESS"
                    && string.Join(">", e2.OptimalSchedule.Select(s => s.Slot.SlotId)) == "PGH-RAD-02>PGH-CON-03"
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
                "Late Arrival Exceedance (r > n)",
                "LAB, RAD, CON arriving at 03:00 PM (no open slots left)",
                ["LAB", "RAD", "CON"],
                900,
                "ERROR: r cannot exceed n, where r is 3 and n is 0",
                (e1, e2) => e1.Status == "ERROR" && (e1.ErrorMessage?.Contains("r cannot exceed n") ?? false) && e2.Status == "ERROR"
            ),
            (
                "LARGE",
                "Full 5-Procedure Stress Test",
                "LAB, ECG, RAD, PUL, CON arriving at 08:00 AM",
                ["LAB", "ECG", "RAD", "PUL", "CON"],
                480,
                "24 raw combinations, P(10, 5) = 30,240 generated, 0 valid sequences",
                (e1, e2) => e1.Status == "SUCCESS" && e1.ValidCount == 0 && e2.Status == "ERROR"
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
            )
        };

        var results = new List<TestCaseSummaryDto>();
        foreach (var spec in specs)
        {
            var e1 = _engine1.Run(baseline, spec.Depts, spec.Arrival);
            var e2 = _engine2.Run(e1, spec.Arrival);
            var eligible = spec.Depts.Count > 0
                ? baseline.Count(s => spec.Depts.Contains(s.DeptCode) && s.StartMins >= spec.Arrival)
                : 0;
            var combText = e1.Status == "SUCCESS"
                ? CountCombinations(eligible, spec.Depts.Count).Explanation
                : string.Empty;

            results.Add(new TestCaseSummaryDto
            {
                Id = spec.Id,
                Name = spec.Name,
                Description = spec.Desc,
                Status = e1.Status,
                ErrorMessage = e1.ErrorMessage,
                FcpCalculation = e1.FcpCalculation,
                PermutationCalculation = e1.PermutationCalculation,
                CombinationCalculation = combText,
                Engine2Status = e2.Status,
                TotalWaitMins = e2.TotalWaitMins,
                Passed = spec.Verify(e1, e2)
            });
        }
        return results;
    }

    private static (long Total, string Explanation) CountCombinations(int n, int r)
    {
        if (r > n) return (0, $"r cannot exceed n, where r is {r} and n is {n}");
        if (r <= 0) return (0, "At least one procedure is required");
        int k = Math.Min(r, n - r);
        long result = 1;
        for (int i = 1; i <= k; i++)
        {
            result = (result * (n - k + i)) / i;
        }
        return (result, $"C({n}, {r}) = {n}! / ({r}! × ({n} - {r})!) = {result:N0} unordered subsets");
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
                : "Single-step schedule: no constructor append needed beyond Basis L_1.",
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
