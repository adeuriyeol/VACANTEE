using System.Globalization;
using System.Security.Cryptography;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Models;

namespace vacanTEE_DS2.Services;

public static class ClinicCatalogService
{
    public static IReadOnlyList<ClinicDoctorInfo> Doctors { get; } = new[]
    {
        new ClinicDoctorInfo { Name = "Adriel Pajaron", DeptCode = "RAD", Specialty = "Diagnostic Radiology" },
        new ClinicDoctorInfo { Name = "Lee Bbag", DeptCode = "RAD", Specialty = "Musculoskeletal Imaging" },
        new ClinicDoctorInfo { Name = "Rohan Mulingbayan", DeptCode = "ECG", Specialty = "Non-Invasive Cardiology" },
        new ClinicDoctorInfo { Name = "Billy Josh Litana", DeptCode = "PUL", Specialty = "Pulmonary Medicine" },
        new ClinicDoctorInfo { Name = "Patrick Dimandal", DeptCode = "CON", Specialty = "Family & Community Medicine" },
        new ClinicDoctorInfo { Name = "Nathaniel Batumbakal", DeptCode = "LAB", Specialty = "Clinical Pathology" },
        new ClinicDoctorInfo { Name = "Lovely Rose Tuazon", DeptCode = "CON", Specialty = "Internal Medicine OPD" },
        new ClinicDoctorInfo { Name = "Aiuna dela Cruz", DeptCode = "LAB", Specialty = "Hematology & Lab" },
    };

    public static IReadOnlyDictionary<string, string> DefaultDeptDoctors { get; } =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["LAB"] = "Nathaniel Batumbakal",
            ["ECG"] = "Rohan Mulingbayan",
            ["RAD"] = "Adriel Pajaron",
            ["PUL"] = "Billy Josh Litana",
            ["CON"] = "Patrick Dimandal",
        };

    public static IReadOnlyDictionary<string, ExtendedDepartmentInfo> Departments { get; } = BuildDepartments();

    public static IReadOnlyList<WeekDayInfo> WeekDays => BuildWeekDaysFromDate(DateTime.Now);

    public static string GetTodayLabel(DateTime? referenceDate = null)
    {
        var dt = referenceDate ?? DateTime.Now;
        return dt.ToString("dddd, MMMM d, yyyy", CultureInfo.InvariantCulture);
    }

    public static string GetWeekRangeLabel(DateTime? referenceDate = null) =>
        FormatRangeLabel(BuildWeekDaysFromDate(referenceDate ?? DateTime.Now), useShortMonth: false);

    public static string GetShortWeekRangeLabel(DateTime? referenceDate = null) =>
        FormatRangeLabel(BuildWeekDaysFromDate(referenceDate ?? DateTime.Now), useShortMonth: true);

    private static int RandomIntInclusive(int min, int max)
    {
        if (max <= min) return min;
        return RandomNumberGenerator.GetInt32(min, max + 1);
    }

    private static List<T> ShuffleCopy<T>(IEnumerable<T> items)
    {
        var arr = items.ToList();
        for (var i = arr.Count - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(0, i + 1);
            (arr[i], arr[j]) = (arr[j], arr[i]);
        }
        return arr;
    }

    private static List<WeekDayInfo> BuildWeekDaysFromDate(DateTime referenceDate)
    {
        var anchor = new DateTime(referenceDate.Year, referenceDate.Month, referenceDate.Day, 12, 0, 0);
        var days = new List<WeekDayInfo>(7);

        for (var i = 0; i < 7; i++)
        {
            var d = anchor.AddDays(i);
            var shortWeekday = d.ToString("ddd", CultureInfo.InvariantCulture);
            var longWeekday = d.ToString("dddd", CultureInfo.InvariantCulture);
            var monthShortRaw = d.ToString("MMM", CultureInfo.InvariantCulture);
            var monthLong = d.ToString("MMMM", CultureInfo.InvariantCulture);
            var dayNum = d.Day.ToString(CultureInfo.InvariantCulture);

            days.Add(new WeekDayInfo
            {
                Index = i,
                Short = shortWeekday,
                Day = dayNum,
                MonthShort = monthShortRaw.ToUpperInvariant(),
                Year = d.Year,
                Full = $"{longWeekday}, {monthShortRaw} {dayNum}",
                ShortDate = $"{shortWeekday}, {monthShortRaw} {dayNum}",
                FullDate = $"{monthLong} {dayNum}, {d.Year}",
            });
        }

        return days;
    }

    private static string FormatRangeLabel(IReadOnlyList<WeekDayInfo> days, bool useShortMonth)
    {
        if (days.Count == 0) return string.Empty;
        var first = days[0];
        var last = days[^1];

        var firstMonth = useShortMonth
            ? char.ToUpperInvariant(first.MonthShort[0]) + first.MonthShort[1..].ToLowerInvariant()
            : first.FullDate.Split(' ')[0];
        var lastMonth = useShortMonth
            ? char.ToUpperInvariant(last.MonthShort[0]) + last.MonthShort[1..].ToLowerInvariant()
            : last.FullDate.Split(' ')[0];

        if (first.Year == last.Year && firstMonth == lastMonth)
        {
            return $"{firstMonth} {first.Day}–{last.Day}, {first.Year}";
        }
        if (first.Year == last.Year)
        {
            return $"{firstMonth} {first.Day} – {lastMonth} {last.Day}, {first.Year}";
        }
        return $"{firstMonth} {first.Day}, {first.Year} – {lastMonth} {last.Day}, {last.Year}";
    }

    private sealed class CandidateSlot
    {
        public int DayIndex { get; init; }
        public string DeptCode { get; init; } = string.Empty;
        public string DoctorName { get; init; } = string.Empty;
        public int StartMins { get; init; }
        public int DurationMins { get; init; }
        public bool IsDisabled { get; set; }
    }

    public static List<ExtendedSlotRecord> BuildDefaultExtendedSlots()
    {
        var baseDepts = ClinicMockData.GetDepartments();
        var days = BuildWeekDaysFromDate(DateTime.Now);
        var doctorsByDept = new Dictionary<string, List<string>>(StringComparer.Ordinal);

        foreach (var doc in Doctors)
        {
            if (!doctorsByDept.TryGetValue(doc.DeptCode, out var list))
            {
                list = new List<string>();
                doctorsByDept[doc.DeptCode] = list;
            }
            list.Add(doc.Name);
        }

        var doctorShiftsByWeekday = new Dictionary<string, Dictionary<string, (int Start, int End)[]>>(StringComparer.Ordinal)
        {
            ["Nathaniel Batumbakal"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [],
                ["Mon"] = [(480, 630)],
                ["Tue"] = [(600, 720)],
                ["Wed"] = [(495, 660)],
                ["Thu"] = [(795, 930)],
                ["Fri"] = [(480, 645)],
                ["Sat"] = [(510, 630)],
            },
            ["Aiuna dela Cruz"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [(495, 675)],
                ["Mon"] = [(810, 945)],
                ["Tue"] = [(490, 630), (795, 900)],
                ["Wed"] = [(780, 930)],
                ["Thu"] = [(500, 675)],
                ["Fri"] = [(810, 960)],
                ["Sat"] = [(780, 870)],
            },
            ["Rohan Mulingbayan"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [(540, 660)],
                ["Mon"] = [(510, 675), (790, 885)],
                ["Tue"] = [(780, 930)],
                ["Wed"] = [(540, 690)],
                ["Thu"] = [(525, 675), (800, 900)],
                ["Fri"] = [(600, 720), (840, 945)],
                ["Sat"] = [(540, 690)],
            },
            ["Billy Josh Litana"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [(540, 675)],
                ["Mon"] = [(570, 705), (855, 945)],
                ["Tue"] = [(795, 945)],
                ["Wed"] = [(525, 690)],
                ["Thu"] = [(810, 960)],
                ["Fri"] = [(510, 660), (825, 915)],
                ["Sat"] = [(555, 690)],
            },
            ["Adriel Pajaron"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [],
                ["Mon"] = [(500, 675)],
                ["Tue"] = [(780, 945)],
                ["Wed"] = [(490, 660)],
                ["Thu"] = [(585, 705)],
                ["Fri"] = [(795, 945)],
                ["Sat"] = [(510, 675)],
            },
            ["Lee Bbag"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [(510, 690), (780, 885)],
                ["Mon"] = [(795, 945)],
                ["Tue"] = [(505, 680)],
                ["Wed"] = [(810, 960)],
                ["Thu"] = [(495, 630), (795, 915)],
                ["Fri"] = [(510, 660)],
                ["Sat"] = [(780, 885)],
            },
            ["Patrick Dimandal"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [],
                ["Mon"] = [(525, 705), (780, 885)],
                ["Tue"] = [(795, 960)],
                ["Wed"] = [(510, 690)],
                ["Thu"] = [(780, 945)],
                ["Fri"] = [(525, 690), (810, 900)],
                ["Sat"] = [(510, 690)],
            },
            ["Lovely Rose Tuazon"] = new(StringComparer.Ordinal)
            {
                ["Sun"] = [(525, 690), (795, 930)],
                ["Mon"] = [(855, 975)],
                ["Tue"] = [(520, 690)],
                ["Wed"] = [(795, 945)],
                ["Thu"] = [(510, 690)],
                ["Fri"] = [(840, 975)],
                ["Sat"] = [(790, 915)],
            },
        };

        bool IsDoctorAvailableForSlot(string doctorName, string weekdayShort, int startMins, int endMins)
        {
            if (!doctorShiftsByWeekday.TryGetValue(doctorName, out var weekly)) return true;
            if (!weekly.TryGetValue(weekdayShort, out var windows)) return false;
            return windows.Any(w => startMins >= w.Start && endMins <= w.End);
        }

        int[] dayMinuteOffsets = [0, 5, 10, 5, 15, 10, 5];
        int[] BuildCandidatesForDay(int[] baseList, int dayIdx)
        {
            var shift = dayMinuteOffsets[dayIdx % dayMinuteOffsets.Length];
            var outSet = new HashSet<int>();
            for (var i = 0; i < baseList.Length; i++)
            {
                var extra = (i + dayIdx) % 3 == 1 ? 5 : 0;
                var candidate = baseList[i] + shift + extra;
                if ((candidate >= 480 && candidate <= 695) || (candidate >= 780 && candidate <= 965))
                {
                    outSet.Add(candidate);
                }
            }
            return outSet.OrderBy(t => t).ToArray();
        }

        int[] baseEarlyMorning = [480, 500, 520, 540, 560, 580];
        int[] baseLateMorning = [600, 620, 640, 660, 680];
        int[] baseEarlyAfternoon = [780, 800, 820, 840, 860];
        int[] baseLateAfternoon = [880, 900, 920, 940];
        string[] allDepts = ["LAB", "ECG", "RAD", "PUL", "CON"];

        var generated = new List<CandidateSlot>();

        foreach (var day in days)
        {
            var daySlots = new List<CandidateSlot>();
            var isSunday = day.Short == "Sun";
            var isSaturday = day.Short == "Sat";

            var earlyMorningCandidates = BuildCandidatesForDay(baseEarlyMorning, day.Index);
            var lateMorningCandidates = BuildCandidatesForDay(baseLateMorning, day.Index);
            var earlyAfternoonCandidates = BuildCandidatesForDay(baseEarlyAfternoon, day.Index);
            var lateAfternoonCandidates = BuildCandidatesForDay(baseLateAfternoon, day.Index);
            int[] allMorningCandidates = [.. earlyMorningCandidates, .. lateMorningCandidates];
            int[] allAfternoonCandidates = [.. earlyAfternoonCandidates, .. lateAfternoonCandidates];

            bool TryPlaceSlot(
                string deptCode,
                int[] preferredPool,
                bool preferCloseToExisting = false,
                bool avoidDeptTimeCollision = true,
                int minDeptGapMins = 55)
            {
                if (!baseDepts.TryGetValue(deptCode, out var dept)) return false;

                var docCandidates = doctorsByDept.TryGetValue(deptCode, out var dList)
                    ? dList
                    : new List<string> { DefaultDeptDoctors.GetValueOrDefault(deptCode, "Patrick Dimandal") };
                var docPool = ShuffleCopy(docCandidates);
                var timePool = ShuffleCopy(preferredPool);

                if (preferCloseToExisting && daySlots.Count > 0)
                {
                    var anchor = daySlots[RandomNumberGenerator.GetInt32(0, daySlots.Count)];
                    var anchorEnd = anchor.StartMins + anchor.DurationMins;
                    var followUpOffsets = preferredPool
                        .Where(t => t >= anchorEnd && t - anchorEnd <= 35)
                        .OrderBy(t => t)
                        .ToList();
                    if (followUpOffsets.Count > 0)
                    {
                        var followSet = new HashSet<int>(followUpOffsets);
                        timePool = followUpOffsets.Concat(timePool.Where(t => !followSet.Contains(t))).ToList();
                    }
                }

                bool AttemptPlacement(bool requireNoCrossDeptOverlap, bool enforceDeptSpacing, bool enforceDoctorHours)
                {
                    foreach (var startMins in timePool)
                    {
                        var endMins = startMins + dept.DurationMins;
                        if (startMins < 720 && endMins > 720) continue;
                        if (endMins > 990) continue;

                        if (daySlots.Any(s => s.DeptCode == deptCode && s.StartMins == startMins)) continue;

                        if (enforceDeptSpacing &&
                            daySlots.Any(s => s.DeptCode == deptCode && Math.Abs(s.StartMins - startMins) < minDeptGapMins))
                        {
                            continue;
                        }

                        if (requireNoCrossDeptOverlap &&
                            daySlots.Any(s => startMins < s.StartMins + s.DurationMins && endMins > s.StartMins))
                        {
                            continue;
                        }

                        foreach (var doctorName in docPool)
                        {
                            if (enforceDoctorHours && !IsDoctorAvailableForSlot(doctorName, day.Short, startMins, endMins))
                            {
                                continue;
                            }
                            var overlapsDoctor = daySlots.Any(s =>
                                s.DoctorName == doctorName &&
                                startMins < s.StartMins + s.DurationMins &&
                                endMins > s.StartMins);
                            if (!overlapsDoctor)
                            {
                                daySlots.Add(new CandidateSlot
                                {
                                    DayIndex = day.Index,
                                    DeptCode = deptCode,
                                    DoctorName = doctorName,
                                    StartMins = startMins,
                                    DurationMins = dept.DurationMins,
                                    IsDisabled = false,
                                });
                                return true;
                            }
                        }
                    }
                    return false;
                }

                if (avoidDeptTimeCollision && AttemptPlacement(true, true, true)) return true;
                if (AttemptPlacement(false, true, true)) return true;
                if (AttemptPlacement(false, false, true)) return true;
                return AttemptPlacement(false, false, false);
            }

            // On Day 0, create a realistic single colliding window between ECG (9:00-9:15 AM)
            // and PUL (9:05-9:30 AM) so combining ECG + PUL on Day 0 has 0 conflict-free routes
            // (while each remains bookable individually and Days 1+ support full combined routes).
            var activeDayDepts = day.Index == 0
                ? allDepts.Where(d => d != "ECG" && d != "PUL").ToArray()
                : allDepts;

            if (day.Index == 0)
            {
                daySlots.Add(new CandidateSlot
                {
                    DayIndex = day.Index,
                    DeptCode = "ECG",
                    DoctorName = DefaultDeptDoctors.GetValueOrDefault("ECG", "Rohan Mulingbayan"),
                    StartMins = 540,
                    DurationMins = baseDepts.TryGetValue("ECG", out var ecgInfo) ? ecgInfo.DurationMins : 15,
                    IsDisabled = false,
                });
                daySlots.Add(new CandidateSlot
                {
                    DayIndex = day.Index,
                    DeptCode = "PUL",
                    DoctorName = DefaultDeptDoctors.GetValueOrDefault("PUL", "Billy Josh Litana"),
                    StartMins = 545,
                    DurationMins = baseDepts.TryGetValue("PUL", out var pulInfo) ? pulInfo.DurationMins : 25,
                    IsDisabled = false,
                });
            }

            var band1Depts = ShuffleCopy(activeDayDepts);
            for (var idx = 0; idx < band1Depts.Count; idx++)
            {
                var deptCode = band1Depts[idx];
                var pool = idx < 3 ? earlyMorningCandidates : allMorningCandidates;
                if (!TryPlaceSlot(deptCode, pool, preferCloseToExisting: idx > 0, avoidDeptTimeCollision: true, minDeptGapMins: 65))
                {
                    TryPlaceSlot(deptCode, [.. allMorningCandidates, .. earlyAfternoonCandidates], false, false, 45);
                }
            }

            var band2Depts = ShuffleCopy(activeDayDepts);
            for (var idx = 0; idx < band2Depts.Count; idx++)
            {
                var deptCode = band2Depts[idx];
                var useLateMorning = (day.Index + idx) % 2 == 0;
                var primaryPool = useLateMorning ? lateMorningCandidates : earlyAfternoonCandidates;
                var secondaryPool = useLateMorning ? earlyAfternoonCandidates : lateMorningCandidates;
                if (!TryPlaceSlot(deptCode, primaryPool, preferCloseToExisting: true, avoidDeptTimeCollision: true, minDeptGapMins: 75))
                {
                    if (!TryPlaceSlot(deptCode, secondaryPool, false, true, 60))
                    {
                        TryPlaceSlot(deptCode, [.. allAfternoonCandidates, .. lateMorningCandidates], false, false, 45);
                    }
                }
            }

            var targetTotal = isSunday
                ? RandomIntInclusive(11, 13)
                : isSaturday
                    ? RandomIntInclusive(12, 14)
                    : day.Index == 0
                        ? RandomIntInclusive(12, 14)
                        : RandomIntInclusive(14, 16);

            var extraDepts = ShuffleCopy(day.Index == 0
                ? new[] { "CON", "LAB", "RAD", "CON", "LAB", "RAD" }
                : new[] { "CON", "LAB", "RAD", "ECG", "PUL", "CON", "LAB", "RAD" });
            var extraIdx = 0;
            while (daySlots.Count < targetTotal && extraIdx < extraDepts.Count * 2)
            {
                var deptCode = extraDepts[extraIdx % extraDepts.Count];
                var useLateAfternoon = extraIdx % 3 != 0;
                var pool = useLateAfternoon ? lateAfternoonCandidates : [.. allAfternoonCandidates, .. allMorningCandidates];
                TryPlaceSlot(deptCode, pool, preferCloseToExisting: true, avoidDeptTimeCollision: true, minDeptGapMins: 65);
                extraIdx++;
            }

            if (day.Index > 0 && RandomNumberGenerator.GetInt32(0, 10) < 3)
            {
                var deptCounts = new Dictionary<string, int>(StringComparer.Ordinal);
                foreach (var s in daySlots)
                {
                    deptCounts[s.DeptCode] = deptCounts.GetValueOrDefault(s.DeptCode) + 1;
                }
                var closeable = daySlots.Where(s => deptCounts.GetValueOrDefault(s.DeptCode) >= 3).ToList();
                if (closeable.Count > 0)
                {
                    closeable[RandomNumberGenerator.GetInt32(0, closeable.Count)].IsDisabled = true;
                }
            }

            daySlots.Sort((a, b) => a.StartMins.CompareTo(b.StartMins));
            generated.AddRange(daySlots);
        }

        var seqByDayDept = new Dictionary<string, int>(StringComparer.Ordinal);
        var result = new List<ExtendedSlotRecord>(generated.Count);

        foreach (var item in generated)
        {
            var day = days[item.DayIndex];
            var dept = baseDepts[item.DeptCode];
            var dayTag = day.Short.ToUpperInvariant();
            var key = $"{item.DayIndex}:{item.DeptCode}";
            var seq = seqByDayDept.GetValueOrDefault(key) + 1;
            seqByDayDept[key] = seq;
            var slotId = $"PGH-{dayTag}-{item.DeptCode}-{seq:D2}";

            result.Add(new ExtendedSlotRecord
            {
                Slot = new ClinicSlot
                {
                    SlotId = slotId,
                    DeptCode = item.DeptCode,
                    DeptName = dept.Name,
                    StartMins = item.StartMins,
                    DurationMins = dept.DurationMins,
                    TimeLabel = ClinicMockData.FormatMinutesTo12Hour(item.StartMins),
                },
                DoctorName = item.DoctorName,
                DayIndex = item.DayIndex,
                Session = item.StartMins < 720 ? "Morning OPD" : "Afternoon OPD",
                IsDisabled = item.IsDisabled,
                IsOpen = true,
                IsBookable = !item.IsDisabled,
                CompactTimeRange = ClinicSlotFormatting.CompactRange(item.StartMins, dept.DurationMins),
            });
        }

        return result;
    }

    private static Dictionary<string, ExtendedDepartmentInfo> BuildDepartments()
    {
        var baseDepts = ClinicMockData.GetDepartments();
        var uiMeta = new Dictionary<string, (string ShortName, string Prep)>(StringComparer.Ordinal)
        {
            ["LAB"] = ("Blood Lab", "Fast for 8–10 hours prior to blood extraction; water is allowed."),
            ["ECG"] = ("OPD ECG", "Avoid caffeine and heavy exercise 2 hours before your ECG."),
            ["RAD"] = ("Radiology X-Ray", "Remove metallic jewelry or accessories prior to imaging."),
            ["PUL"] = ("Pulmonary", "Avoid short-acting inhalers 4 hours before spirometry unless needed."),
            ["CON"] = ("OPD Consult", "Bring a valid ID, referral slip, and any recent laboratory results."),
        };

        var dict = new Dictionary<string, ExtendedDepartmentInfo>(StringComparer.Ordinal);
        foreach (var (code, info) in baseDepts)
        {
            var meta = uiMeta.TryGetValue(code, out var m)
                ? m
                : (code, "Arrive 15 minutes before your scheduled appointment.");
            dict[code] = new ExtendedDepartmentInfo
            {
                Code = info.Code,
                Name = info.Name,
                ShortName = meta.Item1,
                DurationMins = info.DurationMins,
                PrepInstruction = meta.Item2,
            };
        }
        return dict;
    }
}
