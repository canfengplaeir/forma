import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

export interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

/**
 * Reusable portaled bottom sheet for mobile/Android menus and controls.
 * Renders at document.body (z-[75]) so it is never clipped by overflow-hidden
 * parents or sticky headers and handles safe-area bottom insets cleanly.
 */
export const MobileSheet: React.FC<MobileSheetProps> = ({
  open,
  onClose,
  title,
  children,
}) => {
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={title || '底部操作面板'}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg max-h-[82dvh] flex-col overflow-hidden rounded-t-[24px] border-t border-black/[0.08] dark:border-white/[0.12] bg-[var(--forma-surface)] shadow-[0_-16px_48px_-12px_rgba(0,0,0,0.28)]"
          >
            {/* Drag handle + optional header */}
            <div
              onTouchStart={(e) => {
                if (e.touches[0]) dragStartYRef.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                const startY = dragStartYRef.current;
                dragStartYRef.current = null;
                const endY = e.changedTouches[0]?.clientY;
                if (startY !== null && endY !== undefined && endY - startY > 64) {
                  onClose();
                }
              }}
              className="shrink-0 pt-2.5"
            >
              <div className="mx-auto h-1 w-9 rounded-full bg-zinc-300 dark:bg-zinc-700" />
              {title ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.07] pl-4 pr-2 pb-2">
                  <h2 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100">
                    {title}
                  </h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="关闭"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              ) : (
                <div className="h-2.5" />
              )}
            </div>

            {/* Scrollable content area with Android gesture-bar safe-area */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-4 safe-pb">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};
