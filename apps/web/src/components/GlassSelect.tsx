import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  actualDir: 'up' | 'down';
}

/**
 * Adaptive selector (portaled to document.body so it is NEVER clipped by
 * overflow-x-auto toolbars or transformed animation ancestors):
 * - Desktop (>= 640px): viewport-clamped floating glassmorphic popover
 * - Mobile / Android (< 640px): native spring-animated Bottom Sheet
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
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn || isMobile) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(280, Math.max(224, rect.width));
    const margin = 10;
    const estHeight = Math.min(340, options.length * 52 + 24);

    let actualDir: 'up' | 'down' = direction;
    if (direction === 'up' && rect.top < estHeight + 24 && window.innerHeight - rect.bottom > rect.top) {
      actualDir = 'down';
    } else if (direction === 'down' && window.innerHeight - rect.bottom < estHeight + 24 && rect.top > window.innerHeight - rect.bottom) {
      actualDir = 'up';
    }

    let left = align === 'right' ? rect.right - popWidth : rect.left;
    left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, left));

    if (actualDir === 'up') {
      setCoords({
        bottom: window.innerHeight - rect.top + 8,
        left,
        width: popWidth,
        actualDir,
      });
    } else {
      setCoords({
        top: rect.bottom + 8,
        left,
        width: popWidth,
        actualDir,
      });
    }
  }, [align, direction, isMobile, options.length]);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, isMobile, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (isMobile) return;
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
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

  const portalContent =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open &&
              (isMobile ? (
                /* Native Mobile / Android Bottom Sheet */
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 z-[90] flex items-end bg-black/50 backdrop-blur-xs"
                >
                  <motion.div
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-h-[75dvh] overflow-y-auto rounded-t-3xl border-t border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#15171F] px-3 pt-2.5 pb-6 safe-pb shadow-2xl"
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
              ) : coords ? (
                /* Desktop Floating Glass Popover (Viewport-Clamped Portal) */
                <motion.div
                  ref={popoverRef}
                  initial={{ opacity: 0, scale: 0.96, y: coords.actualDir === 'up' ? 6 : -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: coords.actualDir === 'up' ? 4 : -4 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  style={{
                    position: 'fixed',
                    left: coords.left,
                    width: coords.width,
                    ...(coords.bottom !== undefined ? { bottom: coords.bottom } : {}),
                    ...(coords.top !== undefined ? { top: coords.top } : {}),
                  }}
                  className="z-[90] max-h-[340px] overflow-y-auto rounded-2xl border border-black/[0.085] dark:border-white/[0.12] bg-white/95 dark:bg-[#171922]/96 backdrop-blur-2xl p-1.5 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_52px_-12px_rgba(0,0,0,0.75)]"
                >
                  {renderOptions(false)}
                </motion.div>
              ) : null)}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <div className="relative inline-block shrink-0">
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => setOpen((o) => !o)}
        title={title}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 sm:py-1 text-[11.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
          open
            ? 'border-black/[0.15] dark:border-white/[0.2] bg-white dark:bg-white/[0.11] text-zinc-900 dark:text-white shadow-xs'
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
      {portalContent}
    </div>
  );
};
