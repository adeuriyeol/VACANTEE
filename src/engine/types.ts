export interface DepartmentInfo {
  code: string;
  name: string;
  shortName: string;
  durationMins: number;
  prepInstruction: string;
}

export interface ClinicSlot {
  slotId: string;
  deptCode: string;
  deptName: string;
  doctorName: string;
  dayIndex?: number;
  startMins: number;
  durationMins: number;
  timeLabel: string;
  session: 'Morning OPD' | 'Afternoon OPD';
}

export interface Engine1Result {
  status: 'SUCCESS' | 'ERROR';
  errorMessage: string | null;
  fcpCalculation: string;
  fcpTotal: number;
  permutationCalculation: string;
  permutationTotal: number;
  combinationCalculation: string;
  combinationTotal: number;
  eligibleSlotCount: number;
  validCount: number;
  validSchedules: ClinicSlot[][];
  elapsedMs: number;
}

export interface ScheduleStep {
  stepNumber: number;
  slot: ClinicSlot;
  deptName: string;
  timeRange: string;
  stepWaitMins: number;
  cumulativeWaitMins: number;
}

export interface EvaluatedScheduleSummary {
  rank: number;
  isOptimal: boolean;
  totalWaitMins: number;
  finishMins: number;
  finishLabel: string;
  steps: ScheduleStep[];
  recursiveTrace: string[];
}

export interface StructuralInductionProof {
  property: string;
  basisStep: string;
  inductiveHypothesis: string;
  structuralStep: string;
  conclusion: string;
}

export interface Engine2Result {
  status: 'SUCCESS' | 'ERROR';
  errorMessage: string;
  optimalSchedule: ScheduleStep[];
  totalWaitMins: number;
  recursiveTrace: string[];
  inductionProofSummary: string;
  structuralInduction: StructuralInductionProof | null;
  evaluatedSchedules: EvaluatedScheduleSummary[];
}

export interface BestOrderResult {
  bestDepts: string[];
  engine1: Engine1Result;
  engine2: Engine2Result;
  testedOrdersCount: number;
}

export interface TestCaseRun {
  id: string;
  name: string;
  description: string;
  requiredDepts: string[];
  arrivalMins: number;
  arrivalLabel: string;
  expectedSummary: string;
  engine1: Engine1Result;
  engine2: Engine2Result;
  passed: boolean;
}
