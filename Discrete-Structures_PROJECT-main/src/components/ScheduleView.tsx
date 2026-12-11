import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { DEPARTMENTS } from '../engine/clinicMockData';
import type { ClinicSlot } from '../engine/types';
import { WEEK_DAYS, type PatientAppointment } from '../data/appointmentsData';

interface ScheduleViewProps {
  appointments: PatientAppointment[];
  availableSlots: ClinicSlot[];
  onOpenAddSchedule: (dayIndex?: number) => void;
  onSelectAppointment: (apt: PatientAppointment) => void;
}

const GRID_START_MINS = 8 * 60; // 8:00 AM
const GRID_END_MINS = 16 * 60;  // 4:00 PM
const GRID_SPAN = GRID_END_MINS - GRID_START_MINS;
const ROW_HOURS = [9, 11, 13, 15];

const SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 30,
};

function formatRowHour(h: number): string {
  if (h === 12) return '12 PM';
  return h > 12 ? `${h - 12} PM` : `${h} AM`;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  appointments,
  availableSlots,
  onOpenAddSchedule,
  onSelectAppointment,
}) => {
  const [sessionFilter, setSessionFilter] = useState<'all' | 'morning' | 'afternoon'>('all');
  const [showOpenOverlay, setShowOpenOverlay] = useState<boolean>(false);

  const visibleAppointments = appointments.filter((a) => {
    if (sessionFilter === 'morning') return a.startMins < 720;
    if (sessionFilter === 'afternoon') return a.startMins >= 720;
    return true;
  });

  const confirmedCount = appointments.filter((a) => a.status === 'Confirmed').length;
  const pendingCount = appointments.filter((a) => a.status === 'Pending').length;
  const totalWait = appointments.reduce((acc, a) => acc + (a.waitMins ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Schedule
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Click any day column or Add Schedule to book an optimized OPD itinerary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => setShowOpenOverlay((v) => !v)}
            className={`px-4 py-2 text-[13px] font-semibold rounded-2xl border transition-colors cursor-pointer ${
              showOpenOverlay
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'apple-glass text-slate-600 hover:text-slate-900'
            }`}
          >
            {showOpenOverlay ? 'Hide Open OPD Slots' : `Show Open Slots (${availableSlots.length})`}
          </motion.button>

          <motion.button
            whileHover={{ y: -1, scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING}
            type="button"
            onClick={() => onOpenAddSchedule(0)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-2xl shadow-[0_8px_20px_-6px_rgba(10,122,255,0.5)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Schedule</span>
          </motion.button>
        </div>
      </div>

      {/* Week Heading & Session Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-lg font-bold text-slate-900">
          November 23–29, 2026
        </div>

        <div className="inline-flex p-1 bg-white/75 backdrop-blur-md border border-white rounded-2xl text-[11px] font-semibold shadow-2xs">
          {(
            [
              { id: 'all', label: 'All Day' },
              { id: 'morning', label: 'Morning OPD' },
              { id: 'afternoon', label: 'Afternoon OPD' },
            ] as const
          ).map((f) => {
            const active = sessionFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSessionFilter(f.id)}
                className={`relative px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="scheduleSessionPill"
                    transition={SPRING}
                    className="absolute inset-0 bg-[#0A7AFF] rounded-xl shadow-[0_4px_12px_-3px_rgba(10,122,255,0.45)]"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 7-Day Weekly Calendar Apple Glass Card */}
      <div className="apple-glass rounded-3xl overflow-x-auto">
        <div className="min-w-[760px] p-4 sm:p-5">
          {/* Day Headers */}
          <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-slate-200/60 pb-3 mb-2">
            <div />
            {WEEK_DAYS.map((day) => {
              const isToday = day.index === 0;
              return (
                <button
                  key={day.index}
                  type="button"
                  onClick={() => onOpenAddSchedule(day.index)}
                  title={`Book on ${day.shortDate}`}
                  className="text-center hover:bg-blue-50/50 rounded-xl py-1 transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-medium text-slate-400">
                    {day.short}
                  </div>
                  <div
                    className={`text-base font-bold mt-0.5 tabular-nums ${
                      isToday ? 'text-[#0A7AFF]' : 'text-slate-800'
                    }`}
                  >
                    {day.day}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calendar Body */}
          <div className="relative grid grid-cols-[64px_repeat(7,1fr)] h-[360px]">
            {/* Hour Labels Column */}
            <div className="relative">
              {ROW_HOURS.map((hour) => {
                const topPct =
                  ((hour * 60 - GRID_START_MINS) / GRID_SPAN) * 100;
                return (
                  <div
                    key={hour}
                    style={{ top: `${topPct}%` }}
                    className="absolute right-3 -translate-y-1/2 text-[11px] text-slate-400 tabular-nums"
                  >
                    {formatRowHour(hour)}
                  </div>
                );
              })}
            </div>

            {/* 7 Day Columns */}
            {WEEK_DAYS.map((day) => {
              const dayAppointments = visibleAppointments.filter(
                (a) => a.dayIndex === day.index,
              );
              const bookedSlotIds = new Set(
                dayAppointments.map((a) => a.slotId).filter(Boolean),
              );

              return (
                <div
                  key={day.index}
                  className="relative border-l border-slate-200/50 h-full group"
                >
                  {ROW_HOURS.map((hour) => {
                    const topPct =
                      ((hour * 60 - GRID_START_MINS) / GRID_SPAN) * 100;
                    return (
                      <div
                        key={`line-${day.index}-${hour}`}
                        style={{ top: `${topPct}%` }}
                        className="absolute left-0 right-0 border-t border-slate-200/45"
                      />
                    );
                  })}

                  {/* Optional Open OPD Slots Reference Overlay matching that specific day */}
                  <AnimatePresence>
                    {showOpenOverlay &&
                      availableSlots
                        .filter(
                          (s) =>
                            (s.dayIndex ?? 0) === day.index &&
                            !bookedSlotIds.has(s.slotId),
                        )
                        .map((slot, idx) => {
                          const topPct =
                            ((slot.startMins - GRID_START_MINS) / GRID_SPAN) * 100;
                          const heightPct = Math.max(
                            7,
                            (slot.durationMins / GRID_SPAN) * 100,
                          );
                          return (
                            <motion.button
                              key={`open-${slot.slotId}`}
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.92 }}
                              transition={{ ...SPRING, delay: Math.min(idx * 0.015, 0.15) }}
                              type="button"
                              onClick={() => onOpenAddSchedule(day.index)}
                              style={{ top: `${topPct}%`, height: `${heightPct}%` }}
                              title={`Open: ${slot.slotId} (${slot.timeLabel}) · ${slot.doctorName}`}
                              className="absolute left-1.5 right-1.5 rounded-lg border border-dashed border-blue-300 bg-blue-50/55 text-[11px] font-medium text-blue-700 px-1.5 truncate text-left hover:bg-blue-100/70 transition-colors cursor-pointer"
                            >
                              {DEPARTMENTS[slot.deptCode]?.shortName ?? slot.deptCode}
                            </motion.button>
                          );
                        })}
                  </AnimatePresence>

                  {dayAppointments.map((apt, idx) => {
                    const clampedStart = Math.max(
                      GRID_START_MINS,
                      Math.min(GRID_END_MINS - 30, apt.startMins),
                    );
                    const topPct =
                      ((clampedStart - GRID_START_MINS) / GRID_SPAN) * 100;
                    const heightPct = Math.max(
                      12,
                      (apt.durationMins / GRID_SPAN) * 100,
                    );
                    const isConfirmed = apt.status === 'Confirmed';

                    return (
                      <motion.button
                        key={apt.id}
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ ...SPRING, delay: idx * 0.04 }}
                        type="button"
                        onClick={() => onSelectAppointment(apt)}
                        style={{
                          top: `${topPct}%`,
                          height: `${heightPct}%`,
                        }}
                        className={`absolute left-1.5 right-1.5 z-10 rounded-2xl px-2.5 py-1.5 text-left cursor-pointer overflow-hidden backdrop-blur-md shadow-xs ${
                          isConfirmed
                            ? 'bg-[#E3EEFF]/95 text-slate-800 border border-white'
                            : 'bg-[#FEF3DB]/95 text-amber-950 border border-white'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight tabular-nums">
                          {apt.timeLabel}
                        </div>
                        <div className="text-[11px] font-medium truncate leading-tight mt-0.5">
                          {apt.title}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Appointment Summary Glass Card */}
      <div className="apple-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-wider text-slate-700 uppercase">
            APPOINTMENT SUMMARY
          </p>
          <p className="text-[13px] text-slate-500 mt-1.5">
            {confirmedCount} confirmed {confirmedCount === 1 ? 'visit' : 'visits'} scheduled.{' '}
            {pendingCount > 0
              ? `${pendingCount} follow-up ${pendingCount === 1 ? 'is' : 'are'} awaiting confirmation.`
              : 'All scheduled visits are confirmed.'}
            {totalWait > 0
              ? ` Cumulative scheduled wait time: ${totalWait} mins.`
              : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenAddSchedule(0)}
          className="text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
        >
          + Optimize another day
        </button>
      </div>
    </div>
  );
};
