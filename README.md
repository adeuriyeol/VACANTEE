# vacanTEE_DS2: Clinic Appointment Scheduler

Backend for a Discrete Structures 2 (DS2) group project. Given the procedures a patient needs (for example blood lab, X-ray, consultation) and the time the patient arrives, the backend finds every conflict-free ordering of clinic time slots and picks the one with the least waiting time.

**Team**
- Patrick Nathaniel Dimandal: Engine 2 (recursion and induction)
- Rohan Matthew Mulingbayan: Engine 1 (counting and permutations)

Built with C# on ASP.NET Core MVC, targeting **.NET 10**.

## DS2 concepts used

| Concept | Where it is applied |
|---|---|
| Fundamental Counting Principle | Engine 1: counts raw combinations across departments |
| Permutations P(n, r) | Engine 1: counts and generates ordered slot arrangements |
| Recursive definition | Engine 2: cumulative wait time W_k |
| Mathematical induction | Engine 2: induction explanation of the wait recurrence |

All results are computed live from the input. Nothing is hardcoded.

## Project structure

```
Controllers/HomeController.cs      Test() action that runs all test cases
Data/ClinicMockData.cs             Mock clinic dataset: departments, durations, open slots, time helpers
Engines/CombinatoricsEngine.cs     Engine 1
Engines/QueueRecurrenceEngine.cs   Engine 2
Models/ClinicSlot.cs               One open clinic slot
Models/Engine1Result.cs            Engine 1 output: n, r, FCP, P(n, r), C(n, r), valid schedules
Models/Engine2Result.cs            Engine 2 output: ranked schedules, W_r, trace, induction checks
Models/RankedSchedule.cs           One ranked schedule plus its closed-form / zero-delay verification
Models/ScheduleStep.cs             One step of a schedule (w_k and cumulative W_k)
Services/ScheduleCoordinatorService.cs   Runs both engines for the web UI and booking forms
```

All times are stored as integer **minutes from midnight** (480 = 08:00 AM), so overlap checks are plain integer arithmetic.

## Engine 1: Combinatorics (FCP, permutations, combinations)

`CombinatoricsEngine.Run(allSlots, requiredDepts, arrivalMins)` runs the whole pipeline:

1. **Input guards.** Each failure returns `Status = "ERROR"` with a clear message and never throws:
   - empty request (r = 0): "At least one procedure is required (r=0)."
   - unknown department codes (anything other than LAB, ECG, RAD, PUL, CON) or duplicate codes
   - arrival time outside 12:00 AM to 11:59 PM
   - r > n
2. **Filter** to slots in the required departments that start at or after arrival, which gives n usable slots.
3. **FCP** (`CountFcp`): multiplies the number of slots in each required department.
4. **P(n, r)** (`CountPermutations`): n x (n-1) x ... x (n-r+1), which is r terms. No full factorial is ever computed, so there is no overflow and no 0! special case.
5. **C(n, r)** (`CountCombinations`): P(n, r) / r!, a cross-check of P(n, r) (each unordered selection has r! orderings). Exposed as `Engine1Result.CombinationTotal` and `CombinationCalculation`.
6. **Generate** all ordered arrangements by backtracking (`GeneratePermutations`). A safety cap of 1,000,000 arrangements returns a clear error instead of exhausting memory.
7. **Feasibility filter** (`IsValid`) keeps a sequence only if:
   - the slot at position k belongs to the k-th required department,
   - the first slot starts at or after the patient's arrival,
   - each slot starts at or after the previous slot ends (no overlap).
8. Returns an `Engine1Result` with n, r, FCP, P(n, r), C(n, r), their explanation strings, and the list of valid schedules.

## Engine 2: Recursion and induction

`QueueRecurrenceEngine.Run(engine1Result, arrivalMins)` computes the cumulative wait W_k of every valid schedule recursively:

```
W_1 = max(0, Start_1 - T_arrival)
W_k = W_(k-1) + max(0, Start_k - (Start_(k-1) + S_(k-1)))
```

**Ranking.** Schedules are ordered by lowest total wait W_r, then earliest final finishing time, then slot-ID order (ordinal, element by element). The first one is the optimal schedule.

**Induction checks** (`VerifyInduction`), computed independently of the recurrence:

- Closed form: W_r = w_1 + ... + w_r, where w_1 = max(0, Start_1 - T_arrival) and w_k = max(0, Start_k - End_(k-1)). The engine confirms this sum equals the recursive W_r.
- Zero-delay theorem: W_r = 0 exactly when the schedule is strictly contiguous (Start_1 = T_arrival and Start_k = End_(k-1) for every k). The engine confirms both directions.

The result carries a step-by-step trace and the induction explanation for the UI.

## Running it

1. Open the solution in Visual Studio (or run `dotnet run` in the project folder).
2. Start the app and browse to `/Home/Test`.

The page runs every test case and prints the results as plain text.

## Test cases

All values below come from the mock slots in `ClinicMockData.cs` and are checked by `/Queue/VerificationTests` and `/Home/Test`.

| Case | Input | Expected |
|---|---|---|
| TC-1 | LAB, RAD, CON, arrival 08:00 AM | 12 raw, P(7,3) = 210, C(7,3) = 35, 5 valid; Engine 2 picks LAB-01, RAD-01, CON-01 with total wait 10 |
| TC-2 | RAD, CON, arrival 08:50 AM | Early slots excluded; 2 raw, P(3,2) = 6, C(3,2) = 3, 1 valid (RAD-02, CON-03), total wait 320 |
| TC-3 | LAB, LAB | `ERROR`: Duplicate department code(s): LAB |
| TC-4 | LAB, XYZ | `ERROR`: Unknown department code(s): XYZ |
| TC-5a | empty selection (r = 0) | `ERROR`: at least one procedure is required |
| TC-5b | LAB, RAD, CON, arrival 03:00 PM | `ERROR`: r cannot exceed n (r = 3, n = 0) |
| TC-5c | LAB, RAD, CON, arrival 02:30 PM | `ERROR`: r cannot exceed n (r = 3, n = 1) |
| TC-6 | CON, arrival 08:00 AM | r = 1: 3 raw, P(3,1) = 3, C(3,1) = 3, 3 valid; picks CON-01, total wait 45 |
| Large | LAB, ECG, RAD, PUL, CON, arrival 08:00 AM | 24 raw, P(10,5) = 30,240 generated, C(10,5) = 252, 0 valid (no schedule fits that order) |
| Zero wait | ECG, CON, arrival 01:00 PM | picks ECG-02, CON-02, total wait 0 |

### Documentation examples

**1. Optimal zero-delay schedule: ECG + CON, arrival 01:00 PM (780)**

- n = 3 (PGH-ECG-02, PGH-CON-02, PGH-CON-03), r = 2
- FCP: `1 (ECG) x 2 (CON) = 2 raw combinations`
- `P(3, 2) = 3! / (3 - 2)! = 3 x 2 = 6`, `C(3, 2) = P(3, 2) / 2! = 6 / 2 = 3`
- Valid schedules: 2
- Rank 1: PGH-ECG-02 (01:00 PM - 01:15 PM) then PGH-CON-02 (01:15 PM - 01:45 PM), finishing 01:45 PM
- Trace: `W_1 = max(0, 780 - 780) = 0`, then `W_2 = 0 + max(0, 795 - 795) = 0`
- w_k = [0, 0], W_r = 0. Closed form `0 + 0 = 0` verified. Strictly contiguous, so the zero-delay theorem is verified.
- Rank 2: PGH-ECG-02 then PGH-CON-03, W_r = 75, finishing 03:00 PM.

**2. Schedule with idle wait gaps: LAB + RAD + CON, arrival 08:00 AM (480)**

- n = 7, r = 3
- FCP: `2 (LAB) x 2 (RAD) x 3 (CON) = 12 raw combinations`
- `P(7, 3) = 7! / (7 - 3)! = 7 x 6 x 5 = 210`, `C(7, 3) = P(7, 3) / 3! = 210 / 6 = 35`
- Valid schedules: 5
- Rank 1: PGH-LAB-01 (08:00 AM - 08:15 AM), PGH-RAD-01 (08:20 AM - 08:40 AM), PGH-CON-01 (08:45 AM - 09:15 AM)
- Trace: `W_1 = max(0, 480 - 480) = 0`, `W_2 = 0 + max(0, 500 - 495) = 5`, `W_3 = 5 + max(0, 525 - 520) = 10`
- w_k = [0, 5, 5], W_r = 10. Closed form `0 + 5 + 5 = 10` verified. Idle gaps at steps 2 and 3, so the schedule is not contiguous.
- Runner-up waits: 280 (LAB-01, RAD-01, CON-02), then three schedules tied at 355 that finish at 03:00 PM and are ordered by slot ID.

**3. Invalid r > n: LAB + RAD + CON, arrival 02:30 PM (870)**

- Only PGH-CON-03 starts at or after 02:30 PM, so n = 1 and r = 3.
- Engine 1 returns `ERROR`: `r cannot exceed n, where r is 3 and n is 1. You selected 3 procedures but only 1 open slot remains in those departments at or after 02:30 PM; choose fewer procedures or an earlier arrival time.`
- No schedule, FCP, or wait time is produced.

## Known limitations

- Engine 1 generates every P(n, r) arrangement and then filters, which is brute force. It is fast at clinic scale (about 10 ms for P(10, 5)) but grows quickly for large n. A faster version would prune invalid branches inside the backtracking.
- The department list and durations are mock data in `ClinicMockData.cs`, not a real clinic database.
