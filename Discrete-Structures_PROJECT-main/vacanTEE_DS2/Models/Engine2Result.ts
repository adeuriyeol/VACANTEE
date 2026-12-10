import type { Engine1Result } from './Engine1Result.ts';
import type { ScheduleStep } from './ScheduleStep.ts';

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
  elapsedMs?: number;
  passed: boolean;
}
