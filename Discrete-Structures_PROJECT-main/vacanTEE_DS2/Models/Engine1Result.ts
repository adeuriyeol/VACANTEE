import type { ClinicSlot } from './ClinicSlot.ts';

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
