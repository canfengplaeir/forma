import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../store/useAppStore.js';

interface Props {
  toasts: ToastItem[];
  hasDesktopTitlebar?: boolean;
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<Props> = ({
  toasts,
  hasDesktopTitlebar = false,
  onDismiss,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 sm:left-auto sm:right-5 sm:translate-x-0 z-[95] flex w-[90vw] max-w-sm flex-col gap-2 ${
        hasDesktopTitlebar ? 'top-12' : 'top-[max(0.85rem,env(safe-area-inset-top))]'
      }`}
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#191C24]/95 backdrop-blur-xl px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.25)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_42px_-10px_rgba(0,0,0,0.7)]"
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : t.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-blue-500 dark:text-sky-400" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="rounded-lg p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
};
