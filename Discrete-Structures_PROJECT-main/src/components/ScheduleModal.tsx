import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CLINIC_DOCTORS,
  DEPARTMENTS,
  formatMinutesTo12Hour,
  minutesToTimeInput,
  parseTimeInputToMinutes,
} from '../engine/clinicMockData';
import type {
  ClinicSlot,
  Engine1Result,
  Engine2Result,
  EvaluatedScheduleSummary,
} from '../engine/types';
import {
  DEPT_DOCTORS,
  WEEK_DAYS,
  type PatientAppointment,
} from '../data/appointmentsData';

interface ScheduleModalProps {
  isOpen: boolean;
  initialDayIndex?: number;
  patientName: string;
  isAdminMode?: boolean;
  availableSlots: ClinicSlot[];
  onClose: () => void;
  onBookAppointments: (newItems: PatientAppointment[]) => void;
}

const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

const QUICK_ARRIVALS = [
  { label: '8:00 AM', mins: 480 },
  { label: '8:50 AM', mins: 530 },
  { label: '1:00 PM', mins: 780 },
];

function compactTimeRange(startMins: number, durationMins: number): string {
  const startStr = formatMinutesTo12Hour(startMins).replace(/^0/, '');
  const endStr = formatMinutesTo12Hour(startMins + durationMins).replace(
    /^0/,
    '',
  );
  const startPeriod = startStr.slice(-2);
  const endPeriod = endStr.slice(-2);
  if (startPeriod === endPeriod) {
    return `${startStr.slice(0, -3)} - ${endStr}`;
  }
  return `${startStr} - ${endStr}`;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  initialDayIndex = 0,
  patientName,
  isAdminMode = false,
  availableSlots,
  onClose,
  onBookAppointments,
}) => {
  const [requiredDepts, setRequiredDepts] = useState<string[]>([]);
  const [arrivalMins, setArrivalMins] = useState<number>(480);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(initialDayIndex);
  const [deptStripOpen, setDeptStripOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'slots' | 'doctors' | 'optimal'>(
    'slots',
  );
  const [selectedRank, setSelectedRank] = useState<number>(1);
  const [showProofDetails, setShowProofDetails] = useState<boolean>(false);

  const [engine1, setEngine1] = useState<Engine1Result | null>(null);
  const [engine2, setEngine2] = useState<Engine2Result | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [optimizingOrder, setOptimizingOrder] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedDayIndex(initialDayIndex);
      setRequiredDepts([]);
      setArrivalMins(480);
      setSearchQuery('');
      setSelectedDoctor('ALL');
      setViewMode('slots');
      setDeptStripOpen(false);
      setShowProofDetails(false);
      setEngine1(null);
      setEngine2(null);
      setFeedback(null);
    }
  }, [isOpen, initialDayIndex]);

  // Day-accurate slots for Engine 1 & Engine 2 based on selectedDayIndex
  const engineInputSlots = useMemo(() => {
    const daySlots = availableSlots.filter(
      (s) => (s.dayIndex ?? 0) === selectedDayIndex,
    );
    if (selectedDoctor === 'ALL') return daySlots;
    const doctorDept = daySlots.find(
      (s) => s.doctorName === selectedDoctor,
    )?.deptCode;
    if (!doctorDept) return daySlots;
    return daySlots.filter(
      (s) => s.deptCode !== doctorDept || s.doctorName === selectedDoctor,
    );
  }, [availableSlots, selectedDayIndex, selectedDoctor]);

  useEffect(() => {
    if (!isOpen) return;
    if (requiredDepts.length === 0) {
      setEngine1(null);
      setEngine2(null);
      return;
    }

    let cancelled = false;
    const runOptimizer = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requiredDepts,
            arrivalMins,
            customSlots: engineInputSlots,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setEngine1(data.engine1);
          setEngine2(data.engine2);
          setSelectedRank(1);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void runOptimizer();
    return () => {
      cancelled = true;
    };
  }, [isOpen, requiredDepts, arrivalMins, engineInputSlots]);

  const toggleDept = (code: string) => {
    setFeedback(null);
    setRequiredDepts((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const moveDept = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= requiredDepts.length) return;
    setRequiredDepts((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleOptimizeOrder = async () => {
    if (requiredDepts.length < 2 || requiredDepts.length > 5) return;
    setOptimizingOrder(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/optimize-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requiredDepts,
          arrivalMins,
          customSlots: engineInputSlots,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.bestDepts) {
        setRequiredDepts(data.bestDepts);
        setEngine1(data.engine1);
        setEngine2(data.engine2);
        setSelectedRank(1);
        setViewMode('optimal');
        if (data.engine2?.status === 'SUCCESS') {
          setFeedback(
            `Evaluated ${data.testedOrdersCount} orderings — best sequence achieves ${data.engine2.totalWaitMins}m wait.`,
          );
        }
      }
    } finally {
      setOptimizingOrder(false);
    }
  };

  const activeSequence: EvaluatedScheduleSummary | null =
    engine2?.status === 'SUCCESS'
      ? engine2.evaluatedSchedules.find((s) => s.rank === selectedRank) ??
        engine2.evaluatedSchedules[0] ??
        null
      : null;

  const handleBookItinerary = (seq: EvaluatedScheduleSummary) => {
    const dayInfo = WEEK_DAYS[selectedDayIndex] ?? WEEK_DAYS[0];
    const items: PatientAppointment[] = seq.steps.map((step, i) => {
      const dept = DEPARTMENTS[step.slot.deptCode];
      return {
        id: `apt-${Date.now()}-${i}-${step.slot.slotId}`,
        patientName,
        title: dept?.shortName ?? step.slot.deptCode,
        deptCode: step.slot.deptCode,
        personInCharge:
          step.slot.doctorName ||
          DEPT_DOCTORS[step.slot.deptCode] ||
          'Patrick Dimandal',
        durationMins: step.slot.durationMins,
        dateLabel: dayInfo.shortDate,
        monthShort: 'NOV',
        dayNum: dayInfo.day,
        dayIndex: dayInfo.index,
        startMins: step.slot.startMins,
        timeLabel: step.slot.timeLabel.replace(/^0/, ''),
        status: isAdminMode ? 'Confirmed' : 'Pending',
        slotId: step.slot.slotId,
        waitMins: step.stepWaitMins,
      };
    });
    onBookAppointments(items);
    onClose();
  };

  const handleBookSingleSlot = (slot: ClinicSlot, dayIdx: number) => {
    const targetIdx = slot.dayIndex ?? dayIdx;
    const dayInfo = WEEK_DAYS[targetIdx] ?? WEEK_DAYS[0];
    const dept = DEPARTMENTS[slot.deptCode];
    const docName =
      slot.doctorName || DEPT_DOCTORS[slot.deptCode] || 'Patrick Dimandal';
    const newApt: PatientAppointment = {
      id: `apt-${Date.now()}-${slot.slotId}-${targetIdx}`,
      patientName,
      title: dept?.shortName ?? slot.deptCode,
      deptCode: slot.deptCode,
      personInCharge: docName,
      durationMins: slot.durationMins,
      dateLabel: dayInfo.shortDate,
      monthShort: 'NOV',
      dayNum: dayInfo.day,
      dayIndex: dayInfo.index,
      startMins: slot.startMins,
      timeLabel: slot.timeLabel.replace(/^0/, ''),
      status: isAdminMode ? 'Confirmed' : 'Pending',
      slotId: slot.slotId,
      waitMins: Math.max(0, slot.startMins - arrivalMins),
    };
    onBookAppointments([newApt]);
    setFeedback(
      `Scheduled ${dept?.shortName ?? slot.deptCode} with ${docName} (${dayInfo.shortDate} · ${slot.timeLabel.replace(/^0/, '')})${isAdminMode ? ' — Approved' : ' — Pending Admin Approval'}.`,
    );
  };

  const matchesSearchAndFilters = (s: ClinicSlot) => {
    if (s.startMins < arrivalMins) return false;
    if (requiredDepts.length > 0 && !requiredDepts.includes(s.deptCode)) {
      return false;
    }
    if (selectedDoctor !== 'ALL' && s.doctorName !== selectedDoctor) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const deptName = DEPARTMENTS[s.deptCode]?.shortName.toLowerCase() ?? '';
      return (
        s.doctorName.toLowerCase().includes(q) ||
        s.slotId.toLowerCase().includes(q) ||
        deptName.includes(q) ||
        s.deptCode.toLowerCase().includes(q)
      );
    }
    return true;
  };

  const getSlotsForDay = (dayIdx: number) =>
    [...availableSlots]
      .filter((s) => (s.dayIndex ?? 0) === dayIdx && matchesSearchAndFilters(s))
      .sort((a, b) => a.startMins - b.startMins);

  // Doctors with their slots across all dates (matching current search & arrival filters)
  const doctorsWithSlots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      { name: string; deptCode: string; specialty: string; slots: ClinicSlot[] }
    >();

    for (const slot of availableSlots) {
      if (slot.startMins < arrivalMins) continue;
      if (requiredDepts.length > 0 && !requiredDepts.includes(slot.deptCode)) {
        continue;
      }
      if (selectedDoctor !== 'ALL' && slot.doctorName !== selectedDoctor) {
        continue;
      }
      const docName =
        slot.doctorName || DEPT_DOCTORS[slot.deptCode] || 'Patrick Dimandal';
      const deptShort = DEPARTMENTS[slot.deptCode]?.shortName.toLowerCase() ?? '';
      if (
        q &&
        !docName.toLowerCase().includes(q) &&
        !deptShort.includes(q) &&
        !slot.deptCode.toLowerCase().includes(q)
      ) {
        continue;
      }

      const existing = map.get(docName);
      if (existing) {
        existing.slots.push(slot);
      } else {
        const meta = CLINIC_DOCTORS.find((d) => d.name === docName);
        map.set(docName, {
          name: docName,
          deptCode: slot.deptCode,
          specialty:
            meta?.specialty ??
            DEPARTMENTS[slot.deptCode]?.shortName ??
            'Outpatient Clinic',
          slots: [slot],
        });
      }
    }

    return Array.from(map.values()).map((doc) => ({
      ...doc,
      slots: [...doc.slots].sort((a, b) =>
        (a.dayIndex ?? 0) !== (b.dayIndex ?? 0)
          ? (a.dayIndex ?? 0) - (b.dayIndex ?? 0)
          : a.startMins - b.startMins,
      ),
    }));
  }, [availableSlots, arrivalMins, requiredDepts, selectedDoctor, searchQuery]);

  const primaryDay = WEEK_DAYS[selectedDayIndex] ?? WEEK_DAYS[0];
  const secondaryDay = WEEK_DAYS[(selectedDayIndex + 1) % WEEK_DAYS.length];
  const primaryDaySlots = getSlotsForDay(primaryDay.index);
  const secondaryDaySlots = getSlotsForDay(secondaryDay.index);

  const allDoctorNames = CLINIC_DOCTORS.map((d) => d.name);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="apple-schedule-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-xl p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
        >
          <motion.div
            key="apple-schedule-sheet"
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={APPLE_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1040px] rounded-[32px] bg-gradient-to-br from-white/92 via-[#F4F8FF]/90 to-white/94 backdrop-blur-3xl border border-white/95 shadow-[0_32px_90px_-18px_rgba(15,23,42,0.26),inset_0_1px_0_rgba(255,255,255,1)] overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Subtle Liquid Glass Ambient Orbs */}
            <div className="pointer-events-none absolute -top-24 right-12 w-72 h-72 rounded-full bg-blue-300/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-sky-200/25 blur-3xl" />

            <div className="relative z-10 p-6 sm:p-8 overflow-y-auto space-y-5">
              {/* Header + Segmented Apple Control */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="schedule-modal-title"
                    className="text-2xl font-bold text-slate-900 tracking-tight"
                  >
                    Schedule your appointment
                  </h2>
                  <p className="text-[13px] sm:text-sm text-slate-500 mt-0.5">
                    Pick a clinic department or attending doctor, then select a date &amp; slot.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="relative inline-flex p-1 rounded-2xl bg-slate-200/55 backdrop-blur-md border border-white/80">
                    {(
                      [
                        { id: 'slots', label: 'Slots' },
                        { id: 'doctors', label: 'By Doctor' },
                        { id: 'optimal', label: 'Optimal Plan' },
                      ] as const
                    ).map((tab) => {
                      const active = viewMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setViewMode(tab.id)}
                          className={`relative z-10 px-4 py-1.5 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'text-[#0A7AFF]'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="scheduleModalSegment"
                              transition={APPLE_SPRING}
                              className="absolute inset-0 bg-white rounded-xl shadow-[0_2px_8px_rgba(15,23,42,0.08)] border border-white"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="w-9 h-9 rounded-full bg-white/80 hover:bg-white border border-white shadow-xs text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>

              {/* Service Department Selector Glass Group */}
              <div className="space-y-2.5">
                <div className="h-12 px-4 rounded-2xl bg-white/85 backdrop-blur-xl border border-white/95 shadow-[0_4px_16px_-6px_rgba(15,23,42,0.07)] flex items-center gap-3 focus-within:ring-2 focus-within:ring-blue-500/30 transition-all">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Click the service department you need or search by doctor..."
                    className="flex-1 text-sm text-slate-800 placeholder:text-slate-400 bg-transparent focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <div className="w-px h-5 bg-slate-200/80" />
                  <button
                    type="button"
                    onClick={() => setDeptStripOpen((v) => !v)}
                    aria-expanded={deptStripOpen}
                    aria-label="Toggle service departments"
                    className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-600 hover:text-[#0A7AFF] rounded-lg transition-colors cursor-pointer"
                  >
                    <span>
                      {requiredDepts.length > 0
                        ? `Departments (${requiredDepts.length})`
                        : 'Departments'}
                    </span>
                    {deptStripOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Translucent Blue Glass Department Strip */}
                <AnimatePresence initial={false}>
                  {deptStripOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={APPLE_SPRING}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#E9F1FF]/75 backdrop-blur-xl border border-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          {Object.values(DEPARTMENTS).map((dept) => {
                            const idx = requiredDepts.indexOf(dept.code);
                            const isSelected = idx !== -1;
                            return (
                              <motion.button
                                key={dept.code}
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.96 }}
                                transition={APPLE_SPRING}
                                type="button"
                                onClick={() => toggleDept(dept.code)}
                                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-white text-slate-900 font-semibold shadow-[0_4px_12px_-4px_rgba(10,122,255,0.22)] border border-blue-200/80'
                                    : 'text-slate-700 hover:bg-white/60'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 shadow-2xs transition-colors ${
                                    isSelected
                                      ? 'bg-[#0A7AFF] text-white'
                                      : 'bg-[#0A7AFF]/90 text-white'
                                  }`}
                                >
                                  {isSelected ? idx + 1 : <Plus className="w-3.5 h-3.5" />}
                                </span>
                                <span>{dept.shortName}</span>
                              </motion.button>
                            );
                          })}
                        </div>

                        <AnimatePresence>
                          {requiredDepts.length >= 2 && (
                            <motion.button
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.92 }}
                              whileTap={{ scale: 0.96 }}
                              type="button"
                              onClick={() => void handleOptimizeOrder()}
                              disabled={optimizingOrder}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-b from-[#2B8CFF] to-[#006EE6] text-white text-xs font-semibold shadow-[0_6px_16px_-4px_rgba(10,122,255,0.45)] cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {optimizingOrder ? 'Optimizing…' : 'Auto-Optimize'}
                              </span>
                            </motion.button>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Clean Single-Row Date / Arrival / Doctor Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 bg-white/80 backdrop-blur-md border border-white rounded-xl px-3 h-9 shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-[#0A7AFF]" />
                      <select
                        aria-label="Primary visit date"
                        value={selectedDayIndex}
                        onChange={(e) =>
                          setSelectedDayIndex(Number(e.target.value))
                        }
                        className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                      >
                        {WEEK_DAYS.map((d) => (
                          <option key={d.index} value={d.index}>
                            {d.fullDate}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="inline-flex items-center gap-2 bg-white/80 backdrop-blur-md border border-white rounded-xl px-3 h-9 shadow-2xs">
                      <Clock className="w-3.5 h-3.5 text-[#0A7AFF]" />
                      <div className="hidden sm:flex items-center gap-1">
                        {QUICK_ARRIVALS.map((q) => (
                          <button
                            key={q.mins}
                            type="button"
                            onClick={() => setArrivalMins(q.mins)}
                            className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              arrivalMins === q.mins
                                ? 'bg-[#0A7AFF] text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                      <input
                        aria-label="Arrival time"
                        type="time"
                        value={minutesToTimeInput(arrivalMins)}
                        onChange={(e) => {
                          const m = parseTimeInputToMinutes(e.target.value);
                          if (m >= 0) setArrivalMins(m);
                        }}
                        className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none tabular-nums w-[82px]"
                      />
                    </div>

                    <div className="inline-flex items-center gap-2 bg-white/80 backdrop-blur-md border border-white rounded-xl px-3 h-9 shadow-2xs">
                      <Stethoscope className="w-3.5 h-3.5 text-[#0A7AFF]" />
                      <select
                        aria-label="Filter by available doctor"
                        value={selectedDoctor}
                        onChange={(e) => setSelectedDoctor(e.target.value)}
                        className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none max-w-[180px] cursor-pointer"
                      >
                        <option value="ALL">All Available Doctors</option>
                        {allDoctorNames.map((doc) => (
                          <option key={doc} value={doc}>
                            {doc}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Contextual Reorder Sequence (shown when 2+ procedures chosen) */}
                  <AnimatePresence>
                    {requiredDepts.length > 1 && (
                      <motion.div
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 8 }}
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        {requiredDepts.map((code, idx) => (
                          <div
                            key={code}
                            className="inline-flex items-center gap-1 bg-white/85 border border-white rounded-xl pl-2.5 pr-1.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs"
                          >
                            <span>
                              {idx + 1}. {DEPARTMENTS[code]?.shortName ?? code}
                            </span>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => moveDept(idx, -1)}
                                aria-label={`Move ${code} earlier`}
                                className="p-0.5 text-slate-400 hover:text-[#0A7AFF] cursor-pointer"
                              >
                                <ArrowLeft className="w-3 h-3" />
                              </button>
                            )}
                            {idx < requiredDepts.length - 1 && (
                              <button
                                type="button"
                                onClick={() => moveDept(idx, 1)}
                                aria-label={`Move ${code} later`}
                                className="p-0.5 text-slate-400 hover:text-[#0A7AFF] cursor-pointer"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <AnimatePresence>
                {feedback && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={APPLE_SPRING}
                    className="rounded-2xl bg-emerald-50/90 backdrop-blur-md border border-emerald-200/80 px-4 py-3 flex items-center justify-between gap-2 text-[13px] font-medium text-emerald-800"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>{feedback}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedback(null)}
                      className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Main 2-Column Workspace */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* LEFT COLUMN */}
                <div className="lg:col-span-7 flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900">
                      {viewMode === 'doctors'
                        ? 'Doctors Available'
                        : viewMode === 'optimal'
                          ? 'Optimal Visit Sequence'
                          : 'Slot Available'}
                    </h3>
                    {selectedDoctor !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedDoctor('ALL')}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#0A7AFF] text-xs font-semibold hover:bg-blue-100 cursor-pointer"
                      >
                        <span>{selectedDoctor}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <AnimatePresence mode="wait">
                    {/* View 1: Two-Column Date-Accurate Slot Available */}
                    {viewMode === 'slots' && (
                      <motion.div
                        key={`mode-slots-${selectedDayIndex}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={APPLE_SPRING}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
                      >
                        {[
                          { dayObj: primaryDay, slots: primaryDaySlots },
                          { dayObj: secondaryDay, slots: secondaryDaySlots },
                        ].map(({ dayObj, slots }) => (
                          <div key={dayObj.index} className="space-y-2.5">
                            <div className="flex items-center justify-between px-1">
                              <button
                                type="button"
                                onClick={() => setSelectedDayIndex(dayObj.index)}
                                className={`text-[13px] font-semibold cursor-pointer ${
                                  dayObj.index === selectedDayIndex
                                    ? 'text-[#0A7AFF]'
                                    : 'text-slate-700 hover:text-slate-900'
                                }`}
                              >
                                {dayObj.fullDate}
                              </button>
                              <span className="text-xs font-medium text-slate-400 tabular-nums">
                                {slots.length} open
                              </span>
                            </div>

                            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                              {slots.length === 0 ? (
                                <div className="apple-glass-subtle rounded-2xl p-5 text-center text-xs text-slate-400">
                                  No open slots on {dayObj.shortDate} after{' '}
                                  {formatMinutesTo12Hour(arrivalMins)}.
                                </div>
                              ) : (
                                slots.map((slot, sIdx) => (
                                  <motion.div
                                    key={`${dayObj.index}-${slot.slotId}`}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                      ...APPLE_SPRING,
                                      delay: Math.min(sIdx * 0.025, 0.2),
                                    }}
                                    whileHover={{ y: -1.5, scale: 1.008 }}
                                    className="rounded-2xl bg-white/88 backdrop-blur-md border border-white shadow-[0_4px_14px_-6px_rgba(15,23,42,0.07)] hover:border-blue-300/90 hover:shadow-[0_10px_24px_-8px_rgba(10,122,255,0.2)] px-4 py-3 flex items-center justify-between gap-2.5 transition-all"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">
                                          {compactTimeRange(
                                            slot.startMins,
                                            slot.durationMins,
                                          )}
                                        </span>
                                        <span className="text-[11px] font-semibold text-[#0A7AFF] bg-blue-50/90 px-2 py-0.5 rounded-md">
                                          {slot.deptCode}
                                        </span>
                                      </div>
                                      <div className="text-xs text-slate-500 truncate mt-0.5">
                                        {slot.doctorName ||
                                          DEPT_DOCTORS[slot.deptCode]}
                                      </div>
                                    </div>

                                    <motion.button
                                      whileHover={{ scale: 1.1 }}
                                      whileTap={{ scale: 0.9 }}
                                      type="button"
                                      onClick={() =>
                                        handleBookSingleSlot(slot, dayObj.index)
                                      }
                                      aria-label={`Book ${slot.slotId} with ${slot.doctorName} on ${dayObj.shortDate}`}
                                      title={`Appoint ${slot.doctorName}`}
                                      className="w-7 h-7 rounded-full bg-gradient-to-b from-[#2B8CFF] to-[#006EE6] text-white flex items-center justify-center shrink-0 shadow-[0_4px_10px_-2px_rgba(10,122,255,0.45)] cursor-pointer"
                                    >
                                      <Plus className="w-4 h-4" />
                                    </motion.button>
                                  </motion.div>
                                ))
                              )}
                            </div>
                          </div>
                        ))}
                      </motion.div>
                    )}

                    {/* View 2: By Doctor across varied dates & times */}
                    {viewMode === 'doctors' && (
                      <motion.div
                        key="mode-doctors"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={APPLE_SPRING}
                        className="space-y-3 max-h-[350px] overflow-y-auto pr-1"
                      >
                        {doctorsWithSlots.length === 0 ? (
                          <div className="apple-glass-subtle rounded-2xl p-6 text-center text-[13px] text-slate-400">
                            No doctors available matching current filters.
                          </div>
                        ) : (
                          doctorsWithSlots.map((doc, dIdx) => {
                            const deptInfo = DEPARTMENTS[doc.deptCode];
                            const isTargeted = selectedDoctor === doc.name;
                            const initials = doc.name
                              .split(' ')
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase();

                            return (
                              <motion.div
                                key={doc.name}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  ...APPLE_SPRING,
                                  delay: dIdx * 0.03,
                                }}
                                className={`rounded-2xl backdrop-blur-md border p-4 space-y-3 transition-all ${
                                  isTargeted
                                    ? 'bg-[#EEF5FF]/90 border-[#0A7AFF]/60 shadow-[0_8px_24px_-8px_rgba(10,122,255,0.2)]'
                                    : 'bg-white/88 border-white shadow-[0_4px_14px_-6px_rgba(15,23,42,0.06)] hover:border-blue-300/80'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-100 to-sky-50 border border-white text-[#0A7AFF] font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                                      {initials}
                                    </div>
                                    <div>
                                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                        <span>{doc.name}</span>
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#0A7AFF]">
                                          {deptInfo?.shortName ?? doc.deptCode}
                                        </span>
                                      </div>
                                      <div className="text-xs text-slate-500">
                                        {doc.specialty} · {deptInfo?.durationMins} min
                                      </div>
                                    </div>
                                  </div>

                                  <motion.button
                                    whileTap={{ scale: 0.95 }}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDoctor(
                                        isTargeted ? 'ALL' : doc.name,
                                      );
                                      if (
                                        !isTargeted &&
                                        !requiredDepts.includes(doc.deptCode)
                                      ) {
                                        setRequiredDepts((prev) => [
                                          ...prev,
                                          doc.deptCode,
                                        ]);
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                      isTargeted
                                        ? 'bg-[#0A7AFF] text-white'
                                        : 'bg-slate-100/90 hover:bg-blue-50 text-slate-700 hover:text-[#0A7AFF]'
                                    }`}
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>
                                      {isTargeted ? 'Pinned' : 'Pin Doctor'}
                                    </span>
                                  </motion.button>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {doc.slots.map((slot) => {
                                    const slotDay =
                                      WEEK_DAYS[slot.dayIndex ?? 0] ?? WEEK_DAYS[0];
                                    return (
                                      <motion.button
                                        whileHover={{ y: -1 }}
                                        whileTap={{ scale: 0.96 }}
                                        key={slot.slotId}
                                        type="button"
                                        onClick={() =>
                                          handleBookSingleSlot(
                                            slot,
                                            slot.dayIndex ?? selectedDayIndex,
                                          )
                                        }
                                        className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl border border-slate-200/70 bg-white/95 hover:border-[#0A7AFF] hover:bg-blue-50/40 text-xs font-semibold text-slate-800 transition-all cursor-pointer tabular-nums"
                                      >
                                        <span className="text-[11px] font-bold text-[#0A7AFF]">
                                          {slotDay.short} {slotDay.day}
                                        </span>
                                        <span>
                                          {compactTimeRange(
                                            slot.startMins,
                                            slot.durationMins,
                                          )}
                                        </span>
                                        <span className="w-5 h-5 rounded-full bg-gradient-to-b from-[#2B8CFF] to-[#006EE6] text-white flex items-center justify-center">
                                          <Plus className="w-3 h-3" />
                                        </span>
                                      </motion.button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            );
                          })
                        )}
                      </motion.div>
                    )}

                    {/* View 3: Optimal Multi-Procedure Sequence */}
                    {viewMode === 'optimal' && (
                      <motion.div
                        key="mode-optimal"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={APPLE_SPRING}
                        className="space-y-3"
                      >
                        {requiredDepts.length === 0 ? (
                          <div className="apple-glass-subtle rounded-2xl p-6 text-center space-y-2">
                            <div className="text-sm font-bold text-slate-800">
                              Select clinic departments above
                            </div>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              Tap one or more procedures in the Service Department strip to compute the lowest-wait sequence for {primaryDay.fullDate}.
                            </p>
                          </div>
                        ) : loading ? (
                          <div className="h-44 rounded-2xl bg-white/60 animate-pulse border border-white" />
                        ) : engine2?.status === 'SUCCESS' && activeSequence ? (
                          <>
                            {engine2.evaluatedSchedules.length > 1 && (
                              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                {engine2.evaluatedSchedules.map((ev) => {
                                  const active = ev.rank === activeSequence.rank;
                                  return (
                                    <button
                                      key={ev.rank}
                                      type="button"
                                      onClick={() => setSelectedRank(ev.rank)}
                                      className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                                        active
                                          ? 'text-white'
                                          : 'bg-white/80 text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      {active && (
                                        <motion.div
                                          layoutId="optimalRankPill"
                                          transition={APPLE_SPRING}
                                          className="absolute inset-0 bg-[#0A7AFF] rounded-xl shadow-[0_4px_12px_-3px_rgba(10,122,255,0.4)]"
                                        />
                                      )}
                                      <span className="relative z-10">
                                        {ev.isOptimal
                                          ? `#1 Optimal (${ev.totalWaitMins}m wait)`
                                          : `#${ev.rank} (${ev.totalWaitMins}m wait)`}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            <div className="rounded-2xl border border-white bg-[#EDF4FF]/80 backdrop-blur-xl p-4 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="text-sm font-bold text-slate-900">
                                    {primaryDay.fullDate} · Lowest Wait Sequence
                                  </div>
                                  <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                                    Total idle wait{' '}
                                    <span className="font-bold text-[#0A7AFF]">
                                      {activeSequence.totalWaitMins} mins
                                    </span>{' '}
                                    · Finishes {activeSequence.finishLabel}
                                  </div>
                                </div>

                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  type="button"
                                  onClick={() =>
                                    handleBookItinerary(activeSequence)
                                  }
                                  className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#2B8CFF] to-[#006EE6] text-white text-[13px] font-semibold shadow-[0_6px_16px_-4px_rgba(10,122,255,0.45)] cursor-pointer"
                                >
                                  {isAdminMode
                                    ? 'Book & Approve Plan'
                                    : 'Submit Plan'}
                                </motion.button>
                              </div>

                              <div className="space-y-2">
                                {activeSequence.steps.map((step) => (
                                  <div
                                    key={step.slot.slotId}
                                    className="rounded-xl bg-white/90 border border-white px-4 py-3 flex items-center justify-between gap-3 shadow-2xs"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-[#0A7AFF] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                          {step.stepNumber}
                                        </span>
                                        <span className="text-[13px] font-bold text-slate-900 truncate">
                                          {DEPARTMENTS[step.slot.deptCode]?.shortName}
                                        </span>
                                        <span className="text-[11px] text-slate-400">
                                          {step.slot.slotId}
                                        </span>
                                      </div>
                                      <div className="text-xs text-slate-500 mt-0.5 pl-7">
                                        {step.slot.doctorName ||
                                          DEPT_DOCTORS[step.slot.deptCode]}
                                      </div>
                                    </div>

                                    <div className="text-right shrink-0 tabular-nums">
                                      <div className="text-[13px] font-bold text-slate-900">
                                        {step.timeRange}
                                      </div>
                                      <div className="text-[11px] font-semibold text-[#0A7AFF]">
                                        {step.stepWaitMins === 0
                                          ? '0m wait'
                                          : `+${step.stepWaitMins}m wait`}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-2xl bg-amber-50/90 backdrop-blur-md border border-amber-200 p-4 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 text-[13px] text-amber-900">
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <div className="font-bold">
                                  No valid sequence on {primaryDay.shortDate} in this order
                                </div>
                                <div className="text-xs mt-0.5">
                                  {engine1?.status === 'ERROR'
                                    ? engine1.errorMessage
                                    : engine2?.errorMessage}
                                </div>
                              </div>
                            </div>
                            {requiredDepts.length >= 2 && (
                              <button
                                type="button"
                                onClick={() => void handleOptimizeOrder()}
                                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Find Best Order
                              </button>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* RIGHT COLUMN: Apple Liquid Glass ALGORITHM INFO Card */}
                <div className="lg:col-span-5">
                  <div className="h-full apple-glass rounded-[24px] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60">
                        <span className="text-xs font-bold tracking-wider text-[#0A7AFF] uppercase">
                          ALGORITHM INFO · {primaryDay.short.toUpperCase()} {primaryDay.day}
                        </span>
                        {requiredDepts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowProofDetails((v) => !v)}
                            aria-expanded={showProofDetails}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                              showProofDetails
                                ? 'bg-[#0A7AFF] text-white'
                                : 'bg-white/80 hover:bg-blue-50 text-slate-600 hover:text-[#0A7AFF]'
                            }`}
                          >
                            <Info className="w-3.5 h-3.5" />
                            <span>
                              {showProofDetails ? 'Hide Proof' : 'Proof'}
                            </span>
                          </button>
                        )}
                      </div>

                      <AnimatePresence mode="wait">
                        {requiredDepts.length === 0 ? (
                          <motion.div
                            key="algo-empty"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={APPLE_SPRING}
                            className="rounded-2xl bg-white/80 border border-white p-4 text-[13px] text-slate-600 space-y-2 shadow-2xs"
                          >
                            <div className="font-semibold text-slate-900">
                              Ready to compute
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Select one or more clinic departments above to compute live Fundamental Counting Principle, Permutations &amp; Combinations, Recursive Wait, and Mathematical Induction verification for {primaryDay.fullDate}.
                            </p>
                          </motion.div>
                        ) : engine1?.status === 'ERROR' || !engine1 ? (
                          <motion.div
                            key="algo-error"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={APPLE_SPRING}
                            className="rounded-2xl bg-white/80 border border-white p-4 text-[13px] text-slate-600 space-y-1 shadow-2xs"
                          >
                            <div className="font-semibold text-slate-900">
                              Guard Triggered
                            </div>
                            <p className="text-xs text-slate-500">
                              {engine1?.errorMessage ?? 'Checking open capacity...'}
                            </p>
                          </motion.div>
                        ) : (
                          <motion.div
                            key={`algo-stats-${requiredDepts.join('-')}-${selectedRank}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={APPLE_SPRING}
                            className="space-y-2.5"
                          >
                            {/* 01 FCP */}
                            <div className="rounded-2xl bg-white/85 border border-white p-3 space-y-1 shadow-2xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                                  01 · FCP (∏ m_k)
                                </span>
                                <span className="text-[13px] font-bold text-slate-900 tabular-nums">
                                  {engine1.fcpTotal.toLocaleString()} raw
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 tabular-nums truncate">
                                {engine1.fcpCalculation}
                              </div>
                            </div>

                            {/* 02 P & C */}
                            <div className="grid grid-cols-2 gap-2">
                              <div className="rounded-2xl bg-white/85 border border-white p-3 shadow-2xs">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">
                                  02 · P({engine1.eligibleSlotCount},{requiredDepts.length})
                                </span>
                                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                                  {engine1.permutationTotal.toLocaleString()}
                                </div>
                                <div className="text-[11px] font-semibold text-[#0A7AFF] tabular-nums">
                                  {engine1.validCount} valid chains
                                </div>
                              </div>

                              <div className="rounded-2xl bg-white/85 border border-white p-3 shadow-2xs">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">
                                  C({engine1.eligibleSlotCount},{requiredDepts.length})
                                </span>
                                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                                  {engine1.combinationTotal.toLocaleString()}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  unordered sets
                                </div>
                              </div>
                            </div>

                            {/* 03 Recursive Wait */}
                            <div className="rounded-2xl bg-white/85 border border-white overflow-hidden shadow-2xs">
                              <div className="px-3 py-2 border-b border-slate-200/50 flex items-center justify-between">
                                <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                                  03 · Recursive Wait (W_k)
                                </span>
                                <span className="text-xs font-bold text-[#0A7AFF] tabular-nums">
                                  {engine2?.status === 'SUCCESS'
                                    ? `W_r = ${engine2.totalWaitMins}m`
                                    : 'No match'}
                                </span>
                              </div>

                              {engine2?.status === 'SUCCESS' && activeSequence ? (
                                <div className="divide-y divide-slate-200/40 text-xs">
                                  <div className="grid grid-cols-[48px_1fr_54px] px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase bg-white/40">
                                    <span>Step</span>
                                    <span>Dept · Time</span>
                                    <span className="text-right">Wait</span>
                                  </div>
                                  {activeSequence.steps.map((st) => (
                                    <div
                                      key={st.slot.slotId}
                                      className="grid grid-cols-[48px_1fr_54px] items-center px-3 py-2 tabular-nums"
                                    >
                                      <span className="font-bold text-slate-700">
                                        W_{st.stepNumber}
                                      </span>
                                      <span className="text-slate-600 truncate">
                                        {st.slot.deptCode} ·{' '}
                                        {st.slot.timeLabel.replace(/^0/, '')}
                                      </span>
                                      <span className="text-right font-semibold text-slate-900">
                                        +{st.stepWaitMins}m
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="px-3 py-2.5 text-xs text-amber-700">
                                  {engine2?.errorMessage ??
                                    'Tap Auto-Optimize to find valid order.'}
                                </div>
                              )}
                            </div>

                            {/* 04 Mathematical & Structural Induction */}
                            <div className="rounded-2xl bg-white/85 border border-white p-3 space-y-1.5 shadow-2xs">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                                  04 · Induction
                                </span>
                                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50/90 px-2.5 py-0.5 rounded-full">
                                  {engine2?.status === 'SUCCESS'
                                    ? 'Verified'
                                    : 'Pending'}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs pt-0.5 tabular-nums">
                                <div className="text-slate-500">Base Case (k=1)</div>
                                <div className="text-right font-semibold text-slate-800">
                                  W₁ ≥ 0
                                </div>
                                <div className="text-slate-500">Inductive Step</div>
                                <div className="text-right font-semibold text-slate-800">
                                  W_k ≥ W_(k-1)
                                </div>
                                <div className="text-slate-500">Structural List L</div>
                                <div className="text-right font-semibold text-slate-800">
                                  Conflict-free
                                </div>
                              </div>

                              <AnimatePresence initial={false}>
                                {showProofDetails &&
                                  engine2?.status === 'SUCCESS' && (
                                    <motion.div
                                      initial={{ opacity: 0, height: 0 }}
                                      animate={{ opacity: 1, height: 'auto' }}
                                      exit={{ opacity: 0, height: 0 }}
                                      transition={APPLE_SPRING}
                                      className="overflow-hidden pt-2 mt-1.5 border-t border-slate-200/60 space-y-2 text-[11px] text-slate-600 leading-relaxed"
                                    >
                                      {engine2.structuralInduction && (
                                        <div className="space-y-1">
                                          <div className="font-bold text-slate-800">
                                            Structural Induction
                                          </div>
                                          <p>{engine2.structuralInduction.basisStep}</p>
                                          <p>
                                            {engine2.structuralInduction.structuralStep}
                                          </p>
                                          <p className="font-semibold text-[#0A7AFF]">
                                            {engine2.structuralInduction.conclusion}
                                          </p>
                                        </div>
                                      )}
                                      <div className="space-y-1 pt-1 border-t border-slate-200/50">
                                        <div className="font-bold text-slate-800">
                                          Mathematical Induction
                                        </div>
                                        <p className="whitespace-pre-line">
                                          {engine2.inductionProofSummary}
                                        </p>
                                      </div>
                                    </motion.div>
                                  )}
                              </AnimatePresence>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Apple Glossy Pill Buttons */}
                    <div className="space-y-2 pt-1">
                      {activeSequence && (
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => handleBookItinerary(activeSequence)}
                          className="w-full h-11 rounded-2xl bg-white/95 hover:bg-white border border-white text-[#0A7AFF] text-[13px] font-bold shadow-xs transition-all cursor-pointer"
                        >
                          {isAdminMode
                            ? `Book & Approve Optimal (${activeSequence.totalWaitMins}m wait)`
                            : `Submit Optimal Sequence (${activeSequence.totalWaitMins}m wait)`}
                        </motion.button>
                      )}
                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        onClick={onClose}
                        className="w-full h-11 rounded-2xl bg-gradient-to-b from-[#2B8CFF] to-[#006EE6] text-white text-sm font-semibold shadow-[0_10px_24px_-6px_rgba(10,122,255,0.55),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all cursor-pointer"
                      >
                        Exit
                      </motion.button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
