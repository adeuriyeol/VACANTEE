using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

/// <summary>
/// Preserves and extends existing ClinicMockData.cs without modifying it.
/// Provides the 8 exclusive doctors, department prep metadata, and Mon-Sun Nov 23-29, 2026 schedule catalog.
/// </summary>
public static class ClinicCatalogService
{
    public static IReadOnlyList<WeekDayInfo> WeekDays { get; } =
    [
        new() { Index = 0, Short = "Mon", Day = "23", Full = "Monday, Nov 23", ShortDate = "Mon, Nov 23", FullDate = "November 23, 2026" },
        new() { Index = 1, Short = "Tue", Day = "24", Full = "Tuesday, Nov 24", ShortDate = "Tue, Nov 24", FullDate = "November 24, 2026" },
        new() { Index = 2, Short = "Wed", Day = "25", Full = "Wednesday, Nov 25", ShortDate = "Wed, Nov 25", FullDate = "November 25, 2026" },
        new() { Index = 3, Short = "Thu", Day = "26", Full = "Thursday, Nov 26", ShortDate = "Thu, Nov 26", FullDate = "November 26, 2026" },
        new() { Index = 4, Short = "Fri", Day = "27", Full = "Friday, Nov 27", ShortDate = "Fri, Nov 27", FullDate = "November 27, 2026" },
        new() { Index = 5, Short = "Sat", Day = "28", Full = "Saturday, Nov 28", ShortDate = "Sat, Nov 28", FullDate = "November 28, 2026" },
        new() { Index = 6, Short = "Sun", Day = "29", Full = "Sunday, Nov 29", ShortDate = "Sun, Nov 29", FullDate = "November 29, 2026" }
    ];

    public static IReadOnlyList<ClinicDoctorInfo> Doctors { get; } =
    [
        new() { Name = "Adriel Pajaron", DeptCode = "RAD", Specialty = "Diagnostic Radiology" },
        new() { Name = "Lee Bbag", DeptCode = "RAD", Specialty = "Musculoskeletal Imaging" },
        new() { Name = "Rohan Mulingbayan", DeptCode = "ECG", Specialty = "Non-Invasive Cardiology" },
        new() { Name = "Billy Josh Litana", DeptCode = "PUL", Specialty = "Pulmonary Medicine" },
        new() { Name = "Patrick Dimandal", DeptCode = "CON", Specialty = "Family & Community Medicine" },
        new() { Name = "Nathaniel Batumbakal", DeptCode = "LAB", Specialty = "Clinical Pathology" },
        new() { Name = "Lovely Rose Tuazon", DeptCode = "CON", Specialty = "Internal Medicine OPD" },
        new() { Name = "Aiuna dela Cruz", DeptCode = "LAB", Specialty = "Hematology & Lab" }
    ];

    public static IReadOnlyDictionary<string, string> DefaultDeptDoctors { get; } = new Dictionary<string, string>
    {
        ["LAB"] = "Nathaniel Batumbakal",
        ["ECG"] = "Rohan Mulingbayan",
        ["RAD"] = "Adriel Pajaron",
        ["PUL"] = "Billy Josh Litana",
        ["CON"] = "Patrick Dimandal"
    };

    public static IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments { get; } = BuildDepartments();

    private static Dictionary<string, ExtendedDepartmentInfo> BuildDepartments()
    {
        var baseDepts = ClinicMockData.GetDepartments();
        var uiMeta = new Dictionary<string, (string ShortName, string Prep)>
        {
            ["LAB"] = ("Blood Lab", "Fast for 8–10 hours prior to blood extraction; water is allowed."),
            ["ECG"] = ("OPD ECG", "Avoid caffeine and heavy exercise 2 hours before your ECG."),
            ["RAD"] = ("Radiology X-Ray", "Remove metallic jewelry or accessories prior to imaging."),
            ["PUL"] = ("Pulmonary", "Avoid short-acting inhalers 4 hours before spirometry unless needed."),
            ["CON"] = ("OPD Consult", "Bring a valid ID, referral slip, and any recent laboratory results.")
        };

        var dict = new Dictionary<string, ExtendedDepartmentInfo>();
        foreach (var (code, info) in baseDepts)
        {
            var meta = uiMeta.TryGetValue(code, out var found)
                ? found
                : (code, "Arrive 15 minutes before your scheduled appointment.");
            dict[code] = new ExtendedDepartmentInfo
            {
                Code = info.Code,
                Name = info.Name,
                ShortName = meta.Item1,
                DurationMins = info.DurationMins,
                PrepInstruction = meta.Item2
            };
        }
        return dict;
    }

    public static List<ExtendedSlotRecord> BuildDefaultExtendedSlots()
    {
        var baseDepts = ClinicMockData.GetDepartments();
        var baselineSlots = ClinicMockData.GetOpenSlots();

        // Day 0 baseline doctors matching ClinicMockData.GetOpenSlots()
        var day0Doctors = new Dictionary<string, string>
        {
            ["PGH-LAB-01"] = "Nathaniel Batumbakal",
            ["PGH-RAD-01"] = "Adriel Pajaron",
            ["PGH-CON-01"] = "Patrick Dimandal",
            ["PGH-ECG-01"] = "Rohan Mulingbayan",
            ["PGH-LAB-02"] = "Aiuna dela Cruz",
            ["PGH-PUL-01"] = "Billy Josh Litana",
            ["PGH-ECG-02"] = "Rohan Mulingbayan",
            ["PGH-CON-02"] = "Patrick Dimandal",
            ["PGH-RAD-02"] = "Lee Bbag",
            ["PGH-CON-03"] = "Lovely Rose Tuazon"
        };

        var list = new List<ExtendedSlotRecord>();
        foreach (var slot in baselineSlots)
        {
            list.Add(new ExtendedSlotRecord
            {
                Slot = slot,
                DoctorName = day0Doctors.GetValueOrDefault(slot.SlotId, DefaultDeptDoctors.GetValueOrDefault(slot.DeptCode, "Patrick Dimandal")),
                DayIndex = 0,
                Session = slot.StartMins < 720 ? "Morning OPD" : "Afternoon OPD"
            });
        }

        var additionalRaw = new (string Id, string Dept, string Doctor, int DayIndex, int StartMins)[]
        {
            // Tue, Nov 24 (1)
            ("PGH-TUE-LAB-01", "LAB", "Aiuna dela Cruz", 1, 495),
            ("PGH-TUE-ECG-01", "ECG", "Rohan Mulingbayan", 1, 525),
            ("PGH-TUE-RAD-01", "RAD", "Lee Bbag", 1, 540),
            ("PGH-TUE-CON-01", "CON", "Lovely Rose Tuazon", 1, 570),
            ("PGH-TUE-PUL-01", "PUL", "Billy Josh Litana", 1, 615),
            ("PGH-TUE-LAB-02", "LAB", "Nathaniel Batumbakal", 1, 780),
            ("PGH-TUE-RAD-02", "RAD", "Adriel Pajaron", 1, 800),
            ("PGH-TUE-CON-02", "CON", "Patrick Dimandal", 1, 840),

            // Wed, Nov 25 (2)
            ("PGH-WED-CON-01", "CON", "Patrick Dimandal", 2, 480),
            ("PGH-WED-LAB-01", "LAB", "Nathaniel Batumbakal", 2, 510),
            ("PGH-WED-RAD-01", "RAD", "Adriel Pajaron", 2, 555),
            ("PGH-WED-PUL-01", "PUL", "Billy Josh Litana", 2, 630),
            ("PGH-WED-ECG-01", "ECG", "Rohan Mulingbayan", 2, 810),
            ("PGH-WED-CON-02", "CON", "Lovely Rose Tuazon", 2, 855),

            // Thu, Nov 26 (3)
            ("PGH-THU-LAB-01", "LAB", "Aiuna dela Cruz", 3, 510),
            ("PGH-THU-RAD-01", "RAD", "Lee Bbag", 3, 540),
            ("PGH-THU-CON-01", "CON", "Lovely Rose Tuazon", 3, 570),
            ("PGH-THU-ECG-01", "ECG", "Rohan Mulingbayan", 3, 660),
            ("PGH-THU-PUL-01", "PUL", "Billy Josh Litana", 3, 780),
            ("PGH-THU-CON-02", "CON", "Patrick Dimandal", 3, 825),

            // Fri, Nov 27 (4)
            ("PGH-FRI-ECG-01", "ECG", "Rohan Mulingbayan", 4, 480),
            ("PGH-FRI-LAB-01", "LAB", "Nathaniel Batumbakal", 4, 500),
            ("PGH-FRI-CON-01", "CON", "Patrick Dimandal", 4, 525),
            ("PGH-FRI-RAD-01", "RAD", "Adriel Pajaron", 4, 600),
            ("PGH-FRI-PUL-01", "PUL", "Billy Josh Litana", 4, 810),
            ("PGH-FRI-LAB-02", "LAB", "Aiuna dela Cruz", 4, 855),

            // Sat, Nov 28 (5)
            ("PGH-SAT-LAB-01", "LAB", "Aiuna dela Cruz", 5, 480),
            ("PGH-SAT-RAD-01", "RAD", "Lee Bbag", 5, 510),
            ("PGH-SAT-CON-01", "CON", "Lovely Rose Tuazon", 5, 540),
            ("PGH-SAT-ECG-01", "ECG", "Rohan Mulingbayan", 5, 600),
            ("PGH-SAT-CON-02", "CON", "Patrick Dimandal", 5, 780),

            // Sun, Nov 29 (6)
            ("PGH-SUN-LAB-01", "LAB", "Nathaniel Batumbakal", 6, 510),
            ("PGH-SUN-CON-01", "CON", "Patrick Dimandal", 6, 540),
            ("PGH-SUN-RAD-01", "RAD", "Adriel Pajaron", 6, 600),
            ("PGH-SUN-PUL-01", "PUL", "Billy Josh Litana", 6, 660)
        };

        foreach (var item in additionalRaw)
        {
            var dept = baseDepts[item.Dept];
            list.Add(new ExtendedSlotRecord
            {
                Slot = new ClinicSlot
                {
                    SlotId = item.Id,
                    DeptCode = item.Dept,
                    DeptName = dept.Name,
                    StartMins = item.StartMins,
                    DurationMins = dept.DurationMins,
                    TimeLabel = ClinicMockData.FormatMinutesTo12Hour(item.StartMins)
                },
                DoctorName = item.Doctor,
                DayIndex = item.DayIndex,
                Session = item.StartMins < 720 ? "Morning OPD" : "Afternoon OPD"
            });
        }

        return list;
    }
}
