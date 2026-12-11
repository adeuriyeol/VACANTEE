import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import { DEPARTMENTS } from '../engine/clinicMockData';
import type {
  ClinicNotification,
  PatientAppointment,
} from '../data/appointmentsData';

interface HomeViewProps {
  userName: string;
  appointments: PatientAppointment[];
  notifications: ClinicNotification[];
  checkedInIds: Set<string>;
  onOpenBooking: () => void;
  onNavigate: (tab: 'home' | 'schedule' | 'appointments' | 'queue') => void;
  onSelectAppointment: (apt: PatientAppointment) => void;
  onCheckIn: (id: string) => void;
  onMarkAllRead: () => void;
}

const SPRING = {
  type: 'spring' as const,
  stiffness: 350,
  damping: 30,
};

export const HomeView: React.FC<HomeViewProps> = ({
  userName,
  appointments,
  notifications,
  checkedInIds,
  onOpenBooking,
  onNavigate,
  onSelectAppointment,
  onCheckIn,
  onMarkAllRead,
}) => {
  const firstName = userName.split(' ')[0] || 'Patient';
  const confirmedCount = appointments.filter(
    (a) => a.status === 'Confirmed',
  ).length;
  const pendingCount = appointments.filter(
    (a) => a.status === 'Pending',
  ).length;

  const sortedUpcoming = [...appointments].sort((a, b) =>
    a.dayIndex !== b.dayIndex
      ? a.dayIndex - b.dayIndex
      : a.startMins - b.startMins,
  );
  const nextUp =
    sortedUpcoming.find((a) => a.status === 'Confirmed') ??
    sortedUpcoming[0] ??
    null;

  // Dynamic prep instructions based on actually booked departments
  const prepTips = Array.from(
    new Set(
      sortedUpcoming
        .map((a) => (a.deptCode ? DEPARTMENTS[a.deptCode]?.prepInstruction : null))
        .filter((tip): tip is string => Boolean(tip)),
    ),
  );
  const displayPrepTips =
    prepTips.length > 0
      ? prepTips.slice(0, 3)
      : [
          'Bring a valid ID and any relevant medical records.',
          'Check with your clinic for test-specific instructions.',
          'Arrive 15 minutes before your scheduled time.',
        ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Home</h1>
        <div className="apple-glass inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-[13px] font-medium text-slate-700">
          <Calendar className="w-4 h-4 text-blue-600" />
          <span>Sunday, November 22, 2026</span>
        </div>
      </div>

      {/* Welcome Banner Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING}
        className="rounded-3xl bg-gradient-to-r from-[#EAF2FF]/90 via-[#E4EEFF]/85 to-[#DCEBFF]/90 backdrop-blur-xl border border-white/90 shadow-[0_12px_32px_-12px_rgba(37,99,235,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] p-6 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            DASHBOARD
          </p>
          <h2 className="text-2xl sm:text-[30px] font-bold text-slate-900 mt-1 tracking-tight">
            Welcome, {firstName}!
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Keep track of what&apos;s next and make time for what matters.
          </p>
        </div>

        <motion.button
          whileHover={{ y: -1, scale: 1.01 }}
          whileTap={{ scale: 0.97 }}
          transition={SPRING}
          type="button"
          onClick={onOpenBooking}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-2xl shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Book appointment</span>
        </motion.button>
      </motion.section>

      {/* 3 KPI Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            value: appointments.length,
            label: 'Upcoming appointments',
            icon: Calendar,
            iconBg: 'bg-blue-50/90 text-blue-600',
            numColor: 'text-[#0A7AFF]',
            delay: 0.04,
          },
          {
            value: confirmedCount,
            label: 'Confirmed appointments',
            icon: CheckCircle2,
            iconBg: 'bg-blue-50/90 text-blue-600',
            numColor: 'text-[#0A7AFF]',
            delay: 0.08,
          },
          {
            value: pendingCount,
            label: 'Awaiting confirmation',
            icon: Clock,
            iconBg: 'bg-amber-50/90 text-amber-600',
            numColor: 'text-amber-600',
            delay: 0.12,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -2 }}
              transition={{ ...SPRING, delay: stat.delay }}
              className="apple-glass rounded-2xl p-5 flex items-center gap-4"
            >
              <div
                className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <div
                  className={`text-[26px] font-bold ${stat.numColor} leading-none tabular-nums`}
                >
                  {stat.value}
                </div>
                <div className="text-[13px] text-slate-500 mt-1.5">{stat.label}</div>
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Inline Notifications Panel */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SPRING, delay: 0.13 }}
        className="apple-glass rounded-3xl p-5 sm:p-6 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0A7AFF] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Clinic Notifications
              </h3>
              <p className="text-xs text-slate-500">
                Real-time approval updates from your attending physicians.
              </p>
            </div>
          </div>

          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0A7AFF] text-xs font-semibold transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="rounded-2xl bg-white/60 border border-white/80 px-4 py-3.5 text-[13px] text-slate-500">
            No notifications yet. You will see an alert here as soon as a doctor approves your schedule.
          </div>
        ) : (
          <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {notifications.slice(0, 5).map((item, idx) => {
                const isDeclined = item.kind === 'ticket_declined';
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ ...SPRING, delay: Math.min(idx * 0.03, 0.12) }}
                    className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      item.read
                        ? 'bg-white/65 border-white/85'
                        : 'bg-[#EEF5FF]/90 border-blue-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                          isDeclined
                            ? 'bg-red-500'
                            : item.read
                              ? 'bg-emerald-500'
                              : 'bg-[#0A7AFF]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-bold text-slate-900">
                            {isDeclined
                              ? `Reviewed by Dr. ${item.approvedBy}`
                              : `Approved by Dr. ${item.approvedBy}`}
                          </span>
                          <span className="text-xs font-semibold text-[#0A7AFF]">
                            · {item.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {item.message}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                      {item.timestamp}
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </motion.section>

      {/* Upcoming Appointments + Preview Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upcoming Appointments List */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.14 }}
          className="lg:col-span-8 space-y-3"
        >
          <h3 className="text-lg font-bold text-slate-900">
            Upcoming Appointments
          </h3>

          <div className="apple-glass rounded-3xl overflow-hidden">
            <div className="grid grid-cols-12 px-5 py-3.5 border-b border-slate-200/60 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <div className="col-span-6">APPOINTMENT</div>
              <div className="col-span-3">TIME</div>
              <div className="col-span-3">STATUS</div>
            </div>

            {sortedUpcoming.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No upcoming appointments yet. Click &ldquo;Book appointment&rdquo; to schedule one.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/50">
                {sortedUpcoming.map((apt, idx) => (
                  <motion.button
                    key={apt.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ ...SPRING, delay: 0.16 + idx * 0.04 }}
                    type="button"
                    onClick={() => onSelectAppointment(apt)}
                    className="w-full grid grid-cols-12 items-center px-5 py-4 text-left hover:bg-white/60 transition-colors cursor-pointer group"
                  >
                    <div className="col-span-6 flex items-center gap-3.5 min-w-0 pr-2">
                      <div className="w-11 h-11 rounded-2xl bg-[#EBF2FE] border border-white flex flex-col items-center justify-center shrink-0">
                        <span className="text-[9px] font-bold tracking-wider text-blue-600 uppercase leading-none">
                          {apt.monthShort}
                        </span>
                        <span className="text-sm font-bold text-slate-800 leading-tight mt-0.5 tabular-nums">
                          {apt.dayNum}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {apt.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {apt.personInCharge} · {apt.durationMins} min
                          {apt.slotId ? ` · ${apt.slotId}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="col-span-3 pr-2">
                      <div className="text-xs font-semibold text-slate-900 tabular-nums">
                        {apt.timeLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {apt.dateLabel}
                      </div>
                    </div>

                    <div className="col-span-3 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          checkedInIds.has(apt.id)
                            ? 'bg-blue-50 text-blue-700'
                            : apt.status === 'Confirmed'
                              ? 'bg-emerald-50/90 text-emerald-700'
                              : 'bg-amber-50/90 text-amber-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            checkedInIds.has(apt.id)
                              ? 'bg-blue-600'
                              : apt.status === 'Confirmed'
                                ? 'bg-emerald-500'
                                : 'bg-amber-500'
                          }`}
                        />
                        {checkedInIds.has(apt.id) ? 'Checked In' : apt.status}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        {/* Right: PREVIEW Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.18 }}
          className="lg:col-span-4 space-y-3"
        >
          <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase pt-1">
            PREVIEW
          </p>

          <motion.div
            whileHover={{ y: -3 }}
            transition={SPRING}
            className="apple-blue-glass text-white rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[10px] font-semibold tracking-wider uppercase">
                {nextUp && checkedInIds.has(nextUp.id) ? 'CHECKED IN' : 'UP NEXT'}
              </span>
              <Calendar className="w-4 h-4 text-white/80" />
            </div>

            {nextUp ? (
              <>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium tracking-wide text-blue-100 uppercase">
                    {nextUp.dateLabel.toUpperCase()}
                  </p>
                  <div className="text-3xl font-bold tracking-tight tabular-nums">
                    {nextUp.timeLabel}
                  </div>
                  <div className="text-sm font-semibold text-white pt-1">
                    {nextUp.title}
                  </div>
                  <div className="text-xs text-blue-100">
                    {nextUp.personInCharge}
                  </div>
                </div>

                <div className="pt-1 space-y-1 text-xs text-blue-100">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{nextUp.durationMins} minutes</span>
                    {nextUp.waitMins !== undefined && (
                      <span>· {nextUp.waitMins}m queue wait</span>
                    )}
                  </div>
                  <p className="text-[11px] text-blue-100/90">
                    {checkedInIds.has(nextUp.id)
                      ? 'You are checked in and placed in the active OPD queue.'
                      : 'Ready for clinic check-in on arrival.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => onNavigate('appointments')}
                    className="flex-1 bg-white hover:bg-blue-50 text-blue-700 font-semibold text-xs px-4 py-2.5 rounded-2xl flex items-center justify-between transition-colors shadow-xs cursor-pointer"
                  >
                    <span>View appointment</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                  {!checkedInIds.has(nextUp.id) && (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => onCheckIn(nextUp.id)}
                      className="px-3.5 py-2.5 rounded-2xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Check in
                    </motion.button>
                  )}
                </div>
              </>
            ) : (
              <div className="py-6 space-y-3 text-xs text-blue-100">
                <p>No upcoming visits scheduled.</p>
                <button
                  type="button"
                  onClick={onOpenBooking}
                  className="bg-white text-blue-700 font-semibold px-4 py-2 rounded-xl cursor-pointer"
                >
                  Schedule first visit
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      </section>

      {/* Bottom Dynamic Preparation & Quick Links Section */}
      <section className="space-y-4 pt-2">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            A little preparation, a smoother visit.
          </h3>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Tailored instructions based on your scheduled procedures.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 apple-glass rounded-2xl p-5 space-y-2.5">
            <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              BEFORE YOUR VISIT
            </p>
            <ul className="space-y-1.5 text-[13px] text-slate-600">
              {displayPrepTips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-4 apple-glass rounded-2xl p-5 space-y-2.5">
            <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              YOUR CARE, IN ONE PLACE
            </p>
            <div className="flex flex-col items-start gap-2.5 text-[13px] font-semibold text-blue-600">
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="inline-flex items-center gap-1.5 hover:translate-x-0.5 transition-transform cursor-pointer"
              >
                <span>View full schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="inline-flex items-center gap-1.5 hover:translate-x-0.5 transition-transform cursor-pointer"
              >
                <span>Manage appointments</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('queue')}
                className="inline-flex items-center gap-1.5 hover:translate-x-0.5 transition-transform cursor-pointer"
              >
                <span>Check queue status</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
