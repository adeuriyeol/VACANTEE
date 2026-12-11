import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEPARTMENTS,
  formatMinutesTo12Hour,
  formatTimeRange,
} from '../engine/clinicMockData';
import type { ClinicSlot } from '../engine/types';
import {
  WEEK_DAYS,
  type PatientAppointment,
  type ScheduleTicket,
} from '../data/appointmentsData';

interface AppointmentsViewProps {
  appointments: PatientAppointment[];
  tickets: ScheduleTicket[];
  availableSlots: ClinicSlot[];
  highlightedId: string | null;
  onDeletePendingAppointment: (id: string) => void;
  onFileTicket: (
    ticket: Omit<ScheduleTicket, 'id' | 'status' | 'createdAt'>,
  ) => void;
  onOpenBooking: () => void;
}

const SPRING = {
  type: 'spring' as const,
  stiffness: 350,
  damping: 30,
};

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({
  appointments,
  tickets,
  availableSlots,
  highlightedId,
  onDeletePendingAppointment,
  onFileTicket,
  onOpenBooking,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'Confirmed' | 'Pending'
  >('all');

  // Ticket modal / drawer state for locked (approved) appointments
  const [ticketTarget, setTicketTarget] = useState<PatientAppointment | null>(
    null,
  );
  const [requestType, setRequestType] = useState<'Reschedule' | 'Cancel'>(
    'Reschedule',
  );
  const [targetDayIndex, setTargetDayIndex] = useState<number>(0);
  const [targetSlotId, setTargetSlotId] = useState<string>('');
  const [ticketReason, setTicketReason] = useState<string>('');
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);

  const filteredAppointments = appointments.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        a.title.toLowerCase().includes(q) ||
        a.personInCharge.toLowerCase().includes(q) ||
        (a.slotId?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  const openTicketComposer = (apt: PatientAppointment) => {
    setTicketTarget(apt);
    setRequestType('Reschedule');
    setTargetDayIndex(apt.dayIndex);
    const matchingSlots = availableSlots.filter(
      (s) =>
        (!apt.deptCode || s.deptCode === apt.deptCode) &&
        s.slotId !== apt.slotId,
    );
    setTargetSlotId(matchingSlots[0]?.slotId ?? '');
    setTicketReason('');
    setTicketNotice(null);
  };

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketTarget) return;
    if (!ticketReason.trim()) return;

    const chosenDay = WEEK_DAYS[targetDayIndex] ?? WEEK_DAYS[0];
    const chosenSlot = availableSlots.find((s) => s.slotId === targetSlotId);

    const requestedSummary =
      requestType === 'Cancel'
        ? 'Cancel approved appointment'
        : chosenSlot
          ? `${chosenDay.shortDate} · ${chosenSlot.timeLabel.replace(/^0/, '')} (${chosenSlot.slotId})`
          : `${chosenDay.shortDate} · Next open slot`;

    onFileTicket({
      appointmentId: ticketTarget.id,
      appointmentTitle: `${ticketTarget.title}${ticketTarget.slotId ? ` (${ticketTarget.slotId})` : ''}`,
      patientName: ticketTarget.patientName,
      requestType,
      currentDateTime: `${ticketTarget.dateLabel} · ${ticketTarget.timeLabel}`,
      requestedDayIndex: requestType === 'Reschedule' ? targetDayIndex : undefined,
      requestedStartMins:
        requestType === 'Reschedule' ? chosenSlot?.startMins : undefined,
      requestedSlotId:
        requestType === 'Reschedule' ? chosenSlot?.slotId : undefined,
      requestedSummary,
      reason: ticketReason.trim(),
    });

    setTicketNotice(
      `Ticket filed for ${ticketTarget.title}. Pending Admin approval.`,
    );
    setTicketTarget(null);
  };

  const handleExportItinerary = () => {
    const lines = [
      'vacanTEE — Patient Appointment Itinerary',
      'UP-PGH Outpatient Department',
      '----------------------------------------',
      ...appointments.map(
        (a, i) =>
          `${i + 1}. ${a.title} (${a.durationMins} mins) | ${a.dateLabel} at ${a.timeLabel} | ${a.personInCharge} | ${a.status === 'Confirmed' ? 'Approved (Locked)' : 'Pending Approval'}${a.slotId ? ` | Slot ${a.slotId}` : ''}`,
      ),
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vacanTEE-itinerary.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const deptSlotsForTarget = ticketTarget
    ? availableSlots.filter(
        (s) =>
          (s.dayIndex === undefined || s.dayIndex === targetDayIndex) &&
          (!ticketTarget.deptCode || s.deptCode === ticketTarget.deptCode) &&
          !(
            s.slotId === ticketTarget.slotId &&
            targetDayIndex === ticketTarget.dayIndex
          ),
      )
    : [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Appointments
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Approved schedules are locked—file a ticket for any reschedule or cancellation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportItinerary}
            className="apple-glass inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold text-slate-700 hover:bg-white rounded-2xl transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING}
            type="button"
            onClick={onOpenBooking}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-2xl shadow-[0_8px_20px_-6px_rgba(10,122,255,0.5)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Book appointment</span>
          </motion.button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {ticketNotice && (
          <motion.div
            key="ticket-notice"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={SPRING}
            className="overflow-hidden"
          >
            <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{ticketNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setTicketNotice(null)}
                className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search procedure, doctor, or slot..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-white/85 border border-white rounded-xl shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
          />
        </div>

        <div className="inline-flex p-1 bg-white/75 backdrop-blur-md border border-white rounded-2xl text-[11px] font-semibold shadow-2xs">
          {(['all', 'Confirmed', 'Pending'] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`relative px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="appointmentsStatusPill"
                    transition={SPRING}
                    className="absolute inset-0 bg-[#0A7AFF] rounded-xl shadow-[0_4px_12px_-3px_rgba(10,122,255,0.45)]"
                  />
                )}
                <span className="relative z-10">
                  {status === 'all'
                    ? 'All'
                    : status === 'Confirmed'
                      ? 'Approved'
                      : 'Pending'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Appointments Table */}
      <div className="apple-glass rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200/60 text-[11px] font-medium text-slate-400">
                <th className="py-4 px-6">Appointment</th>
                <th className="py-4 px-6">Person in-charge</th>
                <th className="py-4 px-6">Date &amp; time</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {filteredAppointments.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 px-6 text-center text-sm text-slate-500"
                  >
                    No matching appointments.{' '}
                    <button
                      type="button"
                      onClick={onOpenBooking}
                      className="text-blue-600 font-semibold hover:underline cursor-pointer"
                    >
                      Book an appointment
                    </button>
                  </td>
                </tr>
              ) : (
                filteredAppointments.map((apt, idx) => {
                  const isHighlighted = apt.id === highlightedId;
                  const isApproved = apt.status === 'Confirmed';
                  const hasPendingTicket = tickets.some(
                    (t) => t.appointmentId === apt.id && t.status === 'Pending',
                  );

                  return (
                    <motion.tr
                      key={apt.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...SPRING, delay: idx * 0.04 }}
                      className={`transition-colors ${
                        isHighlighted ? 'bg-blue-50/70' : 'hover:bg-white/60'
                      }`}
                    >
                      <td className="py-5 px-6">
                        <div className="text-sm font-bold text-slate-900">
                          {apt.title}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                          {apt.durationMins} minutes
                          {apt.slotId ? ` · ${apt.slotId}` : ''}
                        </div>
                      </td>
                      <td className="py-5 px-6 text-xs font-medium text-slate-700">
                        {apt.personInCharge}
                      </td>
                      <td className="py-5 px-6">
                        <div className="text-xs font-bold text-slate-900">
                          {apt.dateLabel}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          {apt.timeLabel}
                        </div>
                      </td>
                      <td className="py-5 px-6">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${
                              isApproved
                                ? 'bg-emerald-50/90 text-emerald-700'
                                : 'bg-amber-50/90 text-amber-700'
                            }`}
                          >
                            {isApproved && <Lock className="w-3 h-3" />}
                            <span>{isApproved ? 'Approved' : 'Pending'}</span>
                          </span>
                          {isApproved && apt.approvedBy && (
                            <span className="text-[11px] font-medium text-emerald-700/90 pl-1">
                              Approved by Dr. {apt.approvedBy}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-5 px-6 text-right">
                        {isApproved ? (
                          hasPendingTicket ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-[11px] font-semibold">
                              <FileText className="w-3 h-3" />
                              <span>Ticket Pending</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openTicketComposer(apt)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>File Ticket</span>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => onDeletePendingAppointment(apt.id)}
                            title="Cancel pending appointment"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-red-600 bg-red-50/70 hover:bg-red-100 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Withdraw</span>
                          </button>
                        )}
                      </td>
                    </motion.tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline / Modal Ticket Composer for Approved Locked Appointments */}
      <AnimatePresence initial={false}>
        {ticketTarget && (
          <motion.div
            key={`composer-${ticketTarget.id}`}
            initial={{ opacity: 0, height: 0, y: 8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: 8 }}
            transition={SPRING}
            className="overflow-hidden"
          >
            <div className="apple-glass rounded-3xl p-6 border-2 border-blue-200/80 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                  <Lock className="w-3 h-3" />
                  <span>Approved Schedule Change Ticket</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  Request edit for {ticketTarget.title} ({ticketTarget.dateLabel} ·{' '}
                  {ticketTarget.timeLabel})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTicketTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTicketSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                    Request Type
                  </label>
                  <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
                    {(['Reschedule', 'Cancel'] as const).map((t) => {
                      const active = requestType === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setRequestType(t)}
                          className={`relative py-1.5 rounded-lg transition-colors cursor-pointer ${
                            active ? 'text-blue-600' : 'text-slate-500'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="ticketTypePill"
                              transition={SPRING}
                              className="absolute inset-0 bg-white rounded-lg shadow-2xs"
                            />
                          )}
                          <span className="relative z-10">{t}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {requestType === 'Reschedule' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                        Preferred Day
                      </label>
                      <select
                        value={targetDayIndex}
                        onChange={(e) => {
                          const nextDay = Number(e.target.value);
                          setTargetDayIndex(nextDay);
                          const nextDaySlot = availableSlots.find(
                            (s) =>
                              (s.dayIndex === undefined ||
                                s.dayIndex === nextDay) &&
                              (!ticketTarget.deptCode ||
                                s.deptCode === ticketTarget.deptCode),
                          );
                          setTargetSlotId(nextDaySlot?.slotId ?? '');
                        }}
                        className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                      >
                        {WEEK_DAYS.map((d) => (
                          <option key={d.index} value={d.index}>
                            {d.shortDate}, 2026
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                        Requested Clinic Slot
                      </label>
                      <select
                        value={targetSlotId}
                        onChange={(e) => setTargetSlotId(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                      >
                        {deptSlotsForTarget.length === 0 ? (
                          <option value="">Next available slot</option>
                        ) : (
                          deptSlotsForTarget.map((s) => (
                            <option key={s.slotId} value={s.slotId}>
                              {s.slotId} · {formatTimeRange(s.startMins, s.durationMins)}
                              {s.doctorName ? ` · ${s.doctorName}` : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Reason for Schedule Change
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    required
                    value={ticketReason}
                    onChange={(e) => setTicketReason(e.target.value)}
                    placeholder="Explain why you need to modify this approved visit..."
                    className="flex-1 h-10 px-3.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <button
                    type="submit"
                    className="px-5 h-10 rounded-xl bg-[#0A7AFF] hover:bg-blue-600 text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer"
                  >
                    Submit Ticket for Approval
                  </button>
                </div>
              </div>
            </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filed Tickets Status List */}
      <div className="apple-glass rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Schedule Change Tickets ({tickets.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Once an appointment is approved, changes require an admin-approved ticket.
            </p>
          </div>
          {appointments.some((a) => a.status === 'Confirmed') && !ticketTarget && (
            <button
              type="button"
              onClick={() => {
                const firstApproved = appointments.find(
                  (a) => a.status === 'Confirmed',
                );
                if (firstApproved) openTicketComposer(firstApproved);
              }}
              className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer"
            >
              + New Change Ticket
            </button>
          )}
        </div>

        {tickets.length === 0 ? (
          <p className="text-xs text-slate-400">
            No schedule change tickets filed yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/50">
            {tickets.map((tkt) => (
              <div
                key={tkt.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {tkt.id}
                    </span>
                    <span className="text-xs font-semibold text-blue-700">
                      {tkt.requestType} · {tkt.appointmentTitle}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {tkt.createdAt}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Requested: <span className="font-semibold">{tkt.requestedSummary}</span> — &ldquo;{tkt.reason}&rdquo;
                  </p>
                  {tkt.adminNote && (
                    <p className="text-[11px] text-slate-500">
                      Admin response: {tkt.adminNote}
                      {tkt.automated ? ' (Auto-processed)' : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start sm:items-end gap-1 shrink-0 self-start sm:self-center">
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold ${
                      tkt.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : tkt.status === 'Declined'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {tkt.status}
                  </span>
                  {tkt.approvedBy && (
                    <span className="text-[11px] font-medium text-slate-500">
                      {tkt.status === 'Declined'
                        ? `Reviewed by Dr. ${tkt.approvedBy}`
                        : `Approved by Dr. ${tkt.approvedBy}`}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
