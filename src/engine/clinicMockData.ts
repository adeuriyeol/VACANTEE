import type { ClinicSlot, DepartmentInfo } from './types.ts';

export const DEPARTMENTS: Record<string, DepartmentInfo> = {
  LAB: {
    code: 'LAB',
    name: 'Central Laboratories – Phlebotomist',
    shortName: 'Blood Lab',
    durationMins: 15,
    prepInstruction: 'Fast for 8–10 hours prior to blood extraction; water is allowed.',
  },
  ECG: {
    code: 'ECG',
    name: 'Dept. of Medicine – OPD ECG Unit',
    shortName: 'OPD ECG',
    durationMins: 15,
    prepInstruction: 'Avoid caffeine and heavy exercise 2 hours before your ECG.',
  },
  RAD: {
    code: 'RAD',
    name: 'Dept. of Radiology – Outpatient X-Ray',
    shortName: 'Radiology X-Ray',
    durationMins: 20,
    prepInstruction: 'Remove metallic jewelry or accessories prior to imaging.',
  },
  PUL: {
    code: 'PUL',
    name: 'Dept. of Medicine – Pulmonary (OPD Spirometry)',
    shortName: 'Pulmonary',
    durationMins: 25,
    prepInstruction: 'Avoid short-acting inhalers 4 hours before spirometry unless needed.',
  },
  CON: {
    code: 'CON',
    name: 'Dept. of Family & Community Medicine – OPD Consult',
    shortName: 'OPD Consult',
    durationMins: 30,
    prepInstruction: 'Bring a valid ID, referral slip, and any recent laboratory results.',
  },
};

export function getDurations(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const [key, dept] of Object.entries(DEPARTMENTS)) {
    map[key] = dept.durationMins;
  }
  return map;
}

export function getDepartmentNames(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [key, dept] of Object.entries(DEPARTMENTS)) {
    map[key] = dept.name;
  }
  return map;
}

export function formatMinutesTo12Hour(totalMins: number): string {
  if (totalMins < 0) return 'Invalid Time';
  const hours24 = Math.floor(totalMins / 60) % 24;
  const mins = totalMins % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatTimeRange(startMins: number, durationMins: number): string {
  const start = formatMinutesTo12Hour(startMins);
  const end = formatMinutesTo12Hour(startMins + durationMins);
  return `${start} - ${end}`;
}

export function parseTimeInputToMinutes(hhMm: string): number {
  if (!hhMm || !hhMm.trim()) return -1;
  const parts = hhMm.split(':');
  if (parts.length !== 2) return -1;
  const hours = Number.parseInt(parts[0], 10);
  const mins = Number.parseInt(parts[1], 10);
  if (Number.isNaN(hours) || Number.isNaN(mins)) return -1;
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return -1;
  return hours * 60 + mins;
}

export function minutesToTimeInput(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export interface ClinicDoctorInfo {
  name: string;
  deptCode: string;
  specialty: string;
}

export const CLINIC_DOCTORS: ClinicDoctorInfo[] = [
  { name: 'Adriel Pajaron', deptCode: 'RAD', specialty: 'Diagnostic Radiology' },
  { name: 'Lee Bbag', deptCode: 'RAD', specialty: 'Musculoskeletal Imaging' },
  { name: 'Rohan Mulingbayan', deptCode: 'ECG', specialty: 'Non-Invasive Cardiology' },
  { name: 'Billy Josh Litana', deptCode: 'PUL', specialty: 'Pulmonary Medicine' },
  { name: 'Patrick Dimandal', deptCode: 'CON', specialty: 'Family & Community Medicine' },
  { name: 'Nathaniel Batumbakal', deptCode: 'LAB', specialty: 'Clinical Pathology' },
  { name: 'Lovely Rose Tuazon', deptCode: 'CON', specialty: 'Internal Medicine OPD' },
  { name: 'Aiuna dela Cruz', deptCode: 'LAB', specialty: 'Hematology & Lab' },
];

const RAW_SLOTS: Array<{
  id: string;
  dept: string;
  doctorName: string;
  dayIndex: number;
  startMins: number;
}> = [
  // Mon, Nov 23 (dayIndex: 0) — Repo baseline schedule
  { id: 'PGH-LAB-01', dept: 'LAB', doctorName: 'Nathaniel Batumbakal', dayIndex: 0, startMins: 480 }, // 08:00 AM
  { id: 'PGH-RAD-01', dept: 'RAD', doctorName: 'Adriel Pajaron', dayIndex: 0, startMins: 500 },       // 08:20 AM
  { id: 'PGH-CON-01', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 0, startMins: 525 },     // 08:45 AM
  { id: 'PGH-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 0, startMins: 540 },    // 09:00 AM
  { id: 'PGH-LAB-02', dept: 'LAB', doctorName: 'Aiuna dela Cruz', dayIndex: 0, startMins: 570 },      // 09:30 AM
  { id: 'PGH-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 0, startMins: 600 },    // 10:00 AM
  { id: 'PGH-ECG-02', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 0, startMins: 780 },    // 01:00 PM
  { id: 'PGH-CON-02', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 0, startMins: 795 },     // 01:15 PM
  { id: 'PGH-RAD-02', dept: 'RAD', doctorName: 'Lee Bbag', dayIndex: 0, startMins: 840 },             // 02:00 PM
  { id: 'PGH-CON-03', dept: 'CON', doctorName: 'Lovely Rose Tuazon', dayIndex: 0, startMins: 870 },   // 02:30 PM

  // Tue, Nov 24 (dayIndex: 1)
  { id: 'PGH-TUE-LAB-01', dept: 'LAB', doctorName: 'Aiuna dela Cruz', dayIndex: 1, startMins: 495 },      // 08:15 AM
  { id: 'PGH-TUE-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 1, startMins: 525 },    // 08:45 AM
  { id: 'PGH-TUE-RAD-01', dept: 'RAD', doctorName: 'Lee Bbag', dayIndex: 1, startMins: 540 },             // 09:00 AM
  { id: 'PGH-TUE-CON-01', dept: 'CON', doctorName: 'Lovely Rose Tuazon', dayIndex: 1, startMins: 570 },   // 09:30 AM
  { id: 'PGH-TUE-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 1, startMins: 615 },    // 10:15 AM
  { id: 'PGH-TUE-LAB-02', dept: 'LAB', doctorName: 'Nathaniel Batumbakal', dayIndex: 1, startMins: 780 }, // 01:00 PM
  { id: 'PGH-TUE-RAD-02', dept: 'RAD', doctorName: 'Adriel Pajaron', dayIndex: 1, startMins: 800 },       // 01:20 PM
  { id: 'PGH-TUE-CON-02', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 1, startMins: 840 },     // 02:00 PM

  // Wed, Nov 25 (dayIndex: 2)
  { id: 'PGH-WED-CON-01', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 2, startMins: 480 },     // 08:00 AM
  { id: 'PGH-WED-LAB-01', dept: 'LAB', doctorName: 'Nathaniel Batumbakal', dayIndex: 2, startMins: 510 }, // 08:30 AM
  { id: 'PGH-WED-RAD-01', dept: 'RAD', doctorName: 'Adriel Pajaron', dayIndex: 2, startMins: 555 },       // 09:15 AM
  { id: 'PGH-WED-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 2, startMins: 630 },    // 10:30 AM
  { id: 'PGH-WED-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 2, startMins: 810 },    // 01:30 PM
  { id: 'PGH-WED-CON-02', dept: 'CON', doctorName: 'Lovely Rose Tuazon', dayIndex: 2, startMins: 855 },   // 02:15 PM

  // Thu, Nov 26 (dayIndex: 3)
  { id: 'PGH-THU-LAB-01', dept: 'LAB', doctorName: 'Aiuna dela Cruz', dayIndex: 3, startMins: 510 },      // 08:30 AM
  { id: 'PGH-THU-RAD-01', dept: 'RAD', doctorName: 'Lee Bbag', dayIndex: 3, startMins: 540 },             // 09:00 AM
  { id: 'PGH-THU-CON-01', dept: 'CON', doctorName: 'Lovely Rose Tuazon', dayIndex: 3, startMins: 570 },   // 09:30 AM
  { id: 'PGH-THU-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 3, startMins: 660 },    // 11:00 AM
  { id: 'PGH-THU-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 3, startMins: 780 },    // 01:00 PM
  { id: 'PGH-THU-CON-02', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 3, startMins: 825 },     // 01:45 PM

  // Fri, Nov 27 (dayIndex: 4)
  { id: 'PGH-FRI-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 4, startMins: 480 },    // 08:00 AM
  { id: 'PGH-FRI-LAB-01', dept: 'LAB', doctorName: 'Nathaniel Batumbakal', dayIndex: 4, startMins: 500 }, // 08:20 AM
  { id: 'PGH-FRI-CON-01', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 4, startMins: 525 },     // 08:45 AM
  { id: 'PGH-FRI-RAD-01', dept: 'RAD', doctorName: 'Adriel Pajaron', dayIndex: 4, startMins: 600 },       // 10:00 AM
  { id: 'PGH-FRI-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 4, startMins: 810 },    // 01:30 PM
  { id: 'PGH-FRI-LAB-02', dept: 'LAB', doctorName: 'Aiuna dela Cruz', dayIndex: 4, startMins: 855 },      // 02:15 PM

  // Sat, Nov 28 (dayIndex: 5)
  { id: 'PGH-SAT-LAB-01', dept: 'LAB', doctorName: 'Aiuna dela Cruz', dayIndex: 5, startMins: 480 },      // 08:00 AM
  { id: 'PGH-SAT-RAD-01', dept: 'RAD', doctorName: 'Lee Bbag', dayIndex: 5, startMins: 510 },             // 08:30 AM
  { id: 'PGH-SAT-CON-01', dept: 'CON', doctorName: 'Lovely Rose Tuazon', dayIndex: 5, startMins: 540 },   // 09:00 AM
  { id: 'PGH-SAT-ECG-01', dept: 'ECG', doctorName: 'Rohan Mulingbayan', dayIndex: 5, startMins: 600 },    // 10:00 AM
  { id: 'PGH-SAT-CON-02', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 5, startMins: 780 },     // 01:00 PM

  // Sun, Nov 29 (dayIndex: 6)
  { id: 'PGH-SUN-LAB-01', dept: 'LAB', doctorName: 'Nathaniel Batumbakal', dayIndex: 6, startMins: 510 }, // 08:30 AM
  { id: 'PGH-SUN-CON-01', dept: 'CON', doctorName: 'Patrick Dimandal', dayIndex: 6, startMins: 540 },     // 09:00 AM
  { id: 'PGH-SUN-RAD-01', dept: 'RAD', doctorName: 'Adriel Pajaron', dayIndex: 6, startMins: 600 },       // 10:00 AM
  { id: 'PGH-SUN-PUL-01', dept: 'PUL', doctorName: 'Billy Josh Litana', dayIndex: 6, startMins: 660 },    // 11:00 AM
];

export function getOpenSlots(): ClinicSlot[] {
  return RAW_SLOTS.map((item) => {
    const deptInfo = DEPARTMENTS[item.dept];
    return {
      slotId: item.id,
      deptCode: item.dept,
      deptName: deptInfo.name,
      doctorName: item.doctorName,
      dayIndex: item.dayIndex,
      startMins: item.startMins,
      durationMins: deptInfo.durationMins,
      timeLabel: formatMinutesTo12Hour(item.startMins),
      session: item.startMins < 720 ? 'Morning OPD' : 'Afternoon OPD',
    };
  });
}
