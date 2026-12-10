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
