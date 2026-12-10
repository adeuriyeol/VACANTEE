import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldCheck, X } from 'lucide-react';
import { homeController } from '../controllers/HomeController';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
};

export const PrivacyModal: React.FC<PrivacyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const privacyModel = homeController.privacy();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="privacy-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-lg p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
        >
          <motion.div
            key="privacy-sheet"
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={APPLE_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] rounded-[28px] bg-white/94 backdrop-blur-3xl border border-white shadow-[0_28px_70px_-16px_rgba(15,23,42,0.24)] p-6 sm:p-7 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0A7AFF] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="privacy-modal-title"
                    className="text-xl font-bold text-slate-900 tracking-tight"
                  >
                    {privacyModel.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {privacyModel.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close privacy policy"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {privacyModel.sections.map((section) => (
                <div
                  key={section.title}
                  className="rounded-2xl bg-slate-50/85 border border-slate-200/60 p-4 space-y-1"
                >
                  <h3 className="text-[13px] font-bold text-slate-900">
                    {section.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {section.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-full bg-[#0A7AFF] hover:bg-blue-600 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
