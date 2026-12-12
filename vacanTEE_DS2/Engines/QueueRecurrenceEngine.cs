using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Engines;

/// <summary>
/// Engine 2: Recursive Wait-Time and Schedule Optimization Engine.
/// Takes every valid schedule found by Engine 1, computes its cumulative wait W_k with a
/// true recursive definition, and ranks the schedules by smallest total wait W_r.
/// </summary>
/// <remarks>
/// Recursive definition (k is 1-based; kIndex = k - 1 is 0-based):
/// <code>
/// W_1 = max(0, Start_1 - T_arrival)                                  (base case)
/// W_k = W_(k-1) + max(0, Start_k - (Start_(k-1) + S_(k-1)))          (recursive step, k &gt; 1)
/// </code>
/// Ranking: lowest W_r first, then earliest final finishing time, then slot-ID order.
/// </remarks>
public class QueueRecurrenceEngine
{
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
            throw new ArgumentOutOfRangeException(nameof(kIndex), kIndex, $"kIndex must be between 0 and {sequence.Count - 1}.");

        ClinicSlot current = sequence[kIndex] ?? throw new ArgumentException($"Step {kIndex + 1} is null.", nameof(sequence));
        if (!durations.TryGetValue(current.DeptCode, out int currentDuration))
            throw new ArgumentException($"No service duration is defined for department '{current.DeptCode}'.", nameof(durations));

        int k = kIndex + 1;
        int wait;
        int stepWait;
        string formula;

        if (kIndex == 0)
        {
            // BASE CASE: W_1 = max(0, Start_1 - T_arrival). No further recursion.
            wait = Math.Max(0, current.StartMins - arrivalMins);
            stepWait = wait;
            formula = $"Step 1 ({current.DeptCode}): W_1 = max(0, {current.StartMins} - {arrivalMins}) = {wait} mins";
        }
        else
        {
            // RECURSIVE STEP: first solve the smaller problem W_(k-1) ...
            int previousWait = ComputeRecursiveWait(sequence, kIndex - 1, arrivalMins, durations, steps, trace);

            // ... then (after the call returns) add this step's idle gap.
            ClinicSlot previous = sequence[kIndex - 1];
            if (!durations.TryGetValue(previous.DeptCode, out int previousDuration))
                throw new ArgumentException($"No service duration is defined for department '{previous.DeptCode}'.", nameof(durations));
            int previousEnd = previous.StartMins + previousDuration;
            int gap = Math.Max(0, current.StartMins - previousEnd);
            wait = previousWait + gap;
            stepWait = gap;
            formula = $"Step {k} ({current.DeptCode}): W_{k} = {previousWait} + max(0, {current.StartMins} - {previousEnd}) = {wait} mins";
        }

        // Recorded after the recursive call returns, so step 1 is added first and step r last.
        steps.Add(new ScheduleStep
        {
            StepNumber = k,
            Slot = current,
            DeptName = ClinicMockData.GetDepartmentNames().GetValueOrDefault(current.DeptCode, current.DeptCode),
            TimeRange = ClinicMockData.FormatTimeRange(current.StartMins, currentDuration),
            CumulativeWaitMins = wait,
            StepWaitMins = stepWait,
        });
        trace.Add(formula);

        return wait;
    }

    public Engine2Result Run(Engine1Result engine1, int arrivalMins, IReadOnlyDictionary<string, int>? durations = null)
    {
        if (engine1 is null)
            return Error("Engine 1 result is missing.");

        if (engine1.Status == "ERROR")
            return Error($"Engine 1 failed: {engine1.ErrorMessage}");

        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
            return Error($"Arrival time must be between 0 and 1439 minutes from midnight, but was {arrivalMins}.");

        if (engine1.ValidSchedules is null || engine1.ValidSchedules.Count == 0)
            return Error("No valid schedules were found, so no wait time can be computed.");

        IReadOnlyDictionary<string, int> durationMap = durations ?? ClinicMockData.GetDurations();

        var evaluations = new List<Evaluation>();
        foreach (List<ClinicSlot> schedule in engine1.ValidSchedules)
        {
            if (schedule is null || schedule.Count == 0)
                return Error("Engine 1 returned an empty schedule.");

            var steps = new List<ScheduleStep>();
            var trace = new List<string>();
            int totalWait;

            try
            {
                totalWait = ComputeRecursiveWait(schedule, schedule.Count - 1, arrivalMins, durationMap, steps, trace);
            }
            catch (ArgumentException ex)
            {
                return Error(ex.Message);
            }

            ClinicSlot last = schedule[^1];
            int finish = last.StartMins + durationMap[last.DeptCode];
            evaluations.Add(new Evaluation(schedule, totalWait, finish, steps, trace));
        }

        // Tie-breakers: lowest W_r, then earliest final finishing time, then slot-ID order.
        // The comparison is a total order over distinct schedules, so the result is deterministic.
        evaluations.Sort(CompareEvaluations);

        var ranked = new List<RankedSchedule>();
        for (int i = 0; i < evaluations.Count; i++)
        {
            Evaluation ev = evaluations[i];
            ranked.Add(new RankedSchedule
            {
                Rank = i + 1,
                TotalWaitMins = ev.TotalWait,
                FinishMins = ev.FinishMins,
                Steps = ev.Steps,
                RecursiveTrace = ev.Trace,
                InductionCheck = VerifyInduction(ev.Schedule, arrivalMins, durationMap, ev.TotalWait),
                InductionProofSummary = GetInductionProofSummary(ev.TotalWait),
            });
        }

        RankedSchedule best = ranked[0];
        return new Engine2Result
        {
            Status = "SUCCESS",
            OptimalSchedule = best.Steps,
            TotalWaitMins = best.TotalWaitMins,
            RecursiveTrace = best.RecursiveTrace,
            InductionProofSummary = best.InductionProofSummary,
            InductionCheck = best.InductionCheck,
            RankedSchedules = ranked,
        };
    }

    /// <summary>
    /// Verifies two induction claims for one schedule, using a computation that is independent of the recurrence:
    /// (1) closed form W_r = w_1 + ... + w_r, where w_1 = max(0, Start_1 - T_arrival) and
    ///     w_k = max(0, Start_k - End_(k-1)); and
    /// (2) zero-delay theorem: W_r = 0 exactly when the schedule is strictly contiguous
    ///     (Start_1 = T_arrival and Start_k = End_(k-1) for every k &gt; 1).
    /// </summary>
    public InductionCheckResult VerifyInduction(
        IReadOnlyList<ClinicSlot> sequence,
        int arrivalMins,
        IReadOnlyDictionary<string, int> durations,
        int recursiveTotal)
    {
        ArgumentNullException.ThrowIfNull(sequence);
        ArgumentNullException.ThrowIfNull(durations);

        var waits = new List<int>();
        bool contiguous = sequence.Count > 0;
        int previousEnd = arrivalMins; // End_0 is the arrival time, which makes w_1 follow the same formula as w_k.

        foreach (ClinicSlot slot in sequence)
        {
            waits.Add(Math.Max(0, slot.StartMins - previousEnd));
            if (slot.StartMins != previousEnd) contiguous = false;
            previousEnd = slot.StartMins + (durations.TryGetValue(slot.DeptCode, out int d) ? d : slot.DurationMins);
        }

        int r = waits.Count;
        int sum = waits.Sum();
        bool matches = sum == recursiveTotal;

        string expansion = r == 1 ? "w_1" : $"w_1 + ... + w_{r}";
        string terms = r == 1 ? $"{waits[0]}" : string.Join(" + ", waits);
        string closedForm =
            $"W_{r} = {expansion} = {terms}{(r == 1 ? "" : $" = {sum}")} mins; recursive W_{r} = {recursiveTotal} mins -> "
            + (matches ? "closed form verified." : "MISMATCH.");

        bool theoremHolds = (!contiguous || recursiveTotal == 0) && (recursiveTotal != 0 || contiguous);

        string zeroDelay;
        if (contiguous)
        {
            zeroDelay =
                $"Strictly contiguous (Start_1 = T_arrival and Start_k = End_(k-1) for all k): every w_k = 0, so W_{r} = {recursiveTotal} mins. "
                + (theoremHolds ? "Zero-delay theorem verified." : "Zero-delay theorem VIOLATED.");
        }
        else
        {
            var gapSteps = waits.Select((w, i) => (w, step: i + 1)).Where(x => x.w > 0).Select(x => $"step {x.step} (+{x.w}m)");
            zeroDelay =
                $"Not contiguous: idle gaps at {string.Join(", ", gapSteps)}, so W_{r} = {recursiveTotal} mins > 0. "
                + (theoremHolds ? "Converse verified (W_r > 0 implies at least one idle gap)." : "Zero-delay theorem VIOLATED.");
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
            throw new ArgumentOutOfRangeException(nameof(totalWaitMins), totalWaitMins, "Total wait cannot be negative.");

        const string closedForm =
            "Closed form: W_r = w_1 + ... + w_r, where w_1 = max(0, Start_1 - T_arrival) and w_k = max(0, Start_k - End_(k-1)). "
            + "Proof by induction on r: W_1 = w_1; if W_(k-1) = w_1 + ... + w_(k-1), then W_k = W_(k-1) + w_k = w_1 + ... + w_k.";

        if (totalWaitMins == 0)
        {
            return string.Join(Environment.NewLine,
                "Theorem (zero delay): if Start_1 = T_arrival and Start_(k+1) = Start_k + S_k for every k, then W_k = 0 for all k >= 1.",
                "Base case (k = 1): W_1 = max(0, Start_1 - T_arrival) = max(0, 0) = 0.",
                "Inductive hypothesis: assume W_k = 0 for some k >= 1.",
                "Inductive step: W_(k+1) = W_k + max(0, Start_(k+1) - (Start_k + S_k)) = 0 + max(0, 0) = 0, because the next slot starts exactly when step k ends.",
                "Conclusion: by Mathematical Induction W_k = 0 for all k >= 1. Verified: this schedule is back-to-back, so the total wait is 0 mins.",
                closedForm);
        }

        return string.Join(Environment.NewLine,
            "Claim: W_k >= W_(k-1) for every k > 1 (cumulative wait never decreases).",
            "Base case: W_1 = max(0, Start_1 - T_arrival) >= 0.",
            "Inductive hypothesis: assume W_(k-1) >= 0.",
            "Inductive step: W_k = W_(k-1) + max(0, Start_k - (Start_(k-1) + S_(k-1))), and the max term is >= 0, so W_k >= W_(k-1) >= 0.",
            "Conclusion: by Mathematical Induction every transition gap only adds to the delay. "
            + $"Among all valid schedules, the smallest total wait is W_r = {totalWaitMins} mins.",
            closedForm);
    }

    /// <summary>
    /// Compares two slot-ID sequences element by element (ordinal), then by length. Used as the final tie-breaker.
    /// </summary>
    public static int CompareSlotIdSequences(IReadOnlyList<string> a, IReadOnlyList<string> b)
    {
        int shared = Math.Min(a.Count, b.Count);
        for (int i = 0; i < shared; i++)
        {
            int cmp = string.CompareOrdinal(a[i], b[i]);
            if (cmp != 0) return cmp;
        }
        return a.Count.CompareTo(b.Count);
    }

    private static int CompareEvaluations(Evaluation x, Evaluation y)
    {
        int cmp = x.TotalWait.CompareTo(y.TotalWait);
        if (cmp != 0) return cmp;

        cmp = x.FinishMins.CompareTo(y.FinishMins);
        if (cmp != 0) return cmp;

        return CompareSlotIdSequences(
            x.Schedule.Select(s => s.SlotId).ToList(),
            y.Schedule.Select(s => s.SlotId).ToList());
    }

    private static Engine2Result Error(string message) => new()
    {
        Status = "ERROR",
        ErrorMessage = message,
    };

    /// <summary>One evaluated schedule: its total wait and finish plus the steps and trace produced while computing it.</summary>
    private sealed record Evaluation(List<ClinicSlot> Schedule, int TotalWait, int FinishMins, List<ScheduleStep> Steps, List<string> Trace);
}
