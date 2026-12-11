import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Edit3,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Ticket,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  CLINIC_DOCTORS,
  DEPARTMENTS,
  formatMinutesTo12Hour,
  formatTimeRange,
  parseTimeInputToMinutes,
} from '../engine/clinicMockData';
import type { ClinicSlot } from '../engine/types';
import {
  WEEK_DAYS,
  type PatientAppointment,
  type QueueState,
  type ScheduleTicket,
} from '../data/appointmentsData';

export type AdminSection = 'overview' | 'tickets' | 'queue' | 'slots';

interface AdminViewProps {
  section: AdminSection;
  activeDoctorName: string;
  onSwitchActiveDoctor: (doctorName: string) => void;
  appointments: PatientAppointment[];
  tickets: ScheduleTicket[];
  queueState: QueueState;
  checkedInIds: Set<string>;
  allSlots: ClinicSlot[];
  disabledSlotIds: Set<string>;
  onApproveAppointment: (id: string) => void;
  onApproveAllPending: () => void;
  onApproveTicket: (
    ticketId: string,
    overrideDayIndex?: number,
    overrideSlotId?: string,
    adminNote?: string,
  ) => void;
  onDeclineTicket: (ticketId: string, adminNote?: string) => void;
  onRunAutoApprovalBatch: () => number;
  onToggleAutoApproveTickets: () => void;
  onUpdateQueueState: (patch: Partial<QueueState>) => void;
  onAdvanceQueue: () => void;
  onResetQueue: () => void;
  onAutoCheckInAll: () => void;
  onToggleSlot: (slotId: string) => void;
  onAddCustomSlot: (slot: ClinicSlot) => void;
  onResetSlots: () => void;
  onResetSystem?: () => void;
}

const SPRING = {
  type: 'spring' as const,
  stiffness: 350,
  damping: 30,
};

export const AdminView: React.FC<AdminViewProps> = ({
  section,
  activeDoctorName,
  onSwitchActiveDoctor,
  appointments,
  tickets,
  queueState,
  checkedInIds,
  allSlots,
  disabledSlotIds,
  onApproveAppointment,
  onApproveAllPending,
  onApproveTicket,
  onDeclineTicket,
  onRunAutoApprovalBatch,
  onToggleAutoApproveTickets,
  onUpdateQueueState,
  onAdvanceQueue,
  onResetQueue,
  onAutoCheckInAll,
  onToggleSlot,
  onAddCustomSlot,
  onResetSlots,
  onResetSystem,
}) => {
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [overrideDayIdx, setOverrideDayIdx] = useState<number>(0);
  const [overrideSlotId, setOverrideSlotId] = useState<string>('');
  const [adminNoteInput, setAdminNoteInput] = useState<string>('');
  const [batchMessage, setBatchMessage] = useState<string | null>(null);

  const [newDept, setNewDept] = useState<string>('LAB');
  const [newDoctor, setNewDoctor] = useState<string>('Nathaniel Batumbakal');
  const [newDayIndex, setNewDayIndex] = useState<number>(0);
  const [newTime, setNewTime] = useState<string>('10:30');
  const [slotDayFilter, setSlotDayFilter] = useState<number | 'ALL'>(0);
  const [slotFormMsg, setSlotFormMsg] = useState<string | null>(null);

  const pendingAppointments = appointments.filter((a) => a.status === 'Pending');
  const approvedAppointments = appointments.filter(
    (a) => a.status === 'Confirmed',
  );
  const pendingTickets = tickets.filter((t) => t.status === 'Pending');

  const openSlots = allSlots.filter((s) => !disabledSlotIds.has(s.slotId));

  const startEditingTicket = (tkt: ScheduleTicket) => {
    setEditingTicketId(tkt.id);
    setOverrideDayIdx(tkt.requestedDayIndex ?? 0);
    setOverrideSlotId(tkt.requestedSlotId ?? openSlots[0]?.slotId ?? '');
    setAdminNoteInput(`Adjusted and approved by Dr. ${activeDoctorName}.`);
  };

  const handleBatchRun = () => {
    const count = onRunAutoApprovalBatch();
    setBatchMessage(
      count > 0
        ? `Automated approval processed ${count} valid ${count === 1 ? 'ticket' : 'tickets'} without slot conflicts.`
        : 'No pending tickets qualified for automated approval.',
    );
  };

  const handleAddSlotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const startMins = parseTimeInputToMinutes(newTime);
    if (startMins < 0) {
      setSlotFormMsg('Enter a valid HH:MM time.');
      return;
    }
    const dept = DEPARTMENTS[newDept];
    if (!dept) return;
    if (
      allSlots.some(
        (s) =>
          (s.dayIndex ?? 0) === newDayIndex &&
          s.deptCode === newDept &&
          s.startMins === startMins,
      )
    ) {
      const dayShort = WEEK_DAYS[newDayIndex]?.shortDate ?? 'selected day';
      setSlotFormMsg(
        `A ${newDept} slot at ${formatMinutesTo12Hour(startMins)} on ${dayShort} already exists.`,
      );
      return;
    }
    const dayTag = (WEEK_DAYS[newDayIndex]?.short ?? 'DAY').toUpperCase();
    const count = allSlots.filter(
      (s) => (s.dayIndex ?? 0) === newDayIndex && s.deptCode === newDept,
    ).length;
    const slotId = `PGH-${dayTag}-${newDept}-${String(count + 1).padStart(2, '0')}`;
    const fallbackDoc =
      CLINIC_DOCTORS.find((d) => d.deptCode === newDept)?.name ??
      'Patrick Dimandal';
    onAddCustomSlot({
      slotId,
      deptCode: newDept,
      deptName: dept.name,
      doctorName: newDoctor || fallbackDoc,
      dayIndex: newDayIndex,
      startMins,
      durationMins: dept.durationMins,
      timeLabel: formatMinutesTo12Hour(startMins),
      session: startMins < 720 ? 'Morning OPD' : 'Afternoon OPD',
    });
    setSlotFormMsg(
      `Added ${slotId} (${newDoctor || fallbackDoc}) on ${WEEK_DAYS[newDayIndex]?.shortDate} at ${formatMinutesTo12Hour(startMins)}.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Admin Overview */}
      {section === 'overview' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Admin Operations
              </h1>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Approving as <span className="font-semibold text-[#0A7AFF]">Dr. {activeDoctorName}</span> · Approve bookings, tickets, and OPD queues.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="apple-glass inline-flex items-center gap-2 px-3 py-2 rounded-2xl">
                <Stethoscope className="w-4 h-4 text-[#0A7AFF] shrink-0" />
                <select
                  aria-label="Approving Doctor"
                  value={activeDoctorName}
                  onChange={(e) => onSwitchActiveDoctor(e.target.value)}
                  className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                >
                  {CLINIC_DOCTORS.map((doc) => (
                    <option key={doc.name} value={doc.name}>
                      Dr. {doc.name} ({doc.deptCode})
                    </option>
                  ))}
                </select>
              </div>
              {onResetSystem && (
                <button
                  type="button"
                  onClick={onResetSystem}
                  className="apple-glass inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-white rounded-2xl transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset System</span>
                </button>
              )}
              {pendingAppointments.length > 0 && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={onApproveAllPending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-2xl shadow-sm transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Approve All Pending ({pendingAppointments.length})</span>
                </motion.button>
              )}
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <motion.div whileHover={{ y: -2 }} transition={SPRING} className="apple-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Pending Tickets</span>
                <Ticket className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-3xl font-bold text-amber-600 mt-2 tabular-nums">
                {pendingTickets.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Awaiting admin action
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} transition={SPRING} className="apple-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Pending Approvals</span>
                <ShieldCheck className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-3xl font-bold text-[#0A7AFF] mt-2 tabular-nums">
                {pendingAppointments.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                New patient requests
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} transition={SPRING} className="apple-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Locked Approved</span>
                <Lock className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-3xl font-bold text-emerald-600 mt-2 tabular-nums">
                {approvedAppointments.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Protected by ticket policy
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} transition={SPRING} className="apple-blue-glass text-white rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-blue-100">
                <span>Now Serving</span>
                <Users className="w-4 h-4 text-white/80" />
              </div>
              <motion.div
                key={queueState.nowServing}
                initial={{ opacity: 0.6, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={SPRING}
                className="text-3xl font-bold mt-2 tabular-nums"
              >
                #{queueState.nowServing}
              </motion.div>
              <div className="text-[11px] text-blue-100 mt-1">
                {queueState.autoAdvanceEnabled
                  ? `Auto-advance every ${queueState.intervalSeconds}s`
                  : 'Manual queue mode'}
              </div>
            </motion.div>
          </div>

          {/* Pending Appointments Approval List */}
          <div className="apple-glass rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/60 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Patient Booking Approvals
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Once approved, schedules lock and patients must file a ticket to modify them.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200/50">
              {appointments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No patient bookings submitted yet.
                </div>
              ) : (
                appointments.map((apt) => {
                  const isApproved = apt.status === 'Confirmed';
                  return (
                    <div
                      key={apt.id}
                      className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/50 transition-colors"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {apt.title}
                          </span>
                          <span className="text-xs text-slate-400">
                            {apt.slotId ?? ''}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {apt.patientName} · {apt.dateLabel} at {apt.timeLabel} ({apt.durationMins}m)
                        </div>
                      </div>

                      {isApproved ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          <Lock className="w-3 h-3" />
                          <span>
                            {apt.approvedBy
                              ? `Approved by Dr. ${apt.approvedBy} · Locked`
                              : 'Approved · Locked'}
                          </span>
                        </span>
                      ) : (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => onApproveAppointment(apt.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A7AFF] hover:bg-blue-600 text-white text-xs font-semibold shadow-xs cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve &amp; Lock</span>
                        </motion.button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Tickets & Automated Approvals */}
      {section === 'tickets' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Tickets &amp; Approvals
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Approve, edit, or automate patient reschedule and cancellation tickets.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleAutoApproveTickets}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                  queueState.autoApproveTickets
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'apple-glass text-slate-700 hover:bg-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  Auto-Approve New Tickets:{' '}
                  {queueState.autoApproveTickets ? 'ON' : 'OFF'}
                </span>
              </button>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={handleBatchRun}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#0A7AFF] hover:bg-blue-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Run Auto-Approval Batch</span>
              </motion.button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {batchMessage && (
              <motion.div
                key="batch-msg"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING}
                className="overflow-hidden"
              >
                <div className="bg-blue-50/90 border border-blue-200 rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-medium text-blue-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{batchMessage}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="apple-glass rounded-3xl divide-y divide-slate-200/50 overflow-hidden">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No schedule change tickets submitted yet.
              </div>
            ) : (
              tickets.map((tkt) => {
                const isEditing = editingTicketId === tkt.id;
                return (
                  <div key={tkt.id} className="p-6 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {tkt.id}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              tkt.status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : tkt.status === 'Declined'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {tkt.status}
                          </span>
                          <span className="text-xs font-semibold text-blue-700">
                            {tkt.requestType} · {tkt.appointmentTitle}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {tkt.patientName} · {tkt.createdAt}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600">
                          Current: <span className="font-medium">{tkt.currentDateTime}</span> → Requested:{' '}
                          <span className="font-semibold text-slate-900">
                            {tkt.requestedSummary}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Reason: &ldquo;{tkt.reason}&rdquo;
                        </p>
                        {tkt.adminNote && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            Note: {tkt.adminNote}
                          </p>
                        )}
                      </div>

                      {tkt.status === 'Pending' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onApproveTicket(
                                tkt.id,
                                tkt.requestedDayIndex,
                                tkt.requestedSlotId,
                                `Approved by Dr. ${activeDoctorName}.`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditingTicket(tkt)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit &amp; Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDeclineTicket(
                                tkt.id,
                                `Reviewed by Dr. ${activeDoctorName}: Requested slot unavailable; please pick another window.`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {isEditing && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={SPRING}
                          className="overflow-hidden"
                        >
                        <div className="bg-slate-50/90 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Assign Day
                            </label>
                            <select
                              value={overrideDayIdx}
                              onChange={(e) =>
                                setOverrideDayIdx(Number(e.target.value))
                              }
                              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-xl"
                            >
                              {WEEK_DAYS.map((d) => (
                                <option key={d.index} value={d.index}>
                                  {d.shortDate}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Assign Slot
                            </label>
                            <select
                              value={overrideSlotId}
                              onChange={(e) => setOverrideSlotId(e.target.value)}
                              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-xl"
                            >
                              {openSlots.map((s) => (
                                <option key={s.slotId} value={s.slotId}>
                                  {s.slotId} · {s.timeLabel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Admin Note
                            </label>
                            <input
                              type="text"
                              value={adminNoteInput}
                              onChange={(e) => setAdminNoteInput(e.target.value)}
                              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-xl"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onApproveTicket(
                                  tkt.id,
                                  overrideDayIdx,
                                  overrideSlotId,
                                  adminNoteInput,
                                );
                                setEditingTicketId(null);
                              }}
                              className="flex-1 h-9 rounded-xl bg-[#0A7AFF] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Save &amp; Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTicketId(null)}
                              className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Queue Automation Console */}
      {section === 'queue' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Queue Automation Console
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Automate live patient queue progression, cadence, and check-ins.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() =>
                  onUpdateQueueState({
                    autoAdvanceEnabled: !queueState.autoAdvanceEnabled,
                  })
                }
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-sm transition-colors cursor-pointer ${
                  queueState.autoAdvanceEnabled
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-[#0A7AFF] hover:bg-blue-600 text-white'
                }`}
              >
                {queueState.autoAdvanceEnabled ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Auto-Queue</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Auto-Queue</span>
                  </>
                )}
              </motion.button>

              <button
                type="button"
                onClick={onResetQueue}
                className="apple-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-5 apple-blue-glass text-white rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-blue-100">
                  Live Queue Counter
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                  {queueState.autoAdvanceEnabled ? 'AUTOMATED' : 'MANUAL'}
                </span>
              </div>

              <div className="flex items-baseline gap-4">
                <div className="text-6xl font-bold tabular-nums">
                  {queueState.nowServing}
                </div>
                <div className="text-xs text-blue-100 tabular-nums">
                  of {queueState.totalIssued} issued tickets
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onAdvanceQueue}
                  className="px-4 py-2 rounded-xl bg-white text-blue-700 text-xs font-semibold hover:bg-blue-50 cursor-pointer"
                >
                  Call Next (#{queueState.nowServing + 1})
                </button>
                <button
                  type="button"
                  onClick={onAutoCheckInAll}
                  className="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold cursor-pointer"
                >
                  Auto-Check-In Approved
                </button>
              </div>
            </div>

            <div className="md:col-span-7 apple-glass rounded-3xl p-6 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                Automation Cadence &amp; Check-In Roster
              </h2>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 border border-slate-200/70 rounded-2xl p-3.5">
                <span className="text-xs font-semibold text-slate-700">
                  Auto-Advance Interval
                </span>
                <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl text-xs font-semibold">
                  {[3, 5, 10].map((sec) => {
                    const active = queueState.intervalSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          onUpdateQueueState({ intervalSeconds: sec })
                        }
                        className={`relative px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                          active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.div
                            layoutId="adminCadencePill"
                            transition={SPRING}
                            className="absolute inset-0 bg-[#0A7AFF] rounded-lg shadow-2xs"
                          />
                        )}
                        <span className="relative z-10">{sec}s</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="divide-y divide-slate-200/50">
                {appointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">
                        {apt.title}
                      </span>{' '}
                      <span className="text-slate-500">
                        · {apt.timeLabel} ({apt.slotId ?? 'OPD'})
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        checkedInIds.has(apt.id)
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {checkedInIds.has(apt.id) ? 'Checked In' : 'Scheduled'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* OPD Slot Capacity */}
      {section === 'slots' && (
        <div className="apple-glass rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[#0A7AFF]" />
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  UP-PGH Clinic Slot Pool ({openSlots.length}/{allSlots.length} Open)
                </h1>
                <p className="text-xs text-slate-500">
                  Manage date-specific clinic slots and assigned doctors across Nov 23–29, 2026.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onResetSlots}
              className="text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Reset Default Slots
            </button>
          </div>

          <form
            onSubmit={handleAddSlotSubmit}
            className="flex flex-wrap items-end gap-2.5 pb-4 border-b border-slate-200/60"
          >
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Date
              </label>
              <select
                value={newDayIndex}
                onChange={(e) => setNewDayIndex(Number(e.target.value))}
                className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {WEEK_DAYS.map((d) => (
                  <option key={d.index} value={d.index}>
                    {d.shortDate}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Department
              </label>
              <select
                value={newDept}
                onChange={(e) => {
                  const deptCode = e.target.value;
                  setNewDept(deptCode);
                  const firstDoc = CLINIC_DOCTORS.find(
                    (d) => d.deptCode === deptCode,
                  );
                  if (firstDoc) setNewDoctor(firstDoc.name);
                }}
                className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {Object.values(DEPARTMENTS).map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.shortName} ({d.durationMins}m)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Attending Doctor
              </label>
              <select
                value={newDoctor}
                onChange={(e) => setNewDoctor(e.target.value)}
                className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {CLINIC_DOCTORS.map((doc) => (
                  <option key={doc.name} value={doc.name}>
                    {doc.name} ({doc.deptCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Start Time
              </label>
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-xl cursor-pointer"
            >
              + Add Slot
            </button>
            {slotFormMsg && (
              <span className="text-xs text-blue-700 font-medium">
                {slotFormMsg}
              </span>
            )}
          </form>

          {/* Date Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: 'ALL' as const, label: `All Days (${allSlots.length})` },
                ...WEEK_DAYS.map((d) => ({
                  value: d.index as number | 'ALL',
                  label: `${d.short} ${d.day}`,
                })),
              ]
            ).map((opt) => {
              const active = slotDayFilter === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setSlotDayFilter(opt.value)}
                  className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'bg-white/80 text-slate-600 hover:bg-white'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="adminSlotDayPill"
                      transition={SPRING}
                      className="absolute inset-0 bg-[#0A7AFF] rounded-xl shadow-[0_4px_12px_-3px_rgba(10,122,255,0.4)]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {[...allSlots]
              .filter(
                (s) =>
                  slotDayFilter === 'ALL' || (s.dayIndex ?? 0) === slotDayFilter,
              )
              .sort((a, b) =>
                (a.dayIndex ?? 0) !== (b.dayIndex ?? 0)
                  ? (a.dayIndex ?? 0) - (b.dayIndex ?? 0)
                  : a.startMins - b.startMins,
              )
              .map((slot) => {
                const closed = disabledSlotIds.has(slot.slotId);
                const dayLabel =
                  WEEK_DAYS[slot.dayIndex ?? 0]?.shortDate ?? 'Mon, Nov 23';
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    onClick={() => onToggleSlot(slot.slotId)}
                    className={`flex items-center justify-between px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      closed
                        ? 'bg-slate-100/70 border-slate-200 text-slate-400'
                        : 'bg-white/90 border-slate-200/80 hover:border-blue-300 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">
                        {dayLabel} · {slot.deptCode}
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {slot.doctorName}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatTimeRange(slot.startMins, slot.durationMins)} ({slot.slotId})
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                        closed
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {closed ? 'Closed' : 'Open'}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
