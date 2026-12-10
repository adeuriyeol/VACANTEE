import type { ClinicSlot } from './ClinicSlot.ts';

export interface ScheduleStep {
  stepNumber: number;
  slot: ClinicSlot;
  deptName: string;
  timeRange: string;
  stepWaitMins: number;
  cumulativeWaitMins: number;
}
