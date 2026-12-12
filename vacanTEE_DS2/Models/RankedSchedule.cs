namespace vacanTEE_DS2.Models;

/// <summary>
/// Result of verifying a schedule against the induction claims:
/// (1) closed form W_r = w_1 + ... + w_r and (2) the zero-delay theorem.
/// </summary>
public class InductionCheckResult
{
    /// <summary>Per-step idle gaps w_k, computed directly (not through the recurrence).</summary>
    public List<int> StepWaits { get; set; } = new();

    /// <summary>Sum of w_1..w_r.</summary>
    public int ClosedFormSum { get; set; }

    /// <summary>W_r obtained from the recursive definition.</summary>
    public int RecursiveTotal { get; set; }

    /// <summary>True when the closed-form sum equals the recursive W_r.</summary>
    public bool ClosedFormMatches { get; set; }
    public string ClosedFormExplanation { get; set; } = string.Empty;

    /// <summary>True when Start_1 = T_arrival and Start_k = End_(k-1) for every k &gt; 1.</summary>
    public bool IsContiguous { get; set; }

    /// <summary>True when (contiguous implies W_r = 0) and (W_r = 0 implies contiguous) both hold.</summary>
    public bool ZeroDelayTheoremHolds { get; set; }
    public string ZeroDelayExplanation { get; set; } = string.Empty;
}

/// <summary>One valid schedule with its rank, recursive trace and induction verification.</summary>
public class RankedSchedule
{
    public int Rank { get; set; }
    public bool IsOptimal => Rank == 1;
    public int TotalWaitMins { get; set; }
    public int FinishMins { get; set; }
    public List<ScheduleStep> Steps { get; set; } = new();
    public List<string> RecursiveTrace { get; set; } = new();
    public InductionCheckResult InductionCheck { get; set; } = new();
    public string InductionProofSummary { get; set; } = string.Empty;
}
