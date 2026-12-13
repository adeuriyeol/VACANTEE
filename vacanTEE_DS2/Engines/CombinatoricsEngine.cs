using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Engines;

public sealed class CombinatoricsEngine
{
    public const long MaxEnumeratedArrangements = 100_000_000;

    public static (List<string> Normalized, string? Error) NormalizeDepartments(IEnumerable<string?>? codes)
    {
        var normalized = (codes ?? Array.Empty<string?>())
            .Select(c => (c ?? string.Empty).Trim().ToUpperInvariant())
            .ToList();

        var known = ClinicMockData.GetDepartments().Keys.ToList();

        var unknown = new List<string>();
        var seenUnknown = new HashSet<string>(StringComparer.Ordinal);
        foreach (var c in normalized)
        {
            if (!known.Contains(c) && seenUnknown.Add(c))
            {
                unknown.Add(c);
            }
        }

        if (unknown.Count > 0)
        {
            var shown = string.Join(", ", unknown.Select(u => u.Length == 0 ? "(blank)" : u));
            return (
                normalized,
                $"Unknown department code(s): {shown}. Valid codes are {string.Join(", ", known)}."
            );
        }

        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        var duplicates = new List<string>();
        foreach (var c in normalized)
        {
            var next = counts.GetValueOrDefault(c) + 1;
            counts[c] = next;
            if (next == 2)
            {
                duplicates.Add(c);
            }
        }

        if (duplicates.Count > 0)
        {
            return (
                normalized,
                $"Duplicate department code(s): {string.Join(", ", duplicates)}. Select each procedure only once."
            );
        }

        return (normalized, null);
    }

    public (long Total, string Explanation) CountFcp(IReadOnlyList<ClinicSlot> slots, IReadOnlyList<string> requiredDepts)
    {
        long product = 1;
        var parts = new List<string>(requiredDepts.Count);

        foreach (var code in requiredDepts)
        {
            var count = slots.Count(s => s.DeptCode == code);
            product *= count;
            parts.Add($"{count} ({code})");
        }

        var explanation = $"{string.Join(" x ", parts)} = {product} raw combinations";
        return (product, explanation);
    }

    public (long Total, string Explanation) CountPermutations(int n, int r)
    {
        if (r <= 0) return (0, "At least one procedure is required");
        if (r > n) return (0, $"r cannot exceed n, where r is {r} and n is {n}");

        long result = 1;
        var terms = new List<string>(r);

        for (var i = 0; i < r; i++)
        {
            try
            {
                result = checked(result * (n - i));
            }
            catch (OverflowException)
            {
                return (0, $"P({n}, {r}) is too large to compute");
            }
            terms.Add((n - i).ToString());
        }

        var explanation = $"P({n}, {r}) = {n}! / ({n} - {r})! = {string.Join(" x ", terms)}";
        if (r > 1) explanation += $" = {result}";
        return (result, explanation);
    }

    public (long Total, string Explanation) CountCombinations(int n, int r)
    {
        if (r <= 0) return (0, "At least one procedure is required");
        if (r > n) return (0, $"r cannot exceed n, where r is {r} and n is {n}");

        var perm = CountPermutations(n, r);
        if (perm.Total <= 0)
        {
            return (0, $"C({n}, {r}) is too large to compute");
        }

        long rFactorial = 1;
        for (var i = 2; i <= r; i++)
        {
            try
            {
                rFactorial = checked(rFactorial * i);
            }
            catch (OverflowException)
            {
                return (0, $"C({n}, {r}) is too large to compute");
            }
        }

        var result = perm.Total / rFactorial;
        var explanation = $"C({n}, {r}) = P({n}, {r}) / {r}! = {perm.Total} / {rFactorial} = {result}";
        return (result, explanation);
    }

    public List<List<ClinicSlot>> GeneratePermutations(IReadOnlyList<ClinicSlot> slots, int r)
    {
        var results = new List<List<ClinicSlot>>();
        var current = new List<ClinicSlot>(r);
        var used = new bool[slots.Count];

        void Build()
        {
            if (current.Count == r)
            {
                results.Add(new List<ClinicSlot>(current));
                return;
            }

            for (var i = 0; i < slots.Count; i++)
            {
                if (used[i]) continue;
                used[i] = true;
                current.Add(slots[i]);
                Build();
                used[i] = false;
                current.RemoveAt(current.Count - 1);
            }
        }

        Build();
        return results;
    }

    public List<List<ClinicSlot>> FindValidSequences(
        IReadOnlyList<ClinicSlot> slots,
        IReadOnlyList<string> requiredDepts,
        int arrivalMins)
    {
        var r = requiredDepts.Count;
        if (r == 0) return new List<List<ClinicSlot>>();

        var slotsByDept = new Dictionary<string, List<ClinicSlot>>(StringComparer.Ordinal);
        foreach (var code in requiredDepts)
        {
            if (!slotsByDept.ContainsKey(code))
            {
                slotsByDept[code] = new List<ClinicSlot>();
            }
        }

        foreach (var s in slots)
        {
            if (slotsByDept.TryGetValue(s.DeptCode, out var bucket))
            {
                bucket.Add(s);
            }
        }

        var results = new List<List<ClinicSlot>>();
        var current = new ClinicSlot[r];

        void Dfs(int depth, int minStart)
        {
            if (depth == r)
            {
                results.Add(new List<ClinicSlot>(current));
                return;
            }

            if (!slotsByDept.TryGetValue(requiredDepts[depth], out var candidates) || candidates.Count == 0)
            {
                return;
            }

            for (var i = 0; i < candidates.Count; i++)
            {
                var slot = candidates[i];
                if (slot.StartMins < minStart) continue;
                current[depth] = slot;
                Dfs(depth + 1, slot.StartMins + slot.DurationMins);
            }
        }

        Dfs(0, arrivalMins);
        return results;
    }

    public bool IsValid(IReadOnlyList<ClinicSlot>? sequence, IReadOnlyList<string>? requiredDepts, int arrivalMins)
    {
        if (sequence is null || requiredDepts is null || sequence.Count != requiredDepts.Count)
        {
            return false;
        }

        for (var k = 0; k < sequence.Count; k++)
        {
            if (sequence[k].DeptCode != requiredDepts[k]) return false;

            if (k == 0)
            {
                if (sequence[0].StartMins < arrivalMins) return false;
            }
            else
            {
                var prev = sequence[k - 1];
                var prevEnd = prev.StartMins + prev.DurationMins;
                if (sequence[k].StartMins < prevEnd) return false;
            }
        }

        return true;
    }

    public Engine1Result Run(IReadOnlyList<ClinicSlot>? allSlots, IReadOnlyList<string>? requiredDepts, int arrivalMins)
    {
        var result = new Engine1Result
        {
            Status = "SUCCESS",
            ErrorMessage = null,
        };

        if (requiredDepts is null || requiredDepts.Count == 0)
        {
            result.Status = "ERROR";
            result.ErrorMessage = "At least one procedure is required (r=0).";
            return result;
        }

        var (departments, codeError) = NormalizeDepartments(requiredDepts);
        result.RequiredCount = departments.Count;
        if (codeError is not null)
        {
            result.Status = "ERROR";
            result.ErrorMessage = codeError;
            return result;
        }

        if (arrivalMins < 0 || arrivalMins >= 24 * 60)
        {
            result.Status = "ERROR";
            result.ErrorMessage = "Enter a valid arrival time between 12:00 AM and 11:59 PM.";
            return result;
        }

        var deptSet = new HashSet<string>(departments, StringComparer.Ordinal);
        var slots = (allSlots ?? Array.Empty<ClinicSlot>())
            .Where(s => deptSet.Contains(s.DeptCode) && s.StartMins >= arrivalMins)
            .ToList();

        var r = departments.Count;
        var n = slots.Count;
        result.EligibleSlotCount = n;
        result.DepartmentsWithoutSlots = departments
            .Where(d => !slots.Any(s => s.DeptCode == d))
            .ToList();

        if (r > n)
        {
            result.Status = "ERROR";
            result.ErrorMessage =
                $"r cannot exceed n, where r is {r} and n is {n}. You selected {r} procedure{(r == 1 ? "" : "s")} but only {n} open slot{(n == 1 ? "" : "s")} " +
                $"{(n == 1 ? "remains" : "remain")} in those departments at or after {ClinicMockData.FormatMinutesTo12Hour(arrivalMins)}; choose fewer procedures or an earlier arrival time.";
            return result;
        }

        var fcp = CountFcp(slots, departments);
        var perm = CountPermutations(n, r);
        if (perm.Total <= 0 || perm.Total > MaxEnumeratedArrangements)
        {
            result.Status = "ERROR";
            result.ErrorMessage = $"Too many open slots to enumerate every ordered arrangement ({perm.Explanation}). Narrow the date or doctor filter.";
            return result;
        }

        var comb = CountCombinations(n, r);
        result.ValidSchedules = FindValidSequences(slots, departments, arrivalMins);

        result.ValidCount = result.ValidSchedules.Count;
        result.FcpTotal = fcp.Total;
        result.FcpCalculation = fcp.Explanation;
        result.PermutationTotal = perm.Total;
        result.PermutationCalculation =
            perm.Explanation +
            " -> " +
            result.ValidCount +
            " non-overlapping valid sequence" +
            (result.ValidCount == 1 ? "" : "s");
        result.CombinationTotal = comb.Total;
        result.CombinationCalculation = comb.Explanation;

        return result;
    }
}
