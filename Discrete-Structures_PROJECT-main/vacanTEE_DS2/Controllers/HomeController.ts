import {
  DEPARTMENTS,
  formatMinutesTo12Hour,
  getBaselineOpenSlots,
} from '../Data/ClinicMockData.ts';
import { CombinatoricsEngine } from '../Engines/CombinatoricsEngine.ts';
import { QueueRecurrenceEngine } from '../Engines/QueueRecurrenceEngine.ts';
import type { Engine1Result } from '../Models/Engine1Result.ts';
import type { TestCaseRun } from '../Models/Engine2Result.ts';
import {
  createErrorViewModel,
  type ErrorViewModel,
} from '../Models/ErrorViewModel.ts';

export interface PrivacyPolicySection {
  title: string;
  body: string;
}

export interface PrivacyPolicyViewModel {
  title: string;
  subtitle: string;
  sections: PrivacyPolicySection[];
}

export interface HomeTestResponse {
  results: TestCaseRun[];
  plainTextReport: string;
  allPassed: boolean;
  total: number;
}

interface TestSpec {
  id: string;
  name: string;
  description: string;
  requiredDepts: string[];
  arrivalMins: number;
  expectedSummary: string;
  verify: (
    e1: ReturnType<CombinatoricsEngine['run']>,
    e2: ReturnType<QueueRecurrenceEngine['run']>,
  ) => boolean;
}

const REPO_TEST_SPECS: TestSpec[] = [
  {
    id: 'TC-1',
    name: 'Standard Morning Trio',
    description: 'Blood Lab, X-Ray, and OPD Consult arriving at 08:00 AM',
    requiredDepts: ['LAB', 'RAD', 'CON'],
    arrivalMins: 480,
    expectedSummary:
      '12 raw combinations, P(7, 3) = 210, 5 valid schedules; Engine 2 selects PGH-LAB-01 → PGH-RAD-01 → PGH-CON-01 (10 mins wait)',
    verify: (e1, e2) =>
      e1.status === 'SUCCESS' &&
      e1.fcpTotal === 12 &&
      e1.permutationTotal === 210 &&
      e1.validCount === 5 &&
      e2.status === 'SUCCESS' &&
      e2.totalWaitMins === 10 &&
      e2.optimalSchedule.map((s) => s.slot.slotId).join('>') ===
        'PGH-LAB-01>PGH-RAD-01>PGH-CON-01',
  },
  {
    id: 'TC-2',
    name: 'Mid-Morning Filter',
    description: 'Radiology X-Ray and OPD Consult arriving at 08:50 AM',
    requiredDepts: ['RAD', 'CON'],
    arrivalMins: 530,
    expectedSummary:
      'Early slots excluded; 2 raw combinations, P(3, 2) = 6, 1 valid schedule (PGH-RAD-02 → PGH-CON-03)',
    verify: (e1, e2) =>
      e1.status === 'SUCCESS' &&
      e1.fcpTotal === 2 &&
      e1.permutationTotal === 6 &&
      e1.validCount === 1 &&
      e2.status === 'SUCCESS' &&
      e2.optimalSchedule.map((s) => s.slot.slotId).join('>') ===
        'PGH-RAD-02>PGH-CON-03',
  },
  {
    id: 'TC-5a',
    name: 'Empty Procedure Guard (r = 0)',
    description: 'No procedures selected, arriving at 08:00 AM',
    requiredDepts: [],
    arrivalMins: 480,
    expectedSummary: 'ERROR: At least one procedure is required (r=0)',
    verify: (e1, e2) =>
      e1.status === 'ERROR' &&
      (e1.errorMessage?.includes('At least one procedure is required') ??
        false) &&
      e2.status === 'ERROR',
  },
  {
    id: 'TC-5b',
    name: 'Late Arrival Exceedance (r > n)',
    description: 'LAB, RAD, CON arriving at 03:00 PM (no open slots left)',
    requiredDepts: ['LAB', 'RAD', 'CON'],
    arrivalMins: 900,
    expectedSummary: 'ERROR: r cannot exceed n, where r is 3 and n is 0',
    verify: (e1, e2) =>
      e1.status === 'ERROR' &&
      (e1.errorMessage?.includes('r cannot exceed n') ?? false) &&
      e2.status === 'ERROR',
  },
  {
    id: 'LARGE',
    name: 'Full 5-Procedure Stress Test',
    description: 'LAB, ECG, RAD, PUL, CON arriving at 08:00 AM',
    requiredDepts: ['LAB', 'ECG', 'RAD', 'PUL', 'CON'],
    arrivalMins: 480,
    expectedSummary:
      '24 raw combinations, P(10, 5) = 30,240 generated, 0 valid sequences',
    verify: (e1, e2) =>
      e1.status === 'SUCCESS' &&
      e1.fcpTotal === 24 &&
      e1.permutationTotal === 30240 &&
      e1.validCount === 0 &&
      e2.status === 'ERROR',
  },
  {
    id: 'ZERO-WAIT',
    name: 'Contiguous Zero-Wait Afternoon',
    description: 'ECG and OPD Consult arriving at 01:00 PM',
    requiredDepts: ['ECG', 'CON'],
    arrivalMins: 780,
    expectedSummary:
      'Total wait 0 mins (PGH-CON-02 starts at 01:15 PM right when PGH-ECG-02 ends)',
    verify: (e1, e2) =>
      e1.status === 'SUCCESS' &&
      e2.status === 'SUCCESS' &&
      e2.totalWaitMins === 0 &&
      e2.optimalSchedule.map((s) => s.slot.slotId).join('>') ===
        'PGH-ECG-02>PGH-CON-02',
  },
];

/**
 * Port of vacanTEE_DS2/Controllers/HomeController.cs
 */
export class HomeController {
  public index() {
    return {
      title: 'vacanTEE — UP-PGH OPD Clinic Appointment Scheduler',
      departments: Object.values(DEPARTMENTS),
      baselineSlotCount: getBaselineOpenSlots().length,
    };
  }

  public privacy(): PrivacyPolicyViewModel {
    return {
      title: 'Privacy Policy',
      subtitle: 'UP-PGH Outpatient Department · vacanTEE Platform',
      sections: [
        {
          title: 'Local Session & Patient Records',
          body: 'Patient registration profiles, appointments, schedule change tickets, and approval notifications are stored locally in your browser session for rapid clinic coordination.',
        },
        {
          title: 'Doctor Attribution & Audit Trail',
          body: 'Schedule approvals and ticket decisions record the approving UP-PGH attending physician so patients receive verified status alerts.',
        },
        {
          title: 'Algorithmic Processing',
          body: 'All appointment combinations, recursive waiting times, and induction proofs are computed deterministically from clinic slot timetables without sharing personal identifiers externally.',
        },
      ],
    };
  }

  public error(requestId?: string | null, message?: string): ErrorViewModel {
    return createErrorViewModel(requestId, message);
  }

  public show(name: string, r: Engine1Result): string {
    let text = `\n${name}: ${r.status}\n`;
    if (r.status === 'ERROR') {
      return `${text}${r.errorMessage ?? ''}\n`;
    }
    text += `${r.fcpCalculation}\n${r.permutationCalculation}\n`;
    for (const seq of r.validSchedules) {
      text += `${seq.map((s) => s.slotId).join(' > ')}\n`;
    }
    return text;
  }

  public test(): HomeTestResponse {
    const engine1 = new CombinatoricsEngine();
    const engine2 = new QueueRecurrenceEngine();
    const slots = getBaselineOpenSlots();

    const results: TestCaseRun[] = REPO_TEST_SPECS.map((spec) => {
      const t0 = performance.now();
      const e1 = engine1.run(slots, spec.requiredDepts, spec.arrivalMins);
      const e2 = engine2.run(e1, spec.arrivalMins);
      const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
      return {
        id: spec.id,
        name: spec.name,
        description: spec.description,
        requiredDepts: spec.requiredDepts,
        arrivalMins: spec.arrivalMins,
        arrivalLabel: formatMinutesTo12Hour(spec.arrivalMins),
        expectedSummary: spec.expectedSummary,
        engine1: e1,
        engine2: e2,
        elapsedMs,
        passed: spec.verify(e1, e2),
      };
    });

    const byId = new Map(results.map((r) => [r.id, r]));
    const tc1 = byId.get('TC-1')!;
    const tc2 = byId.get('TC-2')!;
    const tc5a = byId.get('TC-5a')!;
    const tc5b = byId.get('TC-5b')!;
    const large = byId.get('LARGE')!;
    const zeroWait = byId.get('ZERO-WAIT')!;

    let output = '';
    output += this.show('TC-1', tc1.engine1);
    output += this.show('TC-2', tc2.engine1);
    output += this.show('TC-5a', tc5a.engine1);
    output += this.show('TC-5b', tc5b.engine1);
    output += `${this.show('LARGE', large.engine1)}Time: ${large.elapsedMs ?? 0} ms\n`;

    output += `\nENGINE 2: ${tc1.engine2.status}\n`;
    if (tc1.engine2.status === 'ERROR') {
      output += `${tc1.engine2.errorMessage}\n`;
    } else {
      for (const step of tc1.engine2.optimalSchedule) {
        output += `${step.stepNumber}. ${step.slot.slotId} ${step.timeRange} (W = ${step.cumulativeWaitMins})\n`;
      }
      output += `Total wait: ${tc1.engine2.totalWaitMins} mins\n`;
      for (const line of tc1.engine2.recursiveTrace) {
        output += `${line}\n`;
      }
    }

    output += `\nZERO-WAIT: ${zeroWait.engine2.status} | total ${zeroWait.engine2.totalWaitMins}\n`;

    return {
      results,
      plainTextReport: output.trimStart(),
      allPassed: results.every((r) => r.passed),
      total: results.length,
    };
  }
}

export const homeController = new HomeController();
