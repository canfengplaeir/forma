import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, X } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
  shortLabel?: string;
  description?: string;
  badge?: string;
}

interface GlassSelectProps {
  value: string;
  options: GlassSelectOption[];
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  title?: string;
}

/**
 * Adaptive selector:
 * - Desktop (>= 640px): crisp floating glassmorphic popover
 * - Mobile / Android (< 640px): native spring-animated Bottom Sheet with touch-friendly rows
 */
export const GlassSelect: React.FC<GlassSelectProps> = ({
  value,
  options,
  onChange,
  icon,
  align = 'left',
  direction = 'up',
  title,
}) => {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640,
  );
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!isMobile && !rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, isMobile]);

  const current = options.find((o) => o.value === value) ?? options[0];

  const renderOptions = (touchLarge: boolean) =>
    options.map((opt) => {
      const selected = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          onClick={() => {
            onChange(opt.value);
            setOpen(false);
          }}
          className={`flex w-full items-start gap-3 rounded-xl text-left transition-colors cursor-pointer ${
            touchLarge ? 'px-4 py-3.5' : 'px-2.5 py-2'
          } ${
            selected
              ? 'bg-black/[0.06] dark:bg-white/[0.1] text-zinc-900 dark:text-white'
              : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className={`${touchLarge ? 'text-sm' : 'text-xs'} font-semibold truncate`}>
                {opt.label}
              </span>
              {opt.badge && (
                <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-700 dark:text-sky-300">
                  {opt.badge}
                </span>
              )}
            </div>
            {opt.description && (
              <p
                className={`mt-0.5 leading-snug text-zinc-500 dark:text-zinc-400 line-clamp-2 ${
                  touchLarge ? 'text-xs' : 'text-[10.5px]'
                }`}
              >
                {opt.description}
              </p>
            )}
          </div>
          <Check
            className={`mt-0.5 h-4 w-4 shrink-0 transition-opacity ${
              selected ? 'opacity-100 text-blue-600 dark:text-sky-400' : 'opacity-0'
            }`}
          />
        </button>
      );
    });

  return (
    <div ref={rootRef} className="relative inline-block shrink-0">
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => setOpen((o) => !o)}
        title={title}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 sm:py-1 text-[11.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
          open
            ? 'border-black/[0.15] dark:border-white/[0.2] bg-white dark:bg-white/[0.1] text-zinc-900 dark:text-white shadow-xs'
            : 'border-transparent bg-black/[0.045] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
        }`}
      >
        {icon && <span className="opacity-75">{icon}</span>}
        <span className="max-w-[120px] truncate">{current?.shortLabel ?? current?.label ?? value}</span>
        <ChevronDown
          className={`h-3 w-3 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </motion.button>

      <AnimatePresence>
        {open &&
          (isMobile ? (
            /* Native Mobile / Android Bottom Sheet */
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[70] flex items-end bg-black/50 backdrop-blur-xs"
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-h-[75dvh] overflow-y-auto rounded-t-3xl border-t border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#171920] px-3 pt-2.5 pb-6 safe-pb shadow-2xl"
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <div className="mb-2 flex items-center justify-between px-3">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {title || '请选择'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-full p-1 text-zinc-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-1">{renderOptions(true)}</div>
              </motion.div>
            </motion.div>
          ) : (
            /* Desktop Floating Glass Popover */
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: direction === 'up' ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: direction === 'up' ? 4 : -4 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className={`absolute z-50 min-w-[220px] max-w-[280px] overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#1A1C23]/95 backdrop-blur-2xl p-1.5 shadow-[0_16px_44px_-10px_rgba(0,0,0,0.22)] dark:shadow-[0_18px_48px_-10px_rgba(0,0,0,0.68)] ${
                direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
              } ${align === 'right' ? 'right-0' : 'left-0'}`}
            >
              {renderOptions(false)}
            </motion.div>
          ))}
      </AnimatePresence>
    </div>
  );
};
