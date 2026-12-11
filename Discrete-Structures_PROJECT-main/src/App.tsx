import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Calendar,
  ClipboardList,
  Home,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Menu,
  SlidersHorizontal,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { DEPARTMENTS, getOpenSlots } from './engine/clinicMockData';
import type { ClinicSlot } from './engine/types';
import {
  DEPT_DOCTORS,
  INITIAL_APPOINTMENTS,
  INITIAL_QUEUE_STATE,
  INITIAL_TICKETS,
  WEEK_DAYS,
  type AuthUser,
  type ClinicNotification,
  type PatientAppointment,
  type QueueState,
  type ScheduleTicket,
} from './data/appointmentsData';
import { AuthView } from './components/AuthView';
import { HomeView } from './components/HomeView';
import { ScheduleView } from './components/ScheduleView';
import { AppointmentsView } from './components/AppointmentsView';
import { QueueView } from './components/QueueView';
import { ScheduleModal } from './components/ScheduleModal';
import { AdminView, type AdminSection } from './components/AdminView';
import { NotificationPanel } from './components/NotificationPanel';

type PatientTab = 'home' | 'schedule' | 'appointments' | 'queue';

const PATIENT_NAV_ITEMS: Array<{
  id: PatientTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'schedule', label: 'Schedule', icon: Calendar },
  { id: 'appointments', label: 'Appointments', icon: ClipboardList },
  { id: 'queue', label: 'Queue', icon: ListFilter },
];

const ADMIN_NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tickets', label: 'Tickets', icon: Ticket },
  { id: 'queue', label: 'Queue Control', icon: Users },
  { id: 'slots', label: 'OPD Slots', icon: SlidersHorizontal },
];

const AUTH_STORAGE_KEY = 'vacantee_auth_session_v4';
const APPOINTMENTS_STORAGE_KEY = 'vacantee_appointments_v4';
const TICKETS_STORAGE_KEY = 'vacantee_tickets_v4';
const QUEUE_STORAGE_KEY = 'vacantee_queue_state_v4';
const CHECKED_IN_STORAGE_KEY = 'vacantee_checked_in_v4';
const SLOTS_STORAGE_KEY = 'vacantee_slots_v4';
const DISABLED_SLOTS_STORAGE_KEY = 'vacantee_disabled_slots_v4';
const NOTIFICATIONS_STORAGE_KEY = 'vacantee_notifications_v4';

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function loadInitialUser(): AuthUser | null {
  const parsed = loadJson<AuthUser | null>(AUTH_STORAGE_KEY, null);
  if (
    parsed &&
    typeof parsed.name === 'string' &&
    (parsed.role === 'Patient' || parsed.role === 'Admin')
  ) {
    return parsed;
  }
  return null;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() =>
    loadInitialUser(),
  );
  const [activeTab, setActiveTab] = useState<PatientTab>('home');
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');

  const [appointments, setAppointments] = useState<PatientAppointment[]>(() =>
    loadJson<PatientAppointment[]>(
      APPOINTMENTS_STORAGE_KEY,
      INITIAL_APPOINTMENTS,
    ),
  );
  const [tickets, setTickets] = useState<ScheduleTicket[]>(() =>
    loadJson<ScheduleTicket[]>(TICKETS_STORAGE_KEY, INITIAL_TICKETS),
  );
  const [queueState, setQueueState] = useState<QueueState>(() =>
    loadJson<QueueState>(QUEUE_STORAGE_KEY, INITIAL_QUEUE_STATE),
  );
  const [checkedInIds, setCheckedInIds] = useState<Set<string>>(() => {
    const stored = loadJson<string[]>(CHECKED_IN_STORAGE_KEY, []);
    return new Set(Array.isArray(stored) ? stored : []);
  });
  const [allSlots, setAllSlots] = useState<ClinicSlot[]>(() => {
    const defaults = getOpenSlots();
    const defaultById = new Map(defaults.map((s) => [s.slotId, s]));
    const stored = loadJson<ClinicSlot[]>(SLOTS_STORAGE_KEY, defaults);
    return stored.map((s) => {
      const def = defaultById.get(s.slotId);
      return {
        ...s,
        dayIndex: s.dayIndex ?? def?.dayIndex ?? 0,
        doctorName:
          s.doctorName ||
          def?.doctorName ||
          DEPT_DOCTORS[s.deptCode] ||
          'Patrick Dimandal',
      };
    });
  });
  const [disabledSlotIds, setDisabledSlotIds] = useState<Set<string>>(() => {
    const stored = loadJson<string[]>(DISABLED_SLOTS_STORAGE_KEY, []);
    return new Set(Array.isArray(stored) ? stored : []);
  });
  const [notifications, setNotifications] = useState<ClinicNotification[]>(() =>
    loadJson<ClinicNotification[]>(NOTIFICATIONS_STORAGE_KEY, []),
  );

  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [modalInitialDay, setModalInitialDay] = useState<number>(0);
  const [highlightedAppointmentId, setHighlightedAppointmentId] = useState<
    string | null
  >(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const availableSlots = useMemo(
    () => allSlots.filter((s) => !disabledSlotIds.has(s.slotId)),
    [allSlots, disabledSlotIds],
  );

  // Sync persistent state
  useEffect(() => {
    saveJson(APPOINTMENTS_STORAGE_KEY, appointments);
  }, [appointments]);

  useEffect(() => {
    saveJson(TICKETS_STORAGE_KEY, tickets);
  }, [tickets]);

  useEffect(() => {
    saveJson(QUEUE_STORAGE_KEY, queueState);
  }, [queueState]);

  useEffect(() => {
    saveJson(CHECKED_IN_STORAGE_KEY, Array.from(checkedInIds));
  }, [checkedInIds]);

  useEffect(() => {
    saveJson(SLOTS_STORAGE_KEY, allSlots);
  }, [allSlots]);

  useEffect(() => {
    saveJson(DISABLED_SLOTS_STORAGE_KEY, Array.from(disabledSlotIds));
  }, [disabledSlotIds]);

  useEffect(() => {
    saveJson(NOTIFICATIONS_STORAGE_KEY, notifications);
  }, [notifications]);

  // Automated Queue progression loop when Admin enables Auto-Queue
  useEffect(() => {
    if (!queueState.autoAdvanceEnabled) return;
    const ms = Math.max(2, queueState.intervalSeconds) * 1000;
    const timer = window.setInterval(() => {
      setQueueState((prev) => {
        if (!prev.autoAdvanceEnabled) return prev;
        if (prev.nowServing >= prev.totalIssued) {
          return {
            ...prev,
            autoAdvanceEnabled: false,
            lastUpdatedLabel: 'Queue caught up',
          };
        }
        return {
          ...prev,
          nowServing: prev.nowServing + 1,
          lastUpdatedLabel: new Date().toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
          }),
        };
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [queueState.autoAdvanceEnabled, queueState.intervalSeconds]);

  const actingDoctorName =
    currentUser?.doctorName || currentUser?.name || 'Adriel Pajaron';

  const pushNotification = (
    item: Omit<ClinicNotification, 'id' | 'timestamp' | 'read'>,
  ) => {
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    const entry: ClinicNotification = {
      ...item,
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: nowLabel,
      read: false,
    };
    setNotifications((prev) => [entry, ...prev].slice(0, 40));
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  };

  const handleClearNotifications = () => {
    setNotifications([]);
  };

  const handleSwitchActiveDoctor = (doctorName: string) => {
    setCurrentUser((prev) => {
      if (!prev || prev.role !== 'Admin') return prev;
      const updated: AuthUser = {
        ...prev,
        name: doctorName,
        doctorName,
      };
      try {
        if (localStorage.getItem(AUTH_STORAGE_KEY)) {
          saveJson(AUTH_STORAGE_KEY, updated);
        }
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleAuthenticate = (user: AuthUser, remember: boolean) => {
    setCurrentUser(user);
    setActiveTab('home');
    setAdminSection('overview');
    if (remember) {
      saveJson(AUTH_STORAGE_KEY, user);
    }
  };

  const handleSignOut = () => {
    setCurrentUser(null);
    setActiveTab('home');
    setAdminSection('overview');
    setMobileMenuOpen(false);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleBookAppointments = (newItems: PatientAppointment[]) => {
    setAppointments((prev) => [...prev, ...newItems]);
    if (newItems.length > 0) {
      setQueueState((prev) => ({
        ...prev,
        totalIssued: prev.totalIssued + 1,
      }));
    }
  };

  const handleSelectAppointment = (apt: PatientAppointment) => {
    setHighlightedAppointmentId(apt.id);
    setActiveTab('appointments');
  };

  // Patients can only withdraw Pending appointments; Approved (Confirmed) require tickets
  const handleDeletePendingAppointment = (id: string) => {
    const target = appointments.find((a) => a.id === id);
    if (!target || target.status === 'Confirmed') return;
    setAppointments((prev) => prev.filter((a) => a.id !== id));
    setCheckedInIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleCheckIn = (id: string) => {
    setCheckedInIds((prev) => new Set(prev).add(id));
  };

  const applyApprovedTicketToAppointments = (
    currentList: PatientAppointment[],
    ticket: ScheduleTicket,
    approverName: string,
    overrideDayIndex?: number,
    overrideSlotId?: string,
  ): PatientAppointment[] => {
    if (ticket.requestType === 'Cancel') {
      return currentList.filter((a) => a.id !== ticket.appointmentId);
    }

    const dayIdx = overrideDayIndex ?? ticket.requestedDayIndex ?? 0;
    const slotId = overrideSlotId ?? ticket.requestedSlotId;
    const chosenDay = WEEK_DAYS[dayIdx] ?? WEEK_DAYS[0];
    const chosenSlot = allSlots.find((s) => s.slotId === slotId);

    return currentList.map((apt) => {
      if (apt.id !== ticket.appointmentId) return apt;
      if (!chosenSlot) {
        return {
          ...apt,
          dayIndex: chosenDay.index,
          dateLabel: chosenDay.shortDate,
          dayNum: chosenDay.day,
          status: 'Confirmed',
          approvedBy: approverName,
        };
      }
      const dept = DEPARTMENTS[chosenSlot.deptCode];
      return {
        ...apt,
        title: dept?.shortName ?? apt.title,
        deptCode: chosenSlot.deptCode,
        personInCharge:
          chosenSlot.doctorName ||
          DEPT_DOCTORS[chosenSlot.deptCode] ||
          apt.personInCharge,
        durationMins: chosenSlot.durationMins,
        dayIndex: chosenDay.index,
        dateLabel: chosenDay.shortDate,
        dayNum: chosenDay.day,
        startMins: chosenSlot.startMins,
        timeLabel: chosenSlot.timeLabel.replace(/^0/, ''),
        slotId: chosenSlot.slotId,
        status: 'Confirmed',
        approvedBy: approverName,
      };
    });
  };

  const canAutoApproveTicket = (
    ticket: ScheduleTicket,
    currentAppointments: PatientAppointment[],
    claimedKeys: Set<string>,
  ): boolean => {
    if (ticket.requestType === 'Cancel') return true;
    const slotId = ticket.requestedSlotId;
    if (!slotId) return false;
    const isSlotOpen = availableSlots.some((s) => s.slotId === slotId);
    if (!isSlotOpen) return false;

    const targetDay = ticket.requestedDayIndex ?? 0;
    const key = `${targetDay}:${slotId}`;
    if (claimedKeys.has(key)) return false;

    const requestedSlot = availableSlots.find((s) => s.slotId === slotId);
    if (!requestedSlot) return false;

    const reqStart = requestedSlot.startMins;
    const reqEnd = reqStart + requestedSlot.durationMins;

    const hasConflict = currentAppointments.some((apt) => {
      if (apt.id === ticket.appointmentId || apt.dayIndex !== targetDay) {
        return false;
      }
      const aptEnd = apt.startMins + apt.durationMins;
      return reqStart < aptEnd && reqEnd > apt.startMins;
    });

    return !hasConflict;
  };

  const handleFileTicket = (
    ticketInput: Omit<ScheduleTicket, 'id' | 'status' | 'createdAt'>,
  ) => {
    const newId = `TKT-${1000 + Math.floor(Math.random() * 9000)}`;
    const createdAt = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });

    const draftTicket: ScheduleTicket = {
      ...ticketInput,
      id: newId,
      status: 'Pending',
      createdAt: `Today, ${createdAt}`,
    };

    if (
      queueState.autoApproveTickets &&
      canAutoApproveTicket(draftTicket, appointments, new Set())
    ) {
      const autoApprover = 'Clinic Auto-Scheduler';
      const autoTicket: ScheduleTicket = {
        ...draftTicket,
        status: 'Approved',
        approvedBy: autoApprover,
        automated: true,
        adminNote: 'Automatically approved — no schedule conflict detected.',
      };
      setTickets((prev) => [autoTicket, ...prev]);
      setAppointments((prev) =>
        applyApprovedTicketToAppointments(prev, autoTicket, autoApprover),
      );
      pushNotification({
        title: `Ticket ${autoTicket.id} Approved`,
        message: `${autoTicket.requestType} for ${autoTicket.appointmentTitle} (${autoTicket.requestedSummary}).`,
        approvedBy: autoApprover,
        patientName: autoTicket.patientName,
        appointmentTitle: autoTicket.appointmentTitle,
        kind: 'ticket_approved',
      });
      if (autoTicket.requestType === 'Cancel') {
        setCheckedInIds((prev) => {
          const next = new Set(prev);
          next.delete(autoTicket.appointmentId);
          return next;
        });
      }
      return;
    }

    setTickets((prev) => [draftTicket, ...prev]);
  };

  // Admin handlers
  const handleApproveAppointment = (id: string) => {
    const target = appointments.find((a) => a.id === id);
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: 'Confirmed', approvedBy: actingDoctorName }
          : a,
      ),
    );
    if (target) {
      pushNotification({
        title: `${target.title} Approved`,
        message: `${target.patientName} · ${target.dateLabel} at ${target.timeLabel} (${target.durationMins}m).`,
        approvedBy: actingDoctorName,
        patientName: target.patientName,
        appointmentTitle: target.title,
        kind: 'approved',
      });
    }
  };

  const handleApproveAllPending = () => {
    const pendingList = appointments.filter((a) => a.status === 'Pending');
    setAppointments((prev) =>
      prev.map((a) =>
        a.status === 'Pending'
          ? { ...a, status: 'Confirmed', approvedBy: actingDoctorName }
          : a,
      ),
    );
    pendingList.forEach((apt) => {
      pushNotification({
        title: `${apt.title} Approved`,
        message: `${apt.patientName} · ${apt.dateLabel} at ${apt.timeLabel} (${apt.durationMins}m).`,
        approvedBy: actingDoctorName,
        patientName: apt.patientName,
        appointmentTitle: apt.title,
        kind: 'approved',
      });
    });
  };

  const handleApproveTicket = (
    ticketId: string,
    overrideDayIndex?: number,
    overrideSlotId?: string,
    adminNote?: string,
  ) => {
    const targetTicket = tickets.find((t) => t.id === ticketId);
    if (!targetTicket || targetTicket.status !== 'Pending') return;

    const finalDayIdx = overrideDayIndex ?? targetTicket.requestedDayIndex;
    const finalSlotId = overrideSlotId ?? targetTicket.requestedSlotId;
    const chosenSlot = allSlots.find((s) => s.slotId === finalSlotId);
    const chosenDay =
      finalDayIdx !== undefined ? WEEK_DAYS[finalDayIdx] : undefined;

    const updatedSummary =
      targetTicket.requestType === 'Cancel'
        ? targetTicket.requestedSummary
        : chosenDay && chosenSlot
          ? `${chosenDay.shortDate} · ${chosenSlot.timeLabel.replace(/^0/, '')} (${chosenSlot.slotId})`
          : targetTicket.requestedSummary;

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status: 'Approved',
              approvedBy: actingDoctorName,
              requestedDayIndex: finalDayIdx,
              requestedSlotId: finalSlotId,
              requestedStartMins:
                chosenSlot?.startMins ?? t.requestedStartMins,
              requestedSummary: updatedSummary,
              adminNote: adminNote ?? `Approved by Dr. ${actingDoctorName}.`,
            }
          : t,
      ),
    );

    setAppointments((prev) =>
      applyApprovedTicketToAppointments(
        prev,
        targetTicket,
        actingDoctorName,
        finalDayIdx,
        finalSlotId,
      ),
    );

    pushNotification({
      title: `Ticket ${targetTicket.id} Approved`,
      message: `${targetTicket.requestType} for ${targetTicket.appointmentTitle} (${updatedSummary}).`,
      approvedBy: actingDoctorName,
      patientName: targetTicket.patientName,
      appointmentTitle: targetTicket.appointmentTitle,
      kind: 'ticket_approved',
    });

    if (targetTicket.requestType === 'Cancel') {
      setCheckedInIds((prev) => {
        const next = new Set(prev);
        next.delete(targetTicket.appointmentId);
        return next;
      });
    }
  };

  const handleDeclineTicket = (ticketId: string, adminNote?: string) => {
    const targetTicket = tickets.find((t) => t.id === ticketId);
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status: 'Declined',
              approvedBy: actingDoctorName,
              adminNote:
                adminNote ??
                `Declined by Dr. ${actingDoctorName}.`,
            }
          : t,
      ),
    );
    if (targetTicket) {
      pushNotification({
        title: `Ticket ${targetTicket.id} Declined`,
        message: `${targetTicket.requestType} for ${targetTicket.appointmentTitle}.`,
        approvedBy: actingDoctorName,
        patientName: targetTicket.patientName,
        appointmentTitle: targetTicket.appointmentTitle,
        kind: 'ticket_declined',
      });
    }
  };

  const handleRunAutoApprovalBatch = (): number => {
    let workingAppointments = [...appointments];
    const claimedKeys = new Set<string>();
    let processedCount = 0;

    const updatedTickets = tickets.map((t) => {
      if (t.status !== 'Pending') return t;
      if (canAutoApproveTicket(t, workingAppointments, claimedKeys)) {
        if (t.requestedSlotId) {
          claimedKeys.add(`${t.requestedDayIndex ?? 0}:${t.requestedSlotId}`);
        }
        workingAppointments = applyApprovedTicketToAppointments(
          workingAppointments,
          t,
          actingDoctorName,
        );
        processedCount += 1;
        pushNotification({
          title: `Ticket ${t.id} Auto-Approved`,
          message: `${t.requestType} for ${t.appointmentTitle} (${t.requestedSummary}).`,
          approvedBy: actingDoctorName,
          patientName: t.patientName,
          appointmentTitle: t.appointmentTitle,
          kind: 'ticket_approved',
        });
        return {
          ...t,
          status: 'Approved' as const,
          approvedBy: actingDoctorName,
          automated: true,
          adminNote: `Batch auto-approved under Dr. ${actingDoctorName} without OPD slot conflict.`,
        };
      }
      return t;
    });

    if (processedCount > 0) {
      setTickets(updatedTickets);
      setAppointments(workingAppointments);
    }
    return processedCount;
  };

  const handleToggleAutoApproveTickets = () => {
    setQueueState((prev) => ({
      ...prev,
      autoApproveTickets: !prev.autoApproveTickets,
    }));
  };

  const handleUpdateQueueState = (patch: Partial<QueueState>) => {
    setQueueState((prev) => ({
      ...prev,
      ...patch,
      lastUpdatedLabel: 'Just now',
    }));
  };

  const handleAdvanceQueue = () => {
    setQueueState((prev) => ({
      ...prev,
      nowServing: prev.nowServing + 1,
      totalIssued: Math.max(prev.totalIssued, prev.nowServing + 1),
      lastUpdatedLabel: 'Just now',
    }));
  };

  const handleResetQueue = () => {
    setQueueState(INITIAL_QUEUE_STATE);
  };

  const handleResetAllSystemData = () => {
    setAppointments([]);
    setTickets([]);
    setNotifications([]);
    setQueueState(INITIAL_QUEUE_STATE);
    setCheckedInIds(new Set());
    setAllSlots(getOpenSlots());
    setDisabledSlotIds(new Set());
  };

  const handleAutoCheckInAll = () => {
    const approvedIds = appointments
      .filter((a) => a.status === 'Confirmed')
      .map((a) => a.id);
    setCheckedInIds(new Set(approvedIds));
  };

  const handleOpenBooking = (dayIndex = 0) => {
    setModalInitialDay(dayIndex);
    setIsBookingModalOpen(true);
  };

  const pendingTicketCount = tickets.filter(
    (t) => t.status === 'Pending',
  ).length;
  const pendingApprovalCount = appointments.filter(
    (a) => a.status === 'Pending',
  ).length;

  const initials = currentUser
    ? currentUser.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'PA';

  const isAdmin = currentUser?.role === 'Admin';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {!currentUser ? (
          <motion.div
            key="auth-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.25 }}
          >
            <AuthView onAuthenticate={handleAuthenticate} />
          </motion.div>
        ) : (
          <motion.div
            key={`workspace-${currentUser.role}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="min-h-screen flex relative overflow-x-hidden bg-gradient-to-br from-[#F7FAFF] via-[#ECF2FC] to-[#F5F8FF] text-slate-900"
          >
            <div className="pointer-events-none fixed -top-40 right-[8%] w-[460px] h-[460px] rounded-full bg-blue-200/30 blur-3xl animate-orb-slow" />
            <div className="pointer-events-none fixed bottom-0 left-[22%] w-[400px] h-[400px] rounded-full bg-sky-200/25 blur-3xl animate-orb-reverse" />

            {/* Mobile Frosted Header Bar */}
            <div className="lg:hidden fixed top-0 left-0 right-0 h-14 bg-white/75 backdrop-blur-2xl border-b border-white/85 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] px-4 flex items-center justify-between z-40">
              <span className="text-lg font-bold tracking-tight text-slate-900">
                vacanTEE
              </span>
              <div className="flex items-center gap-2">
                <NotificationPanel
                  notifications={notifications}
                  onMarkAllRead={handleMarkAllNotificationsRead}
                  onMarkRead={handleMarkNotificationRead}
                  onClearAll={handleClearNotifications}
                />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Toggle navigation"
                  className="p-2 text-slate-600 hover:text-slate-900 rounded-xl transition-colors cursor-pointer"
                >
                  {mobileMenuOpen ? (
                    <X className="w-5 h-5" />
                  ) : (
                    <Menu className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="lg:hidden fixed inset-0 bg-slate-900/20 backdrop-blur-xs z-30"
                  onClick={() => setMobileMenuOpen(false)}
                />
              )}
            </AnimatePresence>

            {/* Left Frosted Sidebar */}
            <aside
              className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[232px] shrink-0 bg-white/62 backdrop-blur-2xl border-r border-white/85 shadow-[4px_0_28px_-12px_rgba(15,23,42,0.07)] flex flex-col justify-between p-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                mobileMenuOpen
                  ? 'translate-x-0'
                  : '-translate-x-full lg:translate-x-0'
              }`}
            >
              <div>
                <div className="px-2 pt-1 pb-8 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      if (isAdmin) setAdminSection('overview');
                      else setActiveTab('home');
                      setMobileMenuOpen(false);
                    }}
                    className="text-xl font-bold tracking-tight text-slate-900 cursor-pointer"
                  >
                    vacanTEE
                  </button>
                  {isAdmin && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0A7AFF] text-[10px] font-bold">
                      ADMIN
                    </span>
                  )}
                </div>

                <div>
                  <p className="px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-2.5">
                    {isAdmin ? 'CLINIC ADMIN' : 'WORKSPACE'}
                  </p>
                  <nav aria-label="Workspace" className="space-y-1">
                    {isAdmin
                      ? ADMIN_NAV_ITEMS.map((item) => {
                          const Icon = item.icon;
                          const isActive = adminSection === item.id;
                          const badge =
                            item.id === 'tickets'
                              ? pendingTicketCount
                              : item.id === 'overview'
                                ? pendingApprovalCount
                                : 0;

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setAdminSection(item.id);
                                setMobileMenuOpen(false);
                              }}
                              className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-colors cursor-pointer ${
                                isActive
                                  ? 'text-blue-600 font-semibold'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                              }`}
                            >
                              {isActive && (
                                <motion.div
                                  layoutId="activeSidebarPill"
                                  transition={SPRING_TRANSITION}
                                  className="absolute inset-0 bg-white/95 rounded-2xl shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] border border-white"
                                />
                              )}
                              <span className="relative z-10 flex items-center gap-3">
                                <Icon
                                  className={`w-4 h-4 shrink-0 ${
                                    isActive ? 'text-blue-600' : 'text-slate-400'
                                  }`}
                                />
                                <span>{item.label}</span>
                              </span>
                              {badge > 0 && (
                                <span className="relative z-10 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold tabular-nums">
                                  {badge}
                                </span>
                              )}
                            </button>
                          );
                        })
                      : PATIENT_NAV_ITEMS.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.id);
                                setMobileMenuOpen(false);
                              }}
                              className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-colors cursor-pointer ${
                                isActive
                                  ? 'text-blue-600 font-semibold'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                              }`}
                            >
                              {isActive && (
                                <motion.div
                                  layoutId="activeSidebarPill"
                                  transition={SPRING_TRANSITION}
                                  className="absolute inset-0 bg-white/95 rounded-2xl shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] border border-white"
                                />
                              )}
                              <Icon
                                className={`relative z-10 w-4 h-4 shrink-0 ${
                                  isActive ? 'text-blue-600' : 'text-slate-400'
                                }`}
                              />
                              <span className="relative z-10">{item.label}</span>
                            </button>
                          );
                        })}
                  </nav>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/60 flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-200 via-amber-100 to-blue-200 border border-white shadow-xs flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-900 truncate">
                      {isAdmin ? `Dr. ${actingDoctorName}` : currentUser.name}
                    </div>
                    <div className="text-xs text-slate-500 leading-tight">
                      {isAdmin ? 'Admin · Approver' : currentUser.role}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Log out / Switch role"
                  aria-label="Log out"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white/80 rounded-xl transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </aside>

            {/* Main Viewport */}
            <main className="flex-1 min-w-0 pt-20 lg:pt-6 pb-12 px-4 sm:px-8 lg:px-10 relative z-10">
              <div className="max-w-[1120px] mx-auto">
                {/* Desktop Top Utility Bar with Notification Panel */}
                <div className="hidden lg:flex items-center justify-end gap-3 mb-4">
                  <NotificationPanel
                    notifications={notifications}
                    onMarkAllRead={handleMarkAllNotificationsRead}
                    onMarkRead={handleMarkNotificationRead}
                    onClearAll={handleClearNotifications}
                  />
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={isAdmin ? `admin-${adminSection}` : activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={SPRING_TRANSITION}
                  >
                    {isAdmin ? (
                      <AdminView
                        section={adminSection}
                        activeDoctorName={actingDoctorName}
                        onSwitchActiveDoctor={handleSwitchActiveDoctor}
                        appointments={appointments}
                        tickets={tickets}
                        queueState={queueState}
                        checkedInIds={checkedInIds}
                        allSlots={allSlots}
                        disabledSlotIds={disabledSlotIds}
                        onApproveAppointment={handleApproveAppointment}
                        onApproveAllPending={handleApproveAllPending}
                        onApproveTicket={handleApproveTicket}
                        onDeclineTicket={handleDeclineTicket}
                        onRunAutoApprovalBatch={handleRunAutoApprovalBatch}
                        onToggleAutoApproveTickets={handleToggleAutoApproveTickets}
                        onUpdateQueueState={handleUpdateQueueState}
                        onAdvanceQueue={handleAdvanceQueue}
                        onResetQueue={handleResetQueue}
                        onAutoCheckInAll={handleAutoCheckInAll}
                        onToggleSlot={(slotId) => {
                          setDisabledSlotIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(slotId)) next.delete(slotId);
                            else next.add(slotId);
                            return next;
                          });
                        }}
                        onAddCustomSlot={(slot) =>
                          setAllSlots((prev) => [...prev, slot])
                        }
                        onResetSlots={() => {
                          setAllSlots(getOpenSlots());
                          setDisabledSlotIds(new Set());
                        }}
                        onResetSystem={handleResetAllSystemData}
                      />
                    ) : (
                      <>
                        {activeTab === 'home' && (
                          <HomeView
                            userName={currentUser.name}
                            appointments={appointments}
                            notifications={notifications}
                            checkedInIds={checkedInIds}
                            onOpenBooking={() => handleOpenBooking(0)}
                            onNavigate={(tab) => setActiveTab(tab)}
                            onSelectAppointment={handleSelectAppointment}
                            onCheckIn={handleCheckIn}
                            onMarkAllRead={handleMarkAllNotificationsRead}
                          />
                        )}

                        {activeTab === 'schedule' && (
                          <ScheduleView
                            appointments={appointments}
                            availableSlots={availableSlots}
                            onOpenAddSchedule={(dayIdx) =>
                              handleOpenBooking(dayIdx ?? 0)
                            }
                            onSelectAppointment={handleSelectAppointment}
                          />
                        )}

                        {activeTab === 'appointments' && (
                          <AppointmentsView
                            appointments={appointments}
                            tickets={tickets}
                            availableSlots={availableSlots}
                            highlightedId={highlightedAppointmentId}
                            onDeletePendingAppointment={
                              handleDeletePendingAppointment
                            }
                            onFileTicket={handleFileTicket}
                            onOpenBooking={() => handleOpenBooking(0)}
                          />
                        )}

                        {activeTab === 'queue' && (
                          <QueueView
                            appointments={appointments}
                            queueState={queueState}
                            checkedInIds={checkedInIds}
                            onCheckIn={handleCheckIn}
                            onOpenBooking={() => handleOpenBooking(0)}
                          />
                        )}
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </main>

            <ScheduleModal
              isOpen={isBookingModalOpen}
              initialDayIndex={modalInitialDay}
              patientName={currentUser.name}
              isAdminMode={isAdmin}
              availableSlots={availableSlots}
              onClose={() => setIsBookingModalOpen(false)}
              onBookAppointments={handleBookAppointments}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
