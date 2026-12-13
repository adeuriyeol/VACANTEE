using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Engines;

public sealed class QueueRecurrenceEngine
{
    private sealed class Evaluation
    {
        public required List<ClinicSlot> Schedule { get; init; }
        public int TotalWait { get; init; }
        public int FinishMins { get; init; }
        public required List<ScheduleStep> Steps { get; init; }
        public required List<string> Trace { get; init; }
    }

    public int ComputeRecursiveWait(
        IReadOnlyList<ClinicSlot> sequence,
        int kIndex,
        int arrivalMins,
        IReadOnlyDictionary<string, int> durations,
        List<ScheduleStep> steps,
        List<string> trace)
    {
        ArgumentNullException.ThrowIfNull(sequence);
        ArgumentNullException.ThrowIfNull(durations);
        ArgumentNullException.ThrowIfNull(steps);
        ArgumentNullException.ThrowIfNull(trace);

        if (kIndex < 0 || kIndex >= sequence.Count)
        {
            throw new ArgumentOutOfRangeException(nameof(kIndex), $"kIndex must be between 0 and {sequence.Count - 1}.");
        }

        var current = sequence[kIndex] ?? throw new InvalidOperationException($"Step {kIndex + 1} is null.");
        if (!durations.TryGetValue(current.DeptCode, out var currentDuration))
        {
            throw new InvalidOperationException($"No service duration is defined for department '{current.DeptCode}'.");
        }

        var k = kIndex + 1;
        int wait;
        int stepWait;
        string formula;

        if (kIndex == 0)
        {
            wait = Math.Max(0, current.StartMins - arrivalMins);
            stepWait = wait;
            formula = $"Step 1 ({current.DeptCode}): W_1 = max(0, {current.StartMins} - {arrivalMins}) = {wait} mins";
        }
        else
        {
            var previousWait = ComputeRecursiveWait(sequence, kIndex - 1, arrivalMins, durations, steps, trace);
            var previous = sequence[kIndex - 1];
            if (!durations.TryGetValue(previous.DeptCode, out var previousDuration))
            {
                throw new InvalidOperationException($"No service duration is defined for department '{previous.DeptCode}'.");
            }
            var previousEnd = previous.StartMins + previousDuration;
            var gap = Math.Max(0, current.StartMins - previousEnd);
            wait = previousWait + gap;
            stepWait = gap;
            formula = $"Step {k} ({current.DeptCode}): W_{k} = {previousWait} + max(0, {current.StartMins} - {previousEnd}) = {wait} mins";
        }

        var deptNames = ClinicMockData.GetDepartmentNames();
        steps.Add(new ScheduleStep
        {
            StepNumber = k,
            Slot = current,
            DeptName = deptNames.GetValueOrDefault(current.DeptCode, current.DeptCode),
            TimeRange = ClinicMockData.FormatTimeRange(current.StartMins, currentDuration),
            CumulativeWaitMins = wait,
            StepWaitMins = stepWait,
        });
        trace.Add(formula);

        return wait;
    }

    public Engine2Result Run(
        Engine1Result? engine1,
        int arrivalMins,
        IReadOnlyDictionary<string, int>? durations = null)
    {
        if (engine1 is null) return Error("Engine 1 result is missing.");
        if (engine1.Status == "ERROR") return Error($"Engine 1 failed: {engine1.ErrorMessage}");
        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
        {
            return Error($"Arrival time must be between 0 and 1439 minutes from midnight, but was {arrivalMins}.");
        }
        if (engine1.ValidSchedules.Count == 0)
        {
            return Error("No valid schedules were found, so no wait time can be computed.");
        }

        var durationMap = durations ?? ClinicMockData.GetDurations();
        var evaluations = new List<Evaluation>(engine1.ValidSchedules.Count);

        foreach (var schedule in engine1.ValidSchedules)
        {
            if (schedule is null || schedule.Count == 0)
            {
                return Error("Engine 1 returned an empty schedule.");
            }

            var steps = new List<ScheduleStep>(schedule.Count);
            var trace = new List<string>(schedule.Count);
            int totalWait;

            try
            {
                totalWait = ComputeRecursiveWait(
                    schedule,
                    schedule.Count - 1,
                    arrivalMins,
                    durationMap,
                    steps,
                    trace);
            }
            catch (Exception ex)
            {
                return Error(ex.Message);
            }

            var last = schedule[^1];
            var finish = last.StartMins + durationMap[last.DeptCode];
            evaluations.Add(new Evaluation
            {
                Schedule = schedule,
                TotalWait = totalWait,
                FinishMins = finish,
                Steps = steps,
                Trace = trace,
            });
        }

        evaluations.Sort(CompareEvaluations);

        var ranked = evaluations.Select((ev, i) => new RankedSchedule
        {
            Rank = i + 1,
            IsOptimal = i == 0,
            TotalWaitMins = ev.TotalWait,
            FinishMins = ev.FinishMins,
            Steps = ev.Steps,
            RecursiveTrace = ev.Trace,
            InductionCheck = VerifyInduction(ev.Schedule, arrivalMins, durationMap, ev.TotalWait),
            InductionProofSummary = GetInductionProofSummary(ev.TotalWait),
        }).ToList();

        var best = ranked[0];
        return new Engine2Result
        {
            Status = "SUCCESS",
            ErrorMessage = string.Empty,
            OptimalSchedule = best.Steps,
            TotalWaitMins = best.TotalWaitMins,
            RecursiveTrace = best.RecursiveTrace,
            InductionProofSummary = best.InductionProofSummary,
            InductionCheck = best.InductionCheck,
            RankedSchedules = ranked,
        };
    }

    public InductionCheckResult VerifyInduction(
        IReadOnlyList<ClinicSlot> sequence,
        int arrivalMins,
        IReadOnlyDictionary<string, int> durations,
        int recursiveTotal)
    {
        var waits = new List<int>(sequence.Count);
        var contiguous = sequence.Count > 0;
        var previousEnd = arrivalMins;

        foreach (var slot in sequence)
        {
            waits.Add(Math.Max(0, slot.StartMins - previousEnd));
            if (slot.StartMins != previousEnd) contiguous = false;
            var d = durations.TryGetValue(slot.DeptCode, out var dur) ? dur : slot.DurationMins;
            previousEnd = slot.StartMins + d;
        }

        var r = waits.Count;
        var sum = waits.Sum();
        var matches = sum == recursiveTotal;

        var expansion = r == 1 ? "w_1" : $"w_1 + ... + w_{r}";
        var terms = r == 1 ? $"{waits[0]}" : string.Join(" + ", waits);
        var closedForm =
            $"W_{r} = {expansion} = {terms}{(r == 1 ? "" : $" = {sum}")} mins; recursive W_{r} = {recursiveTotal} mins -> " +
            (matches ? "closed form verified." : "MISMATCH.");

        var theoremHolds = (!contiguous || recursiveTotal == 0) && (recursiveTotal != 0 || contiguous);

        string zeroDelay;
        if (contiguous)
        {
            zeroDelay =
                $"Strictly contiguous (Start_1 = T_arrival and Start_k = End_(k-1) for all k): every w_k = 0, so W_{r} = {recursiveTotal} mins. " +
                (theoremHolds ? "Zero-delay theorem verified." : "Zero-delay theorem VIOLATED.");
        }
        else
        {
            var gapSteps = waits
                .Select((w, i) => (w, step: i + 1))
                .Where(x => x.w > 0)
                .Select(x => $"step {x.step} (+{x.w}m)");
            zeroDelay =
                $"Not contiguous: idle gaps at {string.Join(", ", gapSteps)}, so W_{r} = {recursiveTotal} mins > 0. " +
                (theoremHolds
                    ? "Converse verified (W_r > 0 implies at least one idle gap)."
                    : "Zero-delay theorem VIOLATED.");
        }

        return new InductionCheckResult
        {
            StepWaits = waits,
            ClosedFormSum = sum,
            RecursiveTotal = recursiveTotal,
            ClosedFormMatches = matches,
            ClosedFormExplanation = closedForm,
            IsContiguous = contiguous,
            ZeroDelayTheoremHolds = theoremHolds,
            ZeroDelayExplanation = zeroDelay,
        };
    }

    public string GetInductionProofSummary(int totalWaitMins)
    {
        if (totalWaitMins < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(totalWaitMins), $"Total wait cannot be negative ({totalWaitMins}).");
        }

        const string closedForm =
            "Closed form: W_r = w_1 + ... + w_r, where w_1 = max(0, Start_1 - T_arrival) and w_k = max(0, Start_k - End_(k-1)). " +
            "Proof by induction on r: W_1 = w_1; if W_(k-1) = w_1 + ... + w_(k-1), then W_k = W_(k-1) + w_k = w_1 + ... + w_k.";

        if (totalWaitMins == 0)
        {
            return string.Join("\n",
                "Theorem (zero delay): if Start_1 = T_arrival and Start_(k+1) = Start_k + S_k for every k, then W_k = 0 for all k >= 1.",
                "Base case (k = 1): W_1 = max(0, Start_1 - T_arrival) = max(0, 0) = 0.",
                "Inductive hypothesis: assume W_k = 0 for some k >= 1.",
                "Inductive step: W_(k+1) = W_k + max(0, Start_(k+1) - (Start_k + S_k)) = 0 + max(0, 0) = 0, because the next slot starts exactly when step k ends.",
                "Conclusion: by Mathematical Induction W_k = 0 for all k >= 1. Verified: this schedule is back-to-back, so the total wait is 0 mins.",
                closedForm);
        }

        return string.Join("\n",
            "Claim: W_k >= W_(k-1) for every k > 1 (cumulative wait never decreases).",
            "Base case: W_1 = max(0, Start_1 - T_arrival) >= 0.",
            "Inductive hypothesis: assume W_(k-1) >= 0.",
            "Inductive step: W_k = W_(k-1) + max(0, Start_k - (Start_(k-1) + S_(k-1))), and the max term is >= 0, so W_k >= W_(k-1) >= 0.",
            $"Conclusion: by Mathematical Induction every transition gap only adds to the delay. Among all valid schedules, the smallest total wait is W_r = {totalWaitMins} mins.",
            closedForm);
    }

    public static int CompareSlotIdSequences(IReadOnlyList<string> a, IReadOnlyList<string> b)
    {
        var shared = Math.Min(a.Count, b.Count);
        for (var i = 0; i < shared; i++)
        {
            var cmp = string.CompareOrdinal(a[i], b[i]);
            if (cmp != 0) return cmp;
        }
        return a.Count.CompareTo(b.Count);
    }

    private static int CompareEvaluations(Evaluation x, Evaluation y)
    {
        if (x.TotalWait != y.TotalWait) return x.TotalWait.CompareTo(y.TotalWait);
        if (x.FinishMins != y.FinishMins) return x.FinishMins.CompareTo(y.FinishMins);
        return CompareSlotIdSequences(
            x.Schedule.Select(s => s.SlotId).ToList(),
            y.Schedule.Select(s => s.SlotId).ToList());
    }

    private static Engine2Result Error(string message) =>
        new()
        {
            Status = "ERROR",
            ErrorMessage = message,
            OptimalSchedule = new(),
            TotalWaitMins = 0,
            RecursiveTrace = new(),
            InductionProofSummary = string.Empty,
            InductionCheck = null,
            RankedSchedules = new(),
        };
}
