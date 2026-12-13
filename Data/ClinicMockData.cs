using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Data;

public static class ClinicMockData
{
    public static Dictionary<string, DepartmentInfo> GetDepartments() =>
        new(StringComparer.Ordinal)
        {
            ["LAB"] = new DepartmentInfo { Code = "LAB", Name = "Central Laboratories – Phlebotomist", DurationMins = 15 },
            ["ECG"] = new DepartmentInfo { Code = "ECG", Name = "Dept. of Medicine – OPD ECG Unit", DurationMins = 15 },
            ["RAD"] = new DepartmentInfo { Code = "RAD", Name = "Dept. of Radiology – Outpatient X-Ray", DurationMins = 20 },
            ["PUL"] = new DepartmentInfo { Code = "PUL", Name = "Dept. of Medicine – Pulmonary (OPD Spirometry)", DurationMins = 25 },
            ["CON"] = new DepartmentInfo { Code = "CON", Name = "Dept. of Family & Community Medicine – OPD Consult", DurationMins = 30 },
        };

    public static Dictionary<string, int> GetDurations()
    {
        var depts = GetDepartments();
        var outMap = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var kv in depts)
        {
            outMap[kv.Key] = kv.Value.DurationMins;
        }
        return outMap;
    }

    public static Dictionary<string, string> GetDepartmentNames()
    {
        var depts = GetDepartments();
        var outMap = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var kv in depts)
        {
            outMap[kv.Key] = kv.Value.Name;
        }
        return outMap;
    }

    public static List<ClinicSlot> GetOpenSlots()
    {
        var depts = GetDepartments();
        var rawSlots = new (string Id, string Dept, int StartMins)[]
        {
            // Morning OPD Block
            ("PGH-LAB-01", "LAB", 480),
            ("PGH-RAD-01", "RAD", 500),
            ("PGH-CON-01", "CON", 525),
            ("PGH-ECG-01", "ECG", 540),
            ("PGH-LAB-02", "LAB", 570),
            ("PGH-PUL-01", "PUL", 600),

            // Afternoon OPD Block
            ("PGH-ECG-02", "ECG", 780),
            ("PGH-CON-02", "CON", 795),
            ("PGH-RAD-02", "RAD", 840),
            ("PGH-CON-03", "CON", 870),
        };

        var result = new List<ClinicSlot>(rawSlots.Length);
        foreach (var (id, dept, startMins) in rawSlots)
        {
            var deptInfo = depts[dept];
            result.Add(new ClinicSlot
            {
                SlotId = id,
                DeptCode = dept,
                DeptName = deptInfo.Name,
                StartMins = startMins,
                DurationMins = deptInfo.DurationMins,
                TimeLabel = FormatMinutesTo12Hour(startMins),
            });
        }
        return result;
    }

    public static string FormatMinutesTo12Hour(int totalMins)
    {
        if (totalMins < 0) return "Invalid Time";

        var hours24 = (totalMins / 60) % 24;
        var mins = totalMins % 60;
        var period = hours24 >= 12 ? "PM" : "AM";
        var hours12 = hours24 % 12;
        if (hours12 == 0) hours12 = 12;

        return $"{hours12:D2}:{mins:D2} {period}";
    }

    public static string FormatTimeRange(int startMins, int durationMins)
    {
        var start = FormatMinutesTo12Hour(startMins);
        var end = FormatMinutesTo12Hour(startMins + durationMins);
        return $"{start} - {end}";
    }

    public static int ParseTimeInputToMinutes(string? hhMm)
    {
        if (string.IsNullOrWhiteSpace(hhMm)) return -1;
        var parts = hhMm.Split(':');
        if (parts.Length != 2) return -1;
        if (!int.TryParse(parts[0], out var hours) || !int.TryParse(parts[1], out var mins)) return -1;
        if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return -1;
        return hours * 60 + mins;
    }
}

public static class ClinicSlotFormatting
{
    public static string TrimLeadingZero(string label)
    {
        if (string.IsNullOrEmpty(label)) return label;
        return label.StartsWith('0') ? label[1..] : label;
    }

    public static string CompactRange(int startMins, int durationMins)
    {
        var startStr = TrimLeadingZero(ClinicMockData.FormatMinutesTo12Hour(startMins));
        var endStr = TrimLeadingZero(ClinicMockData.FormatMinutesTo12Hour(startMins + durationMins));
        if (startStr.Length >= 3 && endStr.Length >= 3 && startStr[^2..] == endStr[^2..])
        {
            return $"{startStr[..^3]} - {endStr}";
        }
        return $"{startStr} - {endStr}";
    }
}
