using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;
using vacanTEE_DS2.Models;
using vacanTEE_DS2.Engines;
using vacanTEE_DS2.Data;
using vacanTEE_DS2.Services;
using vacanTEE_DS2.ViewModels;

namespace vacanTEE_DS2.Controllers
{
    public class HomeController : Controller
    {
        private readonly ClinicStateStore _store;

        public HomeController(ClinicStateStore store)
        {
            _store = store;
        }

        public IActionResult Index()
        {
            var user = SessionAuthHelper.GetCurrentUser(HttpContext.Session);
            if (user is null)
            {
                return RedirectToAction("Login", "Account");
            }

            if (user.Role == "Admin")
            {
                return RedirectToAction("Index", "Admin", new { section = "overview" });
            }

            // Only this patient's records. Active visits drive the counters and the "Up next" card;
            // declined visits stay listed (red) so the patient sees the decision, but never count as upcoming.
            var appointments = _store.GetAppointmentsForUser(user);
            var active = appointments
                .Where(a => a.IsActive)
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

            var prepTips = active
                .Where(a => !string.IsNullOrEmpty(a.DeptCode) && ClinicCatalogService.Departments.ContainsKey(a.DeptCode!))
                .Select(a => ClinicCatalogService.Departments[a.DeptCode!].PrepInstruction)
                .Distinct()
                .Take(3)
                .ToList();

            if (prepTips.Count == 0)
            {
                prepTips =
                [
                    "Bring a valid ID and any relevant medical records.",
                    "Check with your clinic for test-specific instructions.",
                    "Arrive 15 minutes before your scheduled time."
                ];
            }

            var vm = new HomeViewModel
            {
                Shell = SessionAuthHelper.BuildShell(user, _store, "home"),
                FirstName = user.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "Patient",
                UpcomingCount = active.Count,
                ConfirmedCount = active.Count(a => a.Status == AppointmentStatus.Confirmed),
                PendingCount = active.Count(a => a.Status == AppointmentStatus.Pending),
                SortedUpcoming = sorted,
                NextUp = nextUp,
                CheckedInIds = _store.GetCheckedInIds(),
                PrepTips = prepTips
            };

            return View(vm);
        }

        public IActionResult Privacy()
        {
            return View(PrivacyPolicyViewModel.CreateDefault());
        }

        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }

        public IActionResult Test()
        {
            var slots = ClinicMockData.GetOpenSlots();
            var output = new System.Text.StringBuilder();

            output.Append(Report("TC-1", slots, ["LAB", "RAD", "CON"], 480));
            output.Append(Report("TC-2", slots, ["RAD", "CON"], 530));
            output.Append(Report("TC-3 (duplicate)", slots, ["LAB", "LAB"], 480));
            output.Append(Report("TC-4 (unknown)", slots, ["LAB", "XYZ"], 480));
            output.Append(Report("TC-5a (r = 0)", slots, [], 480));
            output.Append(Report("TC-5b (r > n, n = 0)", slots, ["LAB", "RAD", "CON"], 900));
            output.Append(Report("TC-5c (r > n, n = 1)", slots, ["LAB", "RAD", "CON"], 870));
            output.Append(Report("TC-6 (r = 1)", slots, ["CON"], 480));

            var timer = Stopwatch.StartNew();
            output.Append(Report("LARGE", slots, ["LAB", "ECG", "RAD", "PUL", "CON"], 480));
            timer.Stop();
            output.Append("Time: " + timer.ElapsedMilliseconds + " ms\n");

            output.Append(Report("ZERO-WAIT", slots, ["ECG", "CON"], 780));

            return Content(output.ToString());
        }

        /// <summary>Runs Engine 1 and Engine 2 live for one case and prints every quantitative output.</summary>
        private static string Report(string name, List<ClinicSlot> slots, List<string> depts, int arrivalMins)
        {
            var engine1 = new CombinatoricsEngine();
            var engine2 = new QueueRecurrenceEngine();
            var e1 = engine1.Run(slots, depts, arrivalMins);

            var text = new System.Text.StringBuilder();
            text.Append("\n" + name + ": " + e1.Status
                + " | depts [" + string.Join(", ", depts) + "] | arrival " + ClinicMockData.FormatMinutesTo12Hour(arrivalMins) + "\n");

            if (e1.Status == "ERROR")
            {
                text.Append(e1.ErrorMessage + "\n");
                return text.ToString();
            }

            text.Append("FCP: " + e1.FcpCalculation + "\n");
            text.Append("Permutations: " + e1.PermutationCalculation + "\n");
            text.Append("Combinations: " + e1.CombinationCalculation + "\n");
            text.Append("Valid schedules: " + e1.ValidCount + "\n");
            foreach (var seq in e1.ValidSchedules)
                text.Append("  " + string.Join(" > ", seq.Select(s => s.SlotId)) + "\n");

            var e2 = engine2.Run(e1, arrivalMins);
            text.Append("ENGINE 2: " + e2.Status + "\n");
            if (e2.Status == "ERROR")
            {
                text.Append(e2.ErrorMessage + "\n");
                return text.ToString();
            }

            foreach (var step in e2.OptimalSchedule)
                text.Append(step.StepNumber + ". " + step.Slot.SlotId + " " + step.TimeRange
                    + " (w = " + step.StepWaitMins + ", W = " + step.CumulativeWaitMins + ")\n");
            text.Append("Total wait W_r: " + e2.TotalWaitMins + " mins\n");
            foreach (var line in e2.RecursiveTrace)
                text.Append("  " + line + "\n");
            if (e2.InductionCheck is not null)
            {
                text.Append("Closed form: " + e2.InductionCheck.ClosedFormExplanation + "\n");
                text.Append("Zero-delay check: " + e2.InductionCheck.ZeroDelayExplanation + "\n");
            }

            return text.ToString();
        }
    }
}
