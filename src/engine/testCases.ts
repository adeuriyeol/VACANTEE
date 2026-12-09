import {
  formatMinutesTo12Hour,
  getOpenSlots,
} from './clinicMockData.ts';
import { CombinatoricsEngine } from './combinatoricsEngine.ts';
import { QueueRecurrenceEngine } from './queueRecurrenceEngine.ts';
import type { TestCaseRun } from './types.ts';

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

const TEST_SPECS: TestSpec[] = [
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

export function runAllRepoTestCases(): TestCaseRun[] {
  const engine1 = new CombinatoricsEngine();
  const engine2 = new QueueRecurrenceEngine();
  const slots = getOpenSlots().filter((s) => (s.dayIndex ?? 0) === 0);

  return TEST_SPECS.map((spec) => {
    const e1 = engine1.run(slots, spec.requiredDepts, spec.arrivalMins);
    const e2 = engine2.run(e1, spec.arrivalMins);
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
      passed: spec.verify(e1, e2),
    };
  });
}
