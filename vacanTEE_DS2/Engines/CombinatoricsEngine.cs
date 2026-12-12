using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Engines;

/// <summary>
/// Engine 1: Counting and Permutations.
/// Counts raw combinations with the Fundamental Counting Principle, counts ordered slot
/// arrangements with P(n, r), cross-checks with C(n, r) = P(n, r) / r!, then generates every
/// arrangement and keeps only the conflict-free ones.
/// </summary>
public class CombinatoricsEngine
{
    /// <summary>
    /// Safety cap on P(n, r). Engine 1 deliberately enumerates every arrangement (brute force), so an
    /// absurdly large slot list is rejected with a clear message instead of exhausting server memory.
    /// The clinic's real data (n &lt;= 10, r &lt;= 5, P = 30,240) is far below this.
    /// </summary>
    public const long MaxEnumeratedArrangements = 1_000_000;

    /// <summary>
    /// Trims and upper-cases the requested department codes, then rejects unknown or duplicated codes.
    /// Returns the normalized list and, when invalid, a user-facing message.
    /// </summary>
    public static (List<string> Normalized, string? Error) NormalizeDepartments(IEnumerable<string?>? codes)
    {
        var normalized = (codes ?? Enumerable.Empty<string?>())
            .Select(c => (c ?? string.Empty).Trim().ToUpperInvariant())
            .ToList();

        var known = ClinicMockData.GetDepartments().Keys.ToList();

        var unknown = normalized.Where(c => !known.Contains(c)).Distinct().ToList();
        if (unknown.Count > 0)
        {
            string shown = string.Join(", ", unknown.Select(u => u.Length == 0 ? "(blank)" : u));
            return (normalized, $"Unknown department code(s): {shown}. Valid codes are {string.Join(", ", known)}.");
        }

        var duplicates = normalized.GroupBy(c => c).Where(g => g.Count() > 1).Select(g => g.Key).ToList();
        if (duplicates.Count > 0)
        {
            return (normalized, $"Duplicate department code(s): {string.Join(", ", duplicates)}. Select each procedure only once.");
        }

        return (normalized, null);
    }

    /// <summary>Fundamental Counting Principle: the product of the slot counts of the required departments.</summary>
    public (long Total, string Explanation) CountFcp(List<ClinicSlot> slots, List<string> requiredDepts)
    {
        long product = 1;
        var parts = new List<string>();

        foreach (string code in requiredDepts)
        {
            int count = slots.Count(s => s.DeptCode == code);
            product = checked(product * count);
            parts.Add(count + " (" + code + ")");
        }

        string explanation = string.Join(" x ", parts) + " = " + product + " raw combinations";
        return (product, explanation);
    }

    /// <summary>P(n, r) = n! / (n - r)! = n x (n-1) x ... x (n-r+1). Never builds a full factorial.</summary>
    public (long Total, string Explanation) CountPermutations(int n, int r)
    {
        if (r <= 0) return (0, "At least one procedure is required");
        if (r > n) return (0, $"r cannot exceed n, where r is {r} and n is {n}");

        long result = 1;
        var terms = new List<string>();

        try
        {
            for (int i = 0; i < r; i++)
            {
                result = checked(result * (n - i));
                terms.Add((n - i).ToString());
            }
        }
        catch (OverflowException)
        {
            return (0, $"P({n}, {r}) is too large to compute");
        }

        string explanation = $"P({n}, {r}) = {n}! / ({n} - {r})! = {string.Join(" x ", terms)}";
        if (r > 1) explanation += $" = {result}";
        return (result, explanation);
    }

    /// <summary>C(n, r) = P(n, r) / r!. Used as a cross-check: every unordered selection corresponds to r! orderings.</summary>
    public (long Total, string Explanation) CountCombinations(int n, int r)
    {
        if (r <= 0) return (0, "At least one procedure is required");
        if (r > n) return (0, $"r cannot exceed n, where r is {r} and n is {n}");

        var perm = CountPermutations(n, r);
        long rFactorial = 1;
        try
        {
            for (int i = 2; i <= r; i++) rFactorial = checked(rFactorial * i);
        }
        catch (OverflowException)
        {
            return (0, $"C({n}, {r}) is too large to compute");
        }

        long result = perm.Total / rFactorial;
        string explanation = $"C({n}, {r}) = P({n}, {r}) / {r}! = {perm.Total} / {rFactorial} = {result}";
        return (result, explanation);
    }

    public List<List<ClinicSlot>> GeneratePermutations(List<ClinicSlot> slots, int r)
    {
        var results = new List<List<ClinicSlot>>();
        var current = new List<ClinicSlot>();
        var used = new bool[slots.Count];

        Build(slots, r, current, used, results);
        return results;
    }

    private void Build(List<ClinicSlot> slots, int r, List<ClinicSlot> current, bool[] used, List<List<ClinicSlot>> results)
    {
        if (current.Count == r)
        {
            results.Add(new List<ClinicSlot>(current));
            return;
        }

        for (int i = 0; i < slots.Count; i++)
        {
            if (used[i]) continue;
            used[i] = true;
            current.Add(slots[i]);
            Build(slots, r, current, used, results);
            used[i] = false;
            current.RemoveAt(current.Count - 1);
        }
    }

    /// <summary>
    /// A sequence is valid when (1) slot k belongs to the k-th required department, (2) the first slot starts at
    /// or after arrival, and (3) every later slot starts at or after the previous slot ends.
    /// </summary>
    public bool IsValid(List<ClinicSlot> sequence, List<string> requiredDepts, int arrivalMins)
    {
        if (sequence is null || requiredDepts is null || sequence.Count != requiredDepts.Count) return false;

        for (int k = 0; k < sequence.Count; k++)
        {
            if (sequence[k].DeptCode != requiredDepts[k]) return false;

            if (k == 0)
            {
                if (sequence[0].StartMins < arrivalMins) return false;
            }
            else
            {
                ClinicSlot prev = sequence[k - 1];
                int prevEnd = prev.StartMins + prev.DurationMins;
                if (sequence[k].StartMins < prevEnd) return false;
            }
        }

        return true;
    }

    public Engine1Result Run(List<ClinicSlot> allSlots, List<string> requiredDepts, int arrivalMins)
    {
        var result = new Engine1Result();

        // Guard (a): r = 0
        if (requiredDepts == null || requiredDepts.Count == 0)
        {
            result.Status = "ERROR";
            result.ErrorMessage = "At least one procedure is required (r=0).";
            return result;
        }

        // Guard (c): unknown or duplicate department codes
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

        var slots = (allSlots ?? new List<ClinicSlot>())
            .Where(s => departments.Contains(s.DeptCode) && s.StartMins >= arrivalMins)
            .ToList();

        int r = departments.Count;
        int n = slots.Count;
        result.EligibleSlotCount = n;
        result.DepartmentsWithoutSlots = departments.Where(d => !slots.Any(s => s.DeptCode == d)).ToList();

        // Guard (b): r > n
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

        var all = GeneratePermutations(slots, r);
        foreach (var seq in all)
        {
            if (IsValid(seq, departments, arrivalMins))
                result.ValidSchedules.Add(seq);
        }

        result.ValidCount = result.ValidSchedules.Count;
        result.FcpTotal = fcp.Total;
        result.FcpCalculation = fcp.Explanation;
        result.PermutationTotal = perm.Total;
        result.PermutationCalculation = perm.Explanation + " -> " + result.ValidCount
            + " non-overlapping valid sequence" + (result.ValidCount == 1 ? "" : "s");
        result.CombinationTotal = comb.Total;
        result.CombinationCalculation = comb.Explanation;

        return result;
    }
}
