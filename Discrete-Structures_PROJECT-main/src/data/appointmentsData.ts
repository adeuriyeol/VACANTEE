export interface AuthUser {
  name: string;
  email: string;
  role: 'Patient' | 'Admin';
  doctorName?: string;
}

export interface RegisteredPatientAccount {
  name: string;
  email: string;
  password?: string;
  createdAt: string;
}

export interface ClinicNotification {
  id: string;
  title: string;
  message: string;
  approvedBy: string;
  patientName?: string;
  appointmentTitle?: string;
  timestamp: string;
  read: boolean;
  kind: 'approved' | 'ticket_approved' | 'ticket_declined';
}

export interface PatientAppointment {
  id: string;
  patientName: string;
  title: string;
  deptCode?: string;
  personInCharge: string;
  durationMins: number;
  dateLabel: string;
  monthShort: string;
  dayNum: string;
  dayIndex: number;
  startMins: number;
  timeLabel: string;
  status: 'Confirmed' | 'Pending';
  approvedBy?: string;
  slotId?: string;
  waitMins?: number;
}

export interface ScheduleTicket {
  id: string;
  appointmentId: string;
  appointmentTitle: string;
  patientName: string;
  requestType: 'Reschedule' | 'Cancel';
  currentDateTime: string;
  requestedDayIndex?: number;
  requestedStartMins?: number;
  requestedSlotId?: string;
  requestedSummary: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Declined';
  approvedBy?: string;
  adminNote?: string;
  createdAt: string;
  automated?: boolean;
}

export interface QueueState {
  nowServing: number;
  totalIssued: number;
  autoAdvanceEnabled: boolean;
  intervalSeconds: number;
  autoApproveTickets: boolean;
  lastUpdatedLabel: string;
}

export const INITIAL_APPOINTMENTS: PatientAppointment[] = [];

export const INITIAL_TICKETS: ScheduleTicket[] = [];

export const INITIAL_QUEUE_STATE: QueueState = {
  nowServing: 0,
  totalIssued: 0,
  autoAdvanceEnabled: false,
  intervalSeconds: 5,
  autoApproveTickets: false,
  lastUpdatedLabel: 'Idle',
};

export const WEEK_DAYS = [
  { index: 0, short: 'Mon', day: '23', full: 'Monday, Nov 23', shortDate: 'Mon, Nov 23', fullDate: 'November 23, 2026' },
  { index: 1, short: 'Tue', day: '24', full: 'Tuesday, Nov 24', shortDate: 'Tue, Nov 24', fullDate: 'November 24, 2026' },
  { index: 2, short: 'Wed', day: '25', full: 'Wednesday, Nov 25', shortDate: 'Wed, Nov 25', fullDate: 'November 25, 2026' },
  { index: 3, short: 'Thu', day: '26', full: 'Thursday, Nov 26', shortDate: 'Thu, Nov 26', fullDate: 'November 26, 2026' },
  { index: 4, short: 'Fri', day: '27', full: 'Friday, Nov 27', shortDate: 'Fri, Nov 27', fullDate: 'November 27, 2026' },
  { index: 5, short: 'Sat', day: '28', full: 'Saturday, Nov 28', shortDate: 'Sat, Nov 28', fullDate: 'November 28, 2026' },
  { index: 6, short: 'Sun', day: '29', full: 'Sunday, Nov 29', shortDate: 'Sun, Nov 29', fullDate: 'November 29, 2026' },
];

export const DEPT_DOCTORS: Record<string, string> = {
  LAB: 'Nathaniel Batumbakal',
  ECG: 'Rohan Mulingbayan',
  RAD: 'Adriel Pajaron',
  PUL: 'Billy Josh Litana',
  CON: 'Patrick Dimandal',
};
