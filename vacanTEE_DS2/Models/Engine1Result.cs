namespace vacanTEE_DS2.Models
{
    /// <summary>
    /// Output of Engine 1 (Counting and Permutations). All counts are computed live from the
    /// slot list and the patient's request; nothing is hardcoded.
    /// </summary>
    public class Engine1Result
    {
        public string Status { get; set; } = "SUCCESS";
        public string? ErrorMessage { get; set; }

        /// <summary>r: number of distinct procedures (departments) requested.</summary>
        public int RequiredCount { get; set; }

        /// <summary>n: open slots in the requested departments that start at or after arrival.</summary>
        public int EligibleSlotCount { get; set; }

        /// <summary>Fundamental Counting Principle: product of per-department slot counts.</summary>
        public long FcpTotal { get; set; }
        public string FcpCalculation { get; set; } = "";

        /// <summary>P(n, r) = n! / (n - r)!: ordered arrangements of r of the n eligible slots.</summary>
        public long PermutationTotal { get; set; }
        public string PermutationCalculation { get; set; } = "";

        /// <summary>C(n, r) = P(n, r) / r!: unordered selections (cross-check of P(n, r)).</summary>
        public long CombinationTotal { get; set; }
        public string CombinationCalculation { get; set; } = "";

        /// <summary>Requested departments that have no eligible slot at or after arrival.</summary>
        public List<string> DepartmentsWithoutSlots { get; set; } = new();

        public int ValidCount { get; set; }
        public List<List<ClinicSlot>> ValidSchedules { get; set; } = new();
    }
}
