import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, Play, RefreshCw } from 'lucide-react';
import type { PatientAppointment, QueueState } from '../data/appointmentsData';
import type { TestCaseRun } from '../engine/types';

interface QueueViewProps {
  appointments: PatientAppointment[];
  queueState: QueueState;
  checkedInIds: Set<string>;
  onCheckIn: (id: string) => void;
  onOpenBooking: () => void;
}

const SPRING = {
  type: 'spring' as const,
  stiffness: 350,
  damping: 30,
};

export const QueueView: React.FC<QueueViewProps> = ({
  appointments,
  queueState,
  checkedInIds,
  onCheckIn,
  onOpenBooking,
}) => {
  const [showEngineTests, setShowEngineTests] = useState<boolean>(false);
  const [testViewMode, setTestViewMode] = useState<'cards' | 'console'>('cards');
  const [testResults, setTestResults] = useState<TestCaseRun[]>([]);
  const [plainTextReport, setPlainTextReport] = useState<string>('');
  const [loadingTests, setLoadingTests] = useState<boolean>(false);

  const nextConfirmed =
    appointments.find((a) => a.status === 'Confirmed') ?? appointments[0];
  const isCheckedIn = nextConfirmed ? checkedInIds.has(nextConfirmed.id) : false;
  const patientsAhead = Math.max(
    0,
    queueState.totalIssued - queueState.nowServing,
  );
  const estimatedQueueWait =
    patientsAhead * 3 + (nextConfirmed?.waitMins ?? 0);

  const loadTests = async () => {
    setLoadingTests(true);
    try {
      const res = await fetch('/api/tests');
      if (res.ok) {
        const data = await res.json();
        setTestResults(data.results ?? []);
        setPlainTextReport(data.plainTextReport ?? '');
      }
    } finally {
      setLoadingTests(false);
    }
  };

  useEffect(() => {
    if (showEngineTests && testResults.length === 0) {
      void loadTests();
    }
  }, [showEngineTests, testResults.length]);

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Queue
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            A calmer arrival, from check-in to your consultation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {queueState.autoAdvanceEnabled && (
            <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
              Auto-Queue Live ({queueState.intervalSeconds}s)
            </span>
          )}
          {nextConfirmed && !isCheckedIn && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onCheckIn(nextConfirmed.id)}
              className="px-4 py-2 text-[13px] font-semibold text-white bg-[#0A7AFF] hover:bg-blue-600 rounded-2xl shadow-sm transition-colors cursor-pointer"
            >
              Check In Now
            </motion.button>
          )}
          <button
            type="button"
            onClick={() => setShowEngineTests((v) => !v)}
            aria-expanded={showEngineTests}
            aria-label="Toggle Discrete Structures 2 Engine Verification"
            title="Inspect Discrete Structures 2 verification tests"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-all cursor-pointer ${
              showEngineTests
                ? 'bg-[#0A7AFF] border-[#0A7AFF] text-white shadow-xs'
                : 'apple-glass text-slate-600 hover:text-blue-600'
            }`}
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main 2-Card Hero Grid matching Figma */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        <motion.div
          whileHover={{ y: -2 }}
          transition={SPRING}
          className="md:col-span-4 apple-glass rounded-3xl p-6 sm:p-7 flex flex-col justify-between min-h-[195px]"
        >
          <span className="text-[13px] font-medium text-slate-400">On-Queue</span>
          <motion.div
            key={queueState.nowServing}
            initial={{ opacity: 0.5, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={SPRING}
            className="text-6xl font-bold text-[#0A7AFF] tracking-tight tabular-nums my-auto pt-2"
          >
            {queueState.nowServing}
          </motion.div>
          <span className="text-xs text-slate-400 tabular-nums">
            {queueState.totalIssued === 0
              ? 'Queue idle — no active tickets'
              : patientsAhead === 0
                ? 'Now serving active ticket'
                : `${patientsAhead} ahead · ~${estimatedQueueWait} mins est. wait`}
          </span>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={SPRING}
          className="md:col-span-8 apple-blue-glass text-white rounded-3xl p-6 sm:p-7 flex flex-col justify-between min-h-[195px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-blue-100">Your status</span>
            <span className="px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold">
              {isCheckedIn ? 'Checked In' : 'Awaiting Arrival'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-10 my-auto py-2">
            <motion.div
              key={queueState.totalIssued}
              initial={{ opacity: 0.6, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING}
              className="text-6xl font-bold tracking-tight tabular-nums"
            >
              {queueState.totalIssued}
            </motion.div>

            <div className="hidden sm:block w-px h-14 bg-white/25" />

            <div>
              <div className="text-xs text-blue-100">Next visit</div>
              {nextConfirmed ? (
                <div className="text-base sm:text-lg font-medium text-white mt-0.5">
                  {nextConfirmed.dateLabel
                    .replace('Mon,', 'Monday,')
                    .replace('Tue,', 'Tuesday,')}{' '}
                  · {nextConfirmed.timeLabel}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenBooking}
                  className="text-sm font-semibold underline mt-1 cursor-pointer"
                >
                  Book a clinic slot →
                </button>
              )}
            </div>
          </div>

          <div className="text-[11px] text-blue-100/90">
            {nextConfirmed
              ? `${nextConfirmed.title} with ${nextConfirmed.personInCharge}`
              : 'No active check-in scheduled'}
          </div>
        </motion.div>
      </div>

      {/* Expandable DS2 Verification Suite */}
      <AnimatePresence initial={false}>
        {showEngineTests && (
          <motion.div
            key="ds2-panel"
            initial={{ opacity: 0, height: 0, y: 8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: 8 }}
            transition={SPRING}
            className="overflow-hidden"
          >
            <div className="apple-glass rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  vacanTEE_DS2 Repository Verification (HomeController.Test)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Demonstrating FCP, Permutations &amp; Combinations, Recursive Definitions &amp; Structural Induction, and Mathematical Induction
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 bg-slate-100 rounded-xl text-xs font-semibold">
                  {(
                    [
                      { id: 'cards', label: 'Test Cases' },
                      { id: 'console', label: '/Home/Test Output' },
                    ] as const
                  ).map((mode) => {
                    const active = testViewMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setTestViewMode(mode.id)}
                        className={`relative px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                          active ? 'text-[#0A7AFF]' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.div
                            layoutId="queueTestTabPill"
                            transition={SPRING}
                            className="absolute inset-0 bg-white rounded-lg shadow-2xs"
                          />
                        )}
                        <span className="relative z-10">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => void loadTests()}
                  disabled={loadingTests}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white/80 hover:bg-white border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingTests ? 'animate-spin' : ''}`}
                  />
                  <span>Re-run Tests</span>
                </button>
              </div>
            </div>

            {testViewMode === 'console' ? (
              <div className="p-6 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre">
                {plainTextReport || 'Running HomeController.Test()...'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/50">
                {testResults.map((tc) => (
                  <div
                    key={tc.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {tc.passed ? 'PASS' : 'FAIL'}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {tc.id}
                        </span>
                        <span className="text-xs font-semibold text-slate-700">
                          {tc.name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {tc.engine1.status === 'ERROR'
                          ? `Guard: ${tc.engine1.errorMessage}`
                          : `${tc.engine1.fcpCalculation} | ${tc.engine1.permutationCalculation} | ${tc.engine1.combinationCalculation}`}
                      </p>
                    </div>

                    {tc.engine2.status === 'SUCCESS' && (
                      <div className="text-xs font-semibold text-blue-700 shrink-0 tabular-nums">
                        Wait W_r = {tc.engine2.totalWaitMins} mins
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="px-6 py-3 bg-white/40 border-t border-slate-200/60 flex items-center justify-between text-xs text-slate-500">
              <span>Want to schedule with the DS2 optimizer?</span>
              <button
                type="button"
                onClick={onOpenBooking}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                <Play className="w-3 h-3" />
                <span>Open Schedule Optimizer</span>
              </button>
            </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
