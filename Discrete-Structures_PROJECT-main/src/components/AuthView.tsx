import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Mail,
  ShieldCheck,
  Stethoscope,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { CLINIC_DOCTORS } from '../engine/clinicMockData';
import type { AuthUser, RegisteredPatientAccount } from '../data/appointmentsData';
import { PrivacyModal } from './PrivacyModal';

interface AuthViewProps {
  onAuthenticate: (user: AuthUser, remember: boolean) => void;
}

const PATIENT_ACCOUNTS_KEY = 'vacantee_patient_accounts_v1';

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 30,
};

function loadPatientAccounts(): RegisteredPatientAccount[] {
  try {
    const raw = localStorage.getItem(PATIENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePatientAccounts(accounts: RegisteredPatientAccount[]): void {
  try {
    const sanitized = accounts.map(({ name, email, createdAt }) => ({
      name,
      email,
      createdAt,
    }));
    localStorage.setItem(PATIENT_ACCOUNTS_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors
  }
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticate }) => {
  const [role, setRole] = useState<'Patient' | 'Admin'>('Patient');
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>(
    CLINIC_DOCTORS[0]?.name ?? 'Adriel Pajaron',
  );

  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offerCreateAccount, setOfferCreateAccount] = useState<boolean>(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState<boolean>(false);

  // Password Reset Modal State
  const [resetOpen, setResetOpen] = useState<boolean>(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetEmail, setResetEmail] = useState<string>('');
  const [resetCode, setResetCode] = useState<string>('');
  const [resetToken, setResetToken] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [resetBusy, setResetBusy] = useState<boolean>(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(true);

  useEffect(() => {
    // Migrate any legacy plaintext localStorage accounts into hashed server auth store
    const legacy = loadPatientAccounts();
    const withPasswords = legacy.filter(
      (acc) => typeof acc.password === 'string' && acc.password.length >= 4,
    );
    if (withPasswords.length > 0) {
      Promise.all(
        withPasswords.map((acc) =>
          fetch('/api/auth/sync-legacy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: acc.name,
              email: acc.email,
              password: acc.password,
            }),
          }).catch(() => undefined),
        ),
      ).finally(() => {
        savePatientAccounts(legacy);
      });
    }

    // Check email delivery status
    fetch('/api/auth/email-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setSmtpConfigured(data.configured);
        }
      })
      .catch(() => undefined);

    // Handle direct email reset link (?resetToken=...&email=...)
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('resetToken');
    const urlEmail = params.get('email');
    if (urlToken && urlEmail) {
      setRole('Patient');
      setMode('login');
      setEmail(urlEmail);
      setResetEmail(urlEmail);
      setResetToken(urlToken);
      setResetStep('verify');
      setResetInfo('Reset link detected. Choose your new password below.');
      setResetOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setOfferCreateAccount(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    if (role === 'Admin') {
      if (
        trimmedEmail.toLowerCase() !== 'admin@gmail.com' ||
        password !== 'admin1234'
      ) {
        setErrorMsg('Invalid admin email or password. Access denied.');
        return;
      }

      onAuthenticate(
        {
          name: selectedDoctor,
          email: 'admin@gmail.com',
          role: 'Admin',
          doctorName: selectedDoctor,
        },
        rememberMe,
      );
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.ok || !data?.user) {
        setErrorMsg(data?.error || 'Unable to log in. Please try again.');
        if (data?.notFound) {
          setOfferCreateAccount(true);
        }
        return;
      }

      onAuthenticate(data.user, rememberMe);
    } catch {
      setErrorMsg('Network error while signing in. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setOfferCreateAccount(false);

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (password.length < 4) {
      setErrorMsg('Password must be at least 4 characters long.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.ok || !data?.user) {
        setErrorMsg(data?.error || 'Unable to create your account.');
        return;
      }

      const existing = loadPatientAccounts().filter(
        (acc) => acc.email.toLowerCase() !== trimmedEmail.toLowerCase(),
      );
      savePatientAccounts([
        ...existing,
        {
          name: data.user.name,
          email: data.user.email,
          createdAt: new Date().toISOString(),
        },
      ]);

      onAuthenticate(data.user, rememberMe);
    } catch {
      setErrorMsg('Network error while creating account. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    setErrorMsg(null);
    setOfferCreateAccount(false);

    if (role === 'Admin') {
      setInfoMsg(
        'Contact the UP-PGH IT Administrator for coordinator credential assistance.',
      );
      return;
    }

    setInfoMsg(null);
    setResetEmail(email.trim());
    setResetCode('');
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setResetError(null);
    setResetInfo(null);
    setResetStep('request');
    setResetOpen(true);
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetInfo(null);

    const target = resetEmail.trim();
    if (!target || !target.includes('@')) {
      setResetError('Please enter your registered email address.');
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target }),
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data?.smtpConfigured === 'boolean') {
        setSmtpConfigured(data.smtpConfigured);
      }

      if (!res.ok || !data?.ok) {
        setResetError(
          data?.error || 'Could not send reset email. Please try again.',
        );
        return;
      }

      setResetInfo(
        data?.message ||
          `If an account is registered for ${target}, a 6-digit verification code and reset link have been emailed to you.`,
      );
      setResetStep('verify');
    } catch {
      setResetError('Network error while sending reset email.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);

    const target = resetEmail.trim();
    if (!target || !target.includes('@')) {
      setResetError('Please enter a valid email address.');
      return;
    }
    if (!resetToken && resetCode.trim().length < 6) {
      setResetError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (newPassword.length < 4) {
      setResetError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: target,
          code: resetCode.trim(),
          token: resetToken,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.ok) {
        setResetError(
          data?.error || 'Unable to reset password. Please check your code.',
        );
        return;
      }

      setEmail(target);
      setPassword('');
      setResetOpen(false);
      setInfoMsg(
        data?.message ||
          'Your password has been reset. You can now log in with your new password.',
      );
    } catch {
      setResetError('Network error while resetting password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleSupportClick = () => {
    setErrorMsg(null);
    setOfferCreateAccount(false);
    setInfoMsg(
      'UP-PGH OPD Desk · Mon–Fri 8:00 AM – 3:00 PM · support@vacantee.health',
    );
  };

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-gradient-to-br from-[#F7FAFF] via-[#EEF4FD] to-[#F9FBFF]">
      <motion.div
        animate={{ x: [0, 24, -12, 0], y: [0, -18, 16, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -top-32 right-[12%] w-[420px] h-[420px] rounded-full bg-blue-200/35 blur-3xl"
      />
      <motion.div
        animate={{ x: [0, -20, 14, 0], y: [0, 20, -14, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -bottom-32 left-[35%] w-[380px] h-[380px] rounded-full bg-sky-200/30 blur-3xl"
      />

      <AnimatePresence mode="wait">
        {mode === 'login' ? (
          <motion.div
            key="login-layout"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="min-h-screen grid grid-cols-1 lg:grid-cols-12"
          >
            {/* Left Clinical Atmospheric Panel */}
            <div
              className={`hidden lg:flex lg:col-span-5 relative overflow-hidden flex-col justify-between p-10 xl:p-12 text-white transition-colors duration-500 ${
                role === 'Admin'
                  ? 'bg-gradient-to-br from-[#1B2B4B] via-[#101C36] to-[#080F1E]'
                  : 'bg-gradient-to-br from-[#2B466B] via-[#172B49] to-[#0B172A]'
              }`}
            >
              <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-sky-400/20 blur-3xl" />
              <div className="pointer-events-none absolute top-1/3 -left-20 w-80 h-80 rounded-full bg-blue-500/15 blur-3xl" />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(255,255,255,0.12),transparent_55%)]" />

              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={SPRING_TRANSITION}
                className="relative z-10"
              >
                <span className="text-2xl font-bold tracking-tight">
                  vacan<span className="text-[#F493B0]">TEE</span>
                </span>
              </motion.div>

              <motion.div
                key={role}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={SPRING_TRANSITION}
                className="relative z-10 space-y-6 my-auto py-8"
              >
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-blue-200/80 uppercase">
                    {role === 'Admin'
                      ? 'CLINIC ADMIN & DOCTOR CONSOLE'
                      : 'PATIENT PORTAL'}
                  </p>
                  <h1 className="text-4xl xl:text-[42px] font-bold leading-[1.12] tracking-tight text-balance">
                    {role === 'Admin' ? (
                      <>
                        Orchestrate care,
                        <br />
                        approve schedules.
                      </>
                    ) : (
                      <>
                        Your care,
                        <br />
                        all in one place.
                      </>
                    )}
                  </h1>
                  <p className="text-sm text-blue-100/80 leading-relaxed max-w-sm">
                    {role === 'Admin'
                      ? 'Select your attending physician identity, review schedule change tickets, approve visits, and manage live OPD queues.'
                      : 'Make time for what matters. Keep your visits, appointments, and queue updates together.'}
                  </p>
                </div>

                <motion.div
                  whileHover={{ y: -2 }}
                  transition={SPRING_TRANSITION}
                  className="rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 p-5 shadow-[0_12px_32px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.2)] max-w-md"
                >
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-blue-200/80 uppercase">
                    {role === 'Admin'
                      ? 'PHYSICIAN APPROVAL WORKFLOW'
                      : 'A SMOOTHER VISIT STARTS HERE'}
                  </p>
                  <p className="text-base font-bold text-white mt-2 leading-snug">
                    {role === 'Admin' ? (
                      <>
                        Doctor-attributed approvals.
                        <br />
                        Real-time patient notifications.
                      </>
                    ) : (
                      <>
                        A little less waiting.
                        <br />
                        A little more peace of mind.
                      </>
                    )}
                  </p>
                </motion.div>

                <p className="text-xs text-blue-200/75">
                  {role === 'Admin'
                    ? 'UP-PGH Outpatient Department · Doctor & Admin Access'
                    : 'Your next step to better care is right here.'}
                </p>
              </motion.div>

              <div className="relative z-10 text-[11px] text-blue-200/60">
                vacanTEE ·{' '}
                {role === 'Admin' ? 'Admin workspace' : 'Patient workspace'}
              </div>
            </div>

            {/* Right Login Column */}
            <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 relative z-10">
              <div className="flex items-center justify-between lg:justify-end gap-4">
                <span className="lg:hidden text-xl font-bold tracking-tight text-slate-900">
                  vacan<span className="text-blue-600">TEE</span>
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Need help?</span>
                  <button
                    type="button"
                    onClick={handleSupportClick}
                    className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Contact support
                  </button>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center py-8">
                <motion.div
                  initial={{ opacity: 0, y: 18, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={SPRING_TRANSITION}
                  className="apple-glass w-full max-w-[440px] rounded-[28px] p-7 sm:p-9"
                >
                  {/* Apple Segmented Role Switcher: Patient | Admin */}
                  <div className="relative grid grid-cols-2 p-1 bg-slate-100/90 border border-slate-200/60 rounded-2xl mb-6">
                    {(
                      [
                        { id: 'Patient', label: 'Patient Login', icon: User },
                        {
                          id: 'Admin',
                          label: 'Admin Login',
                          icon: ShieldCheck,
                        },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = role === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setRole(item.id);
                            setErrorMsg(null);
                            setOfferCreateAccount(false);
                            setInfoMsg(null);
                          }}
                          className={`relative z-10 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            active
                              ? 'text-slate-900'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="authRolePill"
                              transition={SPRING_TRANSITION}
                              className="absolute inset-0 bg-white rounded-xl shadow-xs border border-slate-200/50"
                            />
                          )}
                          <Icon className="relative z-10 w-4 h-4" />
                          <span className="relative z-10">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                    {role === 'Admin'
                      ? 'DOCTOR & ADMIN ACCESS'
                      : 'WELCOME BACK'}
                  </p>
                  <h2 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight">
                    {role === 'Admin'
                      ? 'Log in to Admin Console'
                      : 'Log in to your account'}
                  </h2>
                  <p className="text-[13px] text-slate-500 mt-1">
                    {role === 'Admin'
                      ? 'Choose the signing-in doctor for approvals and enter admin credentials.'
                      : 'Your schedule. Your appointments. Your care.'}
                  </p>

                  <AnimatePresence initial={false}>
                    {errorMsg && (
                      <motion.div
                        key="auth-error"
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: 'auto', marginTop: 16 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        transition={SPRING_TRANSITION}
                        className="overflow-hidden"
                      >
                        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-3 text-[13px] text-red-700 space-y-2">
                          <p>{errorMsg}</p>
                          {offerCreateAccount && role === 'Patient' && (
                            <button
                              type="button"
                              onClick={() => {
                                setErrorMsg(null);
                                setOfferCreateAccount(false);
                                setMode('register');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Create account with this email →</span>
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <AnimatePresence initial={false}>
                    {infoMsg && (
                      <motion.div
                        key="auth-info"
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: 'auto', marginTop: 16 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        transition={SPRING_TRANSITION}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl bg-blue-50/90 border border-blue-200 px-3.5 py-2.5 text-[13px] text-blue-800 flex items-start gap-2">
                          <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                          <span>{infoMsg}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                    <AnimatePresence initial={false}>
                      {role === 'Admin' && (
                        <motion.div
                          key="admin-doctor-picker"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={SPRING_TRANSITION}
                          className="overflow-hidden"
                        >
                          <label
                            htmlFor="admin-doctor-select"
                            className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                          >
                            Attending Doctor (for Approval)
                          </label>
                          <div className="relative flex items-center">
                            <Stethoscope className="w-4 h-4 text-[#0A7AFF] absolute left-3.5 pointer-events-none" />
                            <select
                              id="admin-doctor-select"
                              value={selectedDoctor}
                              onChange={(e) =>
                                setSelectedDoctor(e.target.value)
                              }
                              className="w-full h-11 pl-10 pr-3.5 text-sm font-medium bg-white/90 border border-slate-200/90 rounded-2xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all cursor-pointer"
                            >
                              {CLINIC_DOCTORS.map((doc) => (
                                <option key={doc.name} value={doc.name}>
                                  Dr. {doc.name} — {doc.deptCode} (
                                  {doc.specialty})
                                </option>
                              ))}
                            </select>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                      >
                        Email address
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={
                          role === 'Admin'
                            ? 'admin@gmail.com'
                            : 'you@example.com'
                        }
                        className="w-full h-11 px-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full h-11 pl-3.5 pr-16 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                        >
                          {showPassword ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[13px] pt-0.5">
                      <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Remember me</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.985 }}
                      transition={SPRING_TRANSITION}
                      type="submit"
                      disabled={authSubmitting}
                      className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 disabled:opacity-65 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                    >
                      {authSubmitting
                        ? 'Signing in...'
                        : role === 'Admin'
                          ? `Log in as Dr. ${selectedDoctor}`
                          : 'Log in'}
                    </motion.button>
                  </form>

                  {role === 'Patient' && (
                    <div className="mt-5 pt-4 border-t border-slate-200/60 text-center text-[13px] text-slate-500">
                      New to vacanTEE?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setOfferCreateAccount(false);
                          setInfoMsg(null);
                          setMode('register');
                        }}
                        className="font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Create an account
                      </button>
                    </div>
                  )}
                </motion.div>

                <p className="text-xs text-slate-400 mt-5 text-center">
                  {role === 'Admin'
                    ? 'Sign in with authorized coordinator email and select your approving doctor.'
                    : 'Use the email and password registered to your patient account.'}
                </p>
              </div>

              <div className="text-center text-xs text-slate-400 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="hover:text-slate-600 cursor-pointer"
                >
                  Privacy policy
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setInfoMsg(
                      'Terms of Service: UP-PGH OPD Scheduling Platform.',
                    )
                  }
                  className="hover:text-slate-600 cursor-pointer"
                >
                  Terms of service
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="register-layout"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="min-h-screen flex flex-col justify-between p-6 sm:p-10 relative z-10"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-xl font-bold tracking-tight text-slate-900 cursor-pointer"
              >
                vacan<span className="text-blue-600">TEE</span>
              </button>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Need help?</span>
                <button
                  type="button"
                  onClick={handleSupportClick}
                  className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Contact support
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center py-8">
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={SPRING_TRANSITION}
                className="apple-glass w-full max-w-[440px] rounded-[28px] p-7 sm:p-9"
              >
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                  PATIENT REGISTRATION
                </p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight">
                  Create your account
                </h2>
                <p className="text-[13px] text-slate-500 mt-1">
                  Your schedule. Your appointments. Your care.
                </p>

                {errorMsg && (
                  <div className="mt-4 rounded-xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700">
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div className="mt-4 rounded-xl bg-blue-50/90 border border-blue-200 px-3.5 py-2.5 text-[13px] text-blue-800 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                    >
                      Full name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="w-full h-11 px-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a password (min. 4 chars)"
                        className="w-full h-11 pl-3.5 pr-16 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Remember me</span>
                  </label>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_TRANSITION}
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 disabled:opacity-65 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                  >
                    {authSubmitting
                      ? 'Creating account...'
                      : 'Create an account'}
                  </motion.button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200/60 text-center text-[13px] text-slate-500">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setOfferCreateAccount(false);
                      setInfoMsg(null);
                      setMode('login');
                    }}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Log in
                  </button>
                </div>
              </motion.div>
            </div>

            <div className="h-4" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Password Reset Liquid Glass Modal */}
      <AnimatePresence>
        {resetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setResetOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={SPRING_TRANSITION}
              className="apple-glass w-full max-w-[440px] rounded-[28px] p-6 sm:p-7 shadow-[0_30px_70px_-20px_rgba(15,23,42,0.3)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200/80 text-[#0A7AFF] flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {resetStep === 'request'
                        ? 'Forgot your password?'
                        : 'Reset your password'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {resetStep === 'request'
                        ? 'We will email a 6-digit verification code and reset link.'
                        : 'Enter the code from your email and choose a new password.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setResetOpen(false)}
                  aria-label="Close password reset modal"
                  className="w-8 h-8 rounded-full bg-white/80 hover:bg-white border border-slate-200/80 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!smtpConfigured && (
                <div className="mt-4 rounded-2xl bg-amber-50/90 border border-amber-200 px-3.5 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Mail delivery is not configured yet on this server
                    </p>
                    <p className="leading-relaxed text-amber-800">
                      Add <span className="font-semibold">SMTP_HOST</span>,{' '}
                      <span className="font-semibold">SMTP_PORT</span>,{' '}
                      <span className="font-semibold">SMTP_USER</span>, and{' '}
                      <span className="font-semibold">SMTP_PASS</span> (or{' '}
                      <span className="font-semibold">RESEND_API_KEY</span>) in
                      Settings → Secrets so vacanTEE can send real reset emails.
                    </p>
                  </div>
                </div>
              )}

              {resetError && (
                <div className="mt-4 rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {resetError}
                </div>
              )}

              {resetInfo && (
                <div className="mt-4 rounded-2xl bg-blue-50/90 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                  <span>{resetInfo}</span>
                </div>
              )}

              <AnimatePresence mode="wait">
                {resetStep === 'request' ? (
                  <motion.form
                    key="reset-step-request"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={SPRING_TRANSITION}
                    onSubmit={handleSendResetEmail}
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="reset-email-input"
                        className="block text-[13px] font-semibold text-slate-700 mb-1.5"
                      >
                        Registered email address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-email-input"
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 pl-10 pr-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
                        />
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.985 }}
                      transition={SPRING_TRANSITION}
                      type="submit"
                      disabled={resetBusy}
                      className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 disabled:opacity-65 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                    >
                      {resetBusy ? 'Sending reset email...' : 'Send Reset Email'}
                    </motion.button>

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setResetError(null);
                          setResetStep('verify');
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Already have a verification code? Enter code →
                      </button>
                    </div>
                  </motion.form>
                ) : (
                  <motion.form
                    key="reset-step-verify"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={SPRING_TRANSITION}
                    onSubmit={handleCompletePasswordReset}
                    className="mt-5 space-y-3.5"
                  >
                    <div>
                      <label
                        htmlFor="reset-verify-email"
                        className="block text-[13px] font-semibold text-slate-700 mb-1"
                      >
                        Account email
                      </label>
                      <input
                        id="reset-verify-email"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-10 px-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                      />
                    </div>

                    {!resetToken ? (
                      <div>
                        <label
                          htmlFor="reset-code-input"
                          className="block text-[13px] font-semibold text-slate-700 mb-1"
                        >
                          6-digit verification code
                        </label>
                        <input
                          id="reset-code-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) =>
                            setResetCode(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="123456"
                          className="w-full h-10 px-3.5 text-sm font-semibold tracking-[0.25em] bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 tabular-nums"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Verified via secure email reset link</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="block text-[13px] font-semibold text-slate-700 mb-1"
                      >
                        New password
                      </label>
                      <div className="relative">
                        <input
                          id="reset-new-password"
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min. 4 characters"
                          className="w-full h-10 pl-3.5 pr-16 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((v) => !v)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                        >
                          {showNewPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="block text-[13px] font-semibold text-slate-700 mb-1"
                      >
                        Confirm new password
                      </label>
                      <input
                        id="reset-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full h-10 px-3.5 text-sm bg-white/85 border border-slate-200/90 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                      />
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.985 }}
                      transition={SPRING_TRANSITION}
                      type="submit"
                      disabled={resetBusy}
                      className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 disabled:opacity-65 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                    >
                      {resetBusy ? 'Updating password...' : 'Update Password'}
                    </motion.button>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setResetToken('');
                          setResetError(null);
                          setResetStep('request');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Resend email</span>
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <PrivacyModal
        isOpen={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
      />
    </div>
  );
};
