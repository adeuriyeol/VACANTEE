using System.Diagnostics;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Engines;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Services;

namespace vacanTEE_DS2.Controllers;

public sealed class HomeController : Controller
{
    private readonly ClinicStateStore _store;

    public HomeController(ClinicStateStore store)
    {
        _store = store;
    }

    [HttpGet("/")]
    [HttpGet("/Home")]
    [HttpGet("/Home/Index")]
    public IActionResult Index()
    {
        var user = SessionHelper.GetCurrentUser(HttpContext);
        if (user is null)
        {
            return Redirect("/Account/Login");
        }
        if (user.Role == "Admin")
        {
            return Redirect("/Admin?section=overview");
        }

        var appointments = _store.GetAppointmentsForUser(user);
        var active = appointments
            .Where(AppointmentStatus.IsActive)
            .OrderBy(a => a.DayIndex)
            .ThenBy(a => a.StartMins)
            .ToList();
        var declined = appointments
            .Where(a => a.Status == AppointmentStatus.Declined)
            .OrderBy(a => a.DayIndex)
            .ThenBy(a => a.StartMins)
            .ToList();
        var sorted = active.Concat(declined).ToList();

        var nextUp = active.FirstOrDefault(a => a.Status == AppointmentStatus.Confirmed) ?? active.FirstOrDefault();

        var prepTipSet = new HashSet<string>(StringComparer.Ordinal);
        foreach (var a in active)
        {
            if (!string.IsNullOrEmpty(a.DeptCode) &&
                ClinicCatalogService.Departments.TryGetValue(a.DeptCode, out var dept))
            {
                prepTipSet.Add(dept.PrepInstruction);
            }
            if (prepTipSet.Count >= 3) break;
        }

        var prepTips = prepTipSet.Count > 0
            ? prepTipSet.ToList()
            : new List<string>
            {
                "Bring a valid ID and any relevant medical records.",
                "Check with your clinic for test-specific instructions.",
                "Arrive 15 minutes before your scheduled time.",
            };

        var shell = SessionHelper.BuildShell(user, _store, "home");
        var firstName = user.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "Patient";

        ViewData["Title"] = "Home — vacanTEE";
        ViewData["Shell"] = shell;

        return View("Index", new HomeIndexViewModel
        {
            Shell = shell,
            FirstName = firstName,
            TodayLabel = ClinicCatalogService.GetTodayLabel(),
            UpcomingCount = active.Count,
            ConfirmedCount = active.Count(a => a.Status == AppointmentStatus.Confirmed),
            PendingCount = active.Count(a => a.Status == AppointmentStatus.Pending),
            SortedUpcoming = sorted,
            NextUp = nextUp,
            CheckedInIds = _store.GetCheckedInIds(),
            PrepTips = prepTips,
        });
    }

    [HttpGet("/Home/Privacy")]
    public IActionResult Privacy()
    {
        var policy = SessionHelper.CreateDefaultPrivacyPolicy();
        ViewData["Title"] = policy.Title;
        return View("Privacy", policy);
    }

    [HttpGet("/Home/Error")]
    public IActionResult Error()
    {
        ViewData["Title"] = "Error";
        return View("Error", new ErrorViewModel
        {
            RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier,
        });
    }

    private static string ReportCase(string name, IReadOnlyList<ClinicSlot> slots, string[] depts, int arrivalMins)
    {
        var engine1 = new CombinatoricsEngine();
        var engine2 = new QueueRecurrenceEngine();
        var e1 = engine1.Run(slots, depts, arrivalMins);

        var sb = new StringBuilder();
        sb.Append($"\n{name}: {e1.Status} | depts [{string.Join(", ", depts)}] | arrival {ClinicMockData.FormatMinutesTo12Hour(arrivalMins)}\n");

        if (e1.Status == "ERROR")
        {
            sb.Append($"{e1.ErrorMessage}\n");
            return sb.ToString();
        }

        sb.Append($"FCP: {e1.FcpCalculation}\n");
        sb.Append($"Permutations: {e1.PermutationCalculation}\n");
        sb.Append($"Combinations: {e1.CombinationCalculation}\n");
        sb.Append($"Valid schedules: {e1.ValidCount}\n");
        foreach (var seq in e1.ValidSchedules)
        {
            sb.Append($"  {string.Join(" > ", seq.Select(s => s.SlotId))}\n");
        }

        var e2 = engine2.Run(e1, arrivalMins);
        sb.Append($"ENGINE 2: {e2.Status}\n");
        if (e2.Status == "ERROR")
        {
            sb.Append($"{e2.ErrorMessage}\n");
            return sb.ToString();
        }

        foreach (var step in e2.OptimalSchedule)
        {
            sb.Append($"{step.StepNumber}. {step.Slot.SlotId} {step.TimeRange} (w = {step.StepWaitMins}, W = {step.CumulativeWaitMins})\n");
        }
        sb.Append($"Total wait W_r: {e2.TotalWaitMins} mins\n");
        foreach (var line in e2.RecursiveTrace)
        {
            sb.Append($"  {line}\n");
        }
        if (e2.InductionCheck is not null)
        {
            sb.Append($"Closed form: {e2.InductionCheck.ClosedFormExplanation}\n");
            sb.Append($"Zero-delay check: {e2.InductionCheck.ZeroDelayExplanation}\n");
        }

        return sb.ToString();
    }

    [HttpGet("/Home/Test")]
    public IActionResult Test()
    {
        var slots = ClinicMockData.GetOpenSlots();
        var sb = new StringBuilder();

        sb.Append(ReportCase("TC-1", slots, ["LAB", "RAD", "CON"], 480));
        sb.Append(ReportCase("TC-2", slots, ["RAD", "CON"], 530));
        sb.Append(ReportCase("TC-3 (duplicate)", slots, ["LAB", "LAB"], 480));
        sb.Append(ReportCase("TC-4 (unknown)", slots, ["LAB", "XYZ"], 480));
        sb.Append(ReportCase("TC-5a (r = 0)", slots, [], 480));
        sb.Append(ReportCase("TC-5b (r > n, n = 0)", slots, ["LAB", "RAD", "CON"], 900));
        sb.Append(ReportCase("TC-5c (r > n, n = 1)", slots, ["LAB", "RAD", "CON"], 870));
        sb.Append(ReportCase("TC-6 (r = 1)", slots, ["CON"], 480));

        var sw = Stopwatch.StartNew();
        sb.Append(ReportCase("LARGE", slots, ["LAB", "ECG", "RAD", "PUL", "CON"], 480));
        sw.Stop();
        sb.Append($"Time: {sw.ElapsedMilliseconds} ms\n");

        sb.Append(ReportCase("ZERO-WAIT", slots, ["ECG", "CON"], 780));

        return Content(sb.ToString(), "text/plain; charset=utf-8");
    }
}
