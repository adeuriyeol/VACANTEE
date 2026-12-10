import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  ShieldCheck,
  Stethoscope,
  User,
  UserPlus,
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
    localStorage.setItem(PATIENT_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.trim() || 'Patient';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offerCreateAccount, setOfferCreateAccount] = useState<boolean>(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState<boolean>(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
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

    // Patient login: check registered accounts in localStorage
    const accounts = loadPatientAccounts();
    const matched = accounts.find(
      (acc) => acc.email.toLowerCase() === trimmedEmail.toLowerCase(),
    );

    if (!matched) {
      setErrorMsg(
        accounts.length === 0
          ? `No patient accounts exist yet for ${trimmedEmail}. Please create an account first.`
          : `No patient account found for ${trimmedEmail}. Please create an account first.`,
      );
      setOfferCreateAccount(true);
      return;
    }

    if (matched.password !== password) {
      setErrorMsg('Incorrect password. Please try again.');
      return;
    }

    onAuthenticate(
      {
        name: matched.name,
        email: matched.email,
        role: 'Patient',
      },
      rememberMe,
    );
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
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

    const accounts = loadPatientAccounts();
    const alreadyExists = accounts.some(
      (acc) => acc.email.toLowerCase() === trimmedEmail.toLowerCase(),
    );

    if (alreadyExists) {
      setErrorMsg(
        'An account with this email already exists. Please switch to Log in.',
      );
      return;
    }

    const accountName = trimmedName || deriveNameFromEmail(trimmedEmail);
    const newAccount: RegisteredPatientAccount = {
      name: accountName,
      email: trimmedEmail,
      password,
      createdAt: new Date().toISOString(),
    };

    savePatientAccounts([...accounts, newAccount]);

    onAuthenticate(
      {
        name: newAccount.name,
        email: newAccount.email,
        role: 'Patient',
      },
      rememberMe,
    );
  };

  const handleForgotPassword = () => {
    setErrorMsg(null);
    setOfferCreateAccount(false);
    setInfoMsg(
      role === 'Admin'
        ? 'Contact the UP-PGH IT Administrator for coordinator credential assistance.'
        : email.trim()
          ? `Password assistance instructions sent to ${email.trim()}.`
          : 'Enter your registered email above to request password assistance.',
    );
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
                    {role === 'Admin' ? 'CLINIC ADMIN & DOCTOR CONSOLE' : 'PATIENT PORTAL'}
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
                vacanTEE · {role === 'Admin' ? 'Admin workspace' : 'Patient workspace'}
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
                        { id: 'Admin', label: 'Admin Login', icon: ShieldCheck },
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
                            active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'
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
                    {role === 'Admin' ? 'DOCTOR & ADMIN ACCESS' : 'WELCOME BACK'}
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

                  {errorMsg && (
                    <div className="mt-4 rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-3 text-[13px] text-red-700 space-y-2">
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
                  )}

                  {infoMsg && (
                    <div className="mt-4 rounded-xl bg-blue-50/90 border border-blue-200 px-3.5 py-2.5 text-[13px] text-blue-800 flex items-start gap-2">
                      <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                    {role === 'Admin' && (
                      <div>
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
                            onChange={(e) => setSelectedDoctor(e.target.value)}
                            className="w-full h-11 pl-10 pr-3.5 text-sm font-medium bg-white/90 border border-slate-200/90 rounded-2xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all cursor-pointer"
                          >
                            {CLINIC_DOCTORS.map((doc) => (
                              <option key={doc.name} value={doc.name}>
                                Dr. {doc.name} — {doc.deptCode} ({doc.specialty})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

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
                      className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                    >
                      {role === 'Admin'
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
                    setInfoMsg('Terms of Service: UP-PGH OPD Scheduling Platform.')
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
                    className="w-full h-11 rounded-full bg-[#0A7AFF] hover:bg-blue-600 text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(10,122,255,0.55)] transition-colors cursor-pointer"
                  >
                    Create an account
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

      <PrivacyModal
        isOpen={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
      />
    </div>
  );
};
