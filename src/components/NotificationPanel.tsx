import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCheck, CheckCircle2, Trash2, X, XCircle } from 'lucide-react';
import type { ClinicNotification } from '../data/appointmentsData';

interface NotificationPanelProps {
  notifications: ClinicNotification[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearAll: () => void;
}

const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
};

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  notifications,
  onMarkAllRead,
  onMarkRead,
  onClearAll,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <motion.button
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.96 }}
        transition={APPLE_SPRING}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Notifications"
        className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-[13px] font-semibold transition-all cursor-pointer ${
          open
            ? 'bg-white border-blue-200 text-[#0A7AFF] shadow-sm'
            : 'apple-glass text-slate-700 hover:bg-white/95'
        }`}
      >
        <Bell className="w-4 h-4 text-[#0A7AFF]" />
        <span className="hidden sm:inline">Notifications</span>
        {unreadCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0A7AFF] text-white text-[11px] font-bold tabular-nums shadow-xs">
            {unreadCount}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={APPLE_SPRING}
            className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-full sm:mt-2.5 sm:w-[400px] z-50 rounded-[28px] bg-white/94 backdrop-blur-3xl border border-white shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200/60 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Notifications
                </h3>
                <p className="text-xs text-slate-500">
                  {unreadCount > 0
                    ? `${unreadCount} unread approval update${unreadCount === 1 ? '' : 's'}`
                    : 'All caught up'}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0A7AFF] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark read</span>
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    aria-label="Clear notifications"
                    title="Clear all"
                    className="p-1.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200/50">
              {notifications.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-1.5">
                  <Bell className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-[13px] font-semibold text-slate-700">
                    No notifications yet
                  </p>
                  <p className="text-xs text-slate-400">
                    Approvals from clinic doctors will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const isDeclined = item.kind === 'ticket_declined';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className={`w-full text-left px-5 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        item.read
                          ? 'bg-transparent hover:bg-slate-50/70'
                          : 'bg-blue-50/45 hover:bg-blue-50/75'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          isDeclined
                            ? 'bg-red-50 text-red-600'
                            : 'bg-emerald-50 text-emerald-600'
                        }`}
                      >
                        {isDeclined ? (
                          <XCircle className="w-4 h-4" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-slate-900 truncate">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                            {item.timestamp}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#0A7AFF]">
                          {isDeclined
                            ? `Reviewed by Dr. ${item.approvedBy}`
                            : `Approved by Dr. ${item.approvedBy}`}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {item.message}
                        </p>
                      </div>

                      {!item.read && (
                        <span
                          aria-label="Unread"
                          className="w-2 h-2 rounded-full bg-[#0A7AFF] shrink-0 mt-2"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
