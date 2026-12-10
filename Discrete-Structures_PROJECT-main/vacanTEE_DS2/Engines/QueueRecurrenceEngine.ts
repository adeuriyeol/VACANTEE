import {
  formatMinutesTo12Hour,
  formatTimeRange,
  getDepartmentNames,
  getDurations,
} from '../Data/ClinicMockData.ts';
import type { ClinicSlot } from '../Models/ClinicSlot.ts';
import type { Engine1Result } from '../Models/Engine1Result.ts';
import type {
  Engine2Result,
  EvaluatedScheduleSummary,
  StructuralInductionProof,
} from '../Models/Engine2Result.ts';
import type { ScheduleStep } from '../Models/ScheduleStep.ts';

interface Evaluation {
  totalWait: number;
  finishMins: number;
  steps: ScheduleStep[];
  trace: string[];
}

/**
 * Engine 2: Recursive Wait-Time and Schedule Optimization Engine.
 * Ported from vacanTEE_DS2/Engines/QueueRecurrenceEngine.cs.
 */
export class QueueRecurrenceEngine {
  public computeRecursiveWait(
    sequence: ClinicSlot[],
    kIndex: number,
    arrivalMins: number,
    durations: Record<string, number>,
    steps: ScheduleStep[],
    trace: string[],
  ): number {
    if (kIndex < 0 || kIndex >= sequence.length) {
      throw new Error(
        `kIndex must be between 0 and ${sequence.length - 1}, got ${kIndex}.`,
      );
    }

    const current = sequence[kIndex];
    const currentDuration = durations[current.deptCode];
    if (currentDuration === undefined) {
      throw new Error(
        `No service duration is defined for department '${current.deptCode}'.`,
      );
    }

    const k = kIndex + 1;
    let wait: number;
    let stepWait: number;
    let formula: string;

    if (kIndex === 0) {
      stepWait = Math.max(0, current.startMins - arrivalMins);
      wait = stepWait;
      formula = `Step 1 (${current.deptCode}): W_1 = max(0, ${current.startMins} - ${arrivalMins}) = ${wait} mins`;
    } else {
      const previousWait = this.computeRecursiveWait(
        sequence,
        kIndex - 1,
        arrivalMins,
        durations,
        steps,
        trace,
      );
      const previous = sequence[kIndex - 1];
      const previousEnd = previous.startMins + durations[previous.deptCode];
      stepWait = Math.max(0, current.startMins - previousEnd);
      wait = previousWait + stepWait;
      formula = `Step ${k} (${current.deptCode}): W_${k} = ${previousWait} + max(0, ${current.startMins} - ${previousEnd}) = ${wait} mins`;
    }

    const deptNames = getDepartmentNames();
    steps.push({
      stepNumber: k,
      slot: current,
      deptName: deptNames[current.deptCode] ?? current.deptCode,
      timeRange: formatTimeRange(current.startMins, currentDuration),
      stepWaitMins: stepWait,
      cumulativeWaitMins: wait,
    });

    trace.push(formula);
    return wait;
  }

  public getInductionProofSummary(totalWaitMins: number): string {
    if (totalWaitMins < 0) {
      throw new Error('Total wait cannot be negative.');
    }

    if (totalWaitMins === 0) {
      return [
        'Theorem: If Start_1 = T_arrival and Start_(k+1) = Start_k + S_k for every step k >= 1, then W_k = 0 for all k >= 1.',
        'Base case (k = 1): W_1 = max(0, Start_1 - T_arrival) = max(0, 0) = 0.',
        'Inductive hypothesis: Assume W_k = 0 for some k >= 1.',
        'Inductive step: W_(k+1) = W_k + max(0, Start_(k+1) - (Start_k + S_k)) = 0 + max(0, 0) = 0, because slot k+1 starts immediately when step k ends.',
        'Conclusion: By Mathematical Induction, W_k = 0 for all k >= 1. Verified: zero-wait back-to-back itinerary.',
      ].join('\n');
    }

    return [
      'Claim: W_k >= W_(k-1) >= 0 for every step k > 1 (cumulative wait is monotonically non-decreasing).',
      'Base case (k = 1): W_1 = max(0, Start_1 - T_arrival) >= 0.',
      'Inductive hypothesis: Assume W_(k-1) >= 0 for some k > 1.',
      'Inductive step: W_k = W_(k-1) + max(0, Start_k - (Start_(k-1) + S_(k-1))). Since max(0, x) >= 0, W_k >= W_(k-1) >= 0.',
      `Conclusion: By Mathematical Induction, every transition gap adds non-negative delay. Minimum total wait across valid schedules is W_r = ${totalWaitMins} mins.`,
    ].join('\n');
  }

  public getStructuralInductionProof(
    steps: ScheduleStep[],
    arrivalMins: number,
  ): StructuralInductionProof {
    const first = steps[0];
    const last = steps[steps.length - 1];
    const totalWait = last?.cumulativeWaitMins ?? 0;
    const slotIds = steps.map((s) => s.slot.slotId).join(' → ');

    return {
      property:
        'For any recursively defined itinerary list L (Basis: [s_1]; Constructor: append(L, s_k)), L is non-overlapping and W(L) >= 0.',
      basisStep: first
        ? `Basis L_1 = [${first.slot.slotId}]: Start_1 (${first.slot.startMins}) >= T_arrival (${arrivalMins}), so W(L_1) = ${first.stepWaitMins} mins >= 0.`
        : 'Basis L_1 = [s_1]: Start_1 >= T_arrival implies W(L_1) >= 0.',
      inductiveHypothesis:
        'Inductive Hypothesis: Assume sub-schedule L_(k-1) constructed by k-1 appends is conflict-free with end time End(L_(k-1)) and cumulative wait W(L_(k-1)) >= 0.',
      structuralStep:
        steps.length > 1
          ? `Constructor step append(L_(k-1), s_k): Each added slot satisfies Start_k >= End(L_(k-1)), preserving conflict-freedom and yielding W(append(L_(k-1), s_k)) = W(L_(k-1)) + max(0, Start_k - End(L_(k-1))).`
          : 'Single-step schedule: no constructor append needed beyond Basis L_1.',
      conclusion: `By Structural Induction over finite schedule lists, [${slotIds}] is verified valid and conflict-free with W(L) = ${totalWait} mins.`,
    };
  }

  public run(
    engine1: Engine1Result,
    arrivalMins: number,
    durations?: Record<string, number>,
  ): Engine2Result {
    if (!engine1) {
      return this.error('Engine 1 result is missing.');
    }
    if (engine1.status === 'ERROR') {
      return this.error(`Engine 1 failed: ${engine1.errorMessage}`);
    }
    if (arrivalMins < 0 || arrivalMins >= 24 * 60) {
      return this.error(
        `Arrival time must be between 0 and 1439 minutes from midnight, but was ${arrivalMins}.`,
      );
    }
    if (!engine1.validSchedules || engine1.validSchedules.length === 0) {
      return this.error(
        'No valid schedules were found, so no wait time can be computed.',
      );
    }

    const durationMap = durations ?? getDurations();
    const evaluations: Evaluation[] = [];

    for (const schedule of engine1.validSchedules) {
      if (!schedule || schedule.length === 0) {
        return this.error('Engine 1 returned an empty schedule.');
      }

      const steps: ScheduleStep[] = [];
      const trace: string[] = [];
      let totalWait: number;

      try {
        totalWait = this.computeRecursiveWait(
          schedule,
          schedule.length - 1,
          arrivalMins,
          durationMap,
          steps,
          trace,
        );
      } catch (err) {
        return this.error(err instanceof Error ? err.message : String(err));
      }

      const last = schedule[schedule.length - 1];
      const finishMins = last.startMins + durationMap[last.deptCode];
      evaluations.push({ totalWait, finishMins, steps, trace });
    }

    const sorted = [...evaluations].sort((a, b) => {
      if (a.totalWait !== b.totalWait) return a.totalWait - b.totalWait;
      return a.finishMins - b.finishMins;
    });

    const best = sorted[0];

    const evaluatedSchedules: EvaluatedScheduleSummary[] = sorted.map(
      (ev, index) => ({
        rank: index + 1,
        isOptimal: index === 0,
        totalWaitMins: ev.totalWait,
        finishMins: ev.finishMins,
        finishLabel: formatMinutesTo12Hour(ev.finishMins),
        steps: ev.steps,
        recursiveTrace: ev.trace,
      }),
    );

    return {
      status: 'SUCCESS',
      errorMessage: '',
      optimalSchedule: best.steps,
      totalWaitMins: best.totalWait,
      recursiveTrace: best.trace,
      inductionProofSummary: this.getInductionProofSummary(best.totalWait),
      structuralInduction: this.getStructuralInductionProof(
        best.steps,
        arrivalMins,
      ),
      evaluatedSchedules,
    };
  }

  private error(message: string): Engine2Result {
    return {
      status: 'ERROR',
      errorMessage: message,
      optimalSchedule: [],
      totalWaitMins: 0,
      recursiveTrace: [],
      inductionProofSummary: '',
      structuralInduction: null,
      evaluatedSchedules: [],
    };
  }
}
