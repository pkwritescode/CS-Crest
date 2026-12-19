import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
  type Transition,
} from 'motion/react';

export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_IN_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 540,
  damping: 36,
  mass: 0.52,
};

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 30,
  mass: 0.72,
};

export const SPRING_BOUNCY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 26,
  mass: 0.68,
};

/**
 * Razor-thin Royal Cobalt scroll progress bar inset cleanly inside the floating header.
 */
export function ScrollReadingBar() {
  const { scrollY, scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 300,
    damping: 34,
    restDelta: 0.001,
  });
  const opacity = useTransform(scrollY, [0, 24], [0, 1]);

  return (
    <motion.div
      aria-hidden="true"
      style={{
        scaleX,
        opacity,
        originX: 0,
        backgroundColor: 'var(--app-accent)',
      }}
      className="absolute bottom-0 left-4 right-4 h-[2px] rounded-full z-50 pointer-events-none"
    />
  );
}

/**
 * Page-level roll-in fade wrapper used on route mounts and tab switches.
 * Crisp blur-to-sharp settle with tight timing.
 */
export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.996 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, transition: { duration: 0.12, ease: EASE_IN_OUT } }}
      transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Directional roll-in fade block for sections, headers, and panels.
 */
export function RevealBlock({
  children,
  delay = 0,
  direction = 'up',
  distance = 16,
  className = '',
  inView = false,
}: {
  children: React.ReactNode;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right' | 'none';
  distance?: number;
  className?: string;
  inView?: boolean;
}) {
  const offset =
    direction === 'up'
      ? { y: distance, x: 0 }
      : direction === 'down'
        ? { y: -distance, x: 0 }
        : direction === 'left'
          ? { x: distance, y: 0 }
          : direction === 'right'
            ? { x: -distance, y: 0 }
            : { x: 0, y: 0 };

  const target = { opacity: 1, x: 0, y: 0 };

  return (
    <motion.div
      initial={{ opacity: 0, ...offset }}
      {...(inView
        ? { whileInView: target, viewport: { once: true, amount: 0.12 } }
        : { animate: target })}
      transition={{ duration: 0.34, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered container for grids, card stacks, and lists.
 */
export function StaggerContainer({
  children,
  className = '',
  staggerDelay = 0.042,
  delayChildren = 0.02,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  delayChildren?: number;
} & Omit<HTMLMotionProps<'div'>, 'children'>) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
            delayChildren,
          },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered child item that settles sharply into place.
 */
export function StaggerItem({
  children,
  className = '',
  layout = false,
}: {
  children: React.ReactNode;
  className?: string;
  layout?: boolean;
}) {
  return (
    <motion.div
      layout={layout}
      variants={{
        hidden: { opacity: 0, y: 14, scale: 0.982 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.32, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Crisp architectural box with smooth hover elevation & top cobalt sweep line.
 */
export function InteractiveBox({
  children,
  className = '',
  showAccentSweep = true,
  hoverLift = true,
}: {
  children: React.ReactNode;
  className?: string;
  showAccentSweep?: boolean;
  hoverLift?: boolean;
}) {
  return (
    <motion.div
      whileHover={hoverLift ? { y: -4 } : undefined}
      transition={SPRING_SNAPPY}
      className={`crest-box group relative overflow-hidden ${className}`}
    >
      {showAccentSweep && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#2E3FD1] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
        />
      )}
      {children}
    </motion.div>
  );
}

/**
 * Pointer-tracking spotlight architectural box with smooth specular glow,
 * tactile lift, active press settle, and animated top accent sweep.
 */
export function SpotlightBox({
  children,
  className = '',
  accentColor = '#2E3FD1',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  accentColor?: string;
  onClick?: () => void;
}) {
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);

  const spotlightBg = useMotionTemplate`radial-gradient(340px circle at ${mouseX}px ${mouseY}px, rgba(46, 63, 209, 0.085), transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-200);
    mouseY.set(-200);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      whileHover={{ y: -4 }}
      whileTap={onClick ? { scale: 0.992 } : undefined}
      transition={SPRING_SNAPPY}
      className={`crest-box crest-box-interactive group relative overflow-hidden ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Pointer-following subtle royal cobalt spotlight */}
      <motion.div
        aria-hidden="true"
        style={{ background: spotlightBg }}
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
      />
      {/* Top animated sweep accent bar */}
      <span
        aria-hidden="true"
        style={{ backgroundColor: accentColor }}
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-350 ease-out z-10"
      />
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </motion.div>
  );
}

/**
 * Smooth height + opacity collapsible panel for compact filter drawers and accordions.
 */
export function ExpandablePanel({
  open,
  children,
  className = '',
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0, y: -6 }}
          animate={{ height: 'auto', opacity: 1, y: 0 }}
          exit={{ height: 0, opacity: 0, y: -6 }}
          transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Animated top accent line that draws across from left to right on mount.
 */
export function TopAccentLine({
  color,
  delay = 0.08,
}: {
  color?: string;
  delay?: number;
}) {
  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.56, delay, ease: EASE_OUT_EXPO }}
      style={{
        originX: 0,
        ...(color ? {} : { backgroundColor: 'var(--app-accent)' }),
      }}
      className={`h-1 ${color ?? ''}`}
    />
  );
}

/**
 * Smooth rolling tabular integer counter for KPI metrics.
 */
export function AnimatedCounter({
  value,
  duration = 0.75,
  className = '',
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const motionVal = useMotionValue(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(motionVal, value, {
      duration,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration, motionVal]);

  return <span className={`tabular-nums ${className}`}>{display}</span>;
}

/**
 * Shared-element sliding tab control using Motion layoutId.
 */
export function SlidingTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId,
  className = '',
  compact = false,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  activeTab: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      style={{
        backgroundColor: 'var(--app-surface-subtle)',
        borderColor: 'var(--app-border)',
      }}
      className={`flex flex-wrap items-center gap-1 p-1 border rounded-xl ${className}`}
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            style={{ color: active ? 'var(--app-ink)' : 'var(--app-ink-muted)' }}
            className={`relative ${
              compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'
            } text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
              active ? 'font-semibold' : 'font-medium hover:opacity-100'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                style={{
                  backgroundColor: 'var(--app-surface)',
                  borderColor: 'var(--app-border)',
                }}
                className="absolute inset-0 rounded-lg shadow-xs border"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                style={{ color: active ? 'var(--app-accent)' : 'var(--app-ink-muted)' }}
                className="relative z-10 font-mono text-[11px] tabular-nums"
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Smoothly animated modal overlay & dialog box with AnimatePresence.
 */
export function AnimatedModal({
  open,
  onClose,
  ariaLabel,
  maxWidth = 'max-w-lg',
  dialogClassName = 'bg-white border border-[#CFD8EE] rounded-[22px] shadow-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  maxWidth?: string;
  dialogClassName?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[100] bg-[#0F121D]/62 backdrop-blur-[3px] overflow-y-auto p-4 sm:p-6 flex justify-center items-start"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10, transition: { duration: 0.14 } }}
            transition={SPRING_SMOOTH}
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-ink)',
            }}
            className={`${dialogClassName} w-full ${maxWidth} my-auto overflow-hidden`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * Smoothly animated right-side slide-over drawer.
 */
export function AnimatedDrawer({
  open,
  onClose,
  ariaLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[100] flex justify-end bg-[#0F121D]/55 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%', transition: { duration: 0.22, ease: EASE_IN_OUT } }}
            transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-ink)',
            }}
            className="w-full max-w-lg h-full border-l shadow-2xl flex flex-col"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * Animated alert / status banner with smooth roll-in transition.
 */
export function AnimatedBanner({
  show,
  role = 'status',
  className = '',
  children,
}: {
  show: boolean;
  role?: 'status' | 'alert';
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          role={role}
          initial={{ opacity: 0, y: -10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.99 }}
          transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Smoothly growing horizontal progress bar.
 */
export function AnimatedProgressBar({
  percent,
  delay = 0,
  barClassName = 'bg-[#2E3FD1]',
}: {
  percent: number;
  delay?: number;
  barClassName?: string;
}) {
  return (
    <div className="h-2 w-full bg-[#E5EAF6] rounded-full overflow-hidden">
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.78, delay, ease: EASE_OUT_EXPO }}
        style={{ width: `${percent}%`, originX: 0 }}
        className={`h-full rounded-full ${barClassName}`}
      />
    </div>
  );
}
