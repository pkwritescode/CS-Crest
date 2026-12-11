import React, { useEffect, useState } from 'react';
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

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_IN_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 32,
  mass: 0.65,
};

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 310,
  damping: 26,
  mass: 0.8,
};

export const SPRING_BOUNCY: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 22,
  mass: 0.75,
};

/**
 * Razor-thin Royal Cobalt scroll progress bar anchored beneath the header.
 */
export function ScrollReadingBar() {
  const { scrollY, scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });
  const opacity = useTransform(scrollY, [0, 28], [0, 1]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, opacity, originX: 0 }}
      className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#2E3FD1] via-[#6E7BFF] to-[#34D399] z-50 pointer-events-none"
    />
  );
}

/**
 * Page-level roll-in fade wrapper used on route mounts and tab switches.
 * Uses GPU-composited transform + opacity only for locked 60fps performance.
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
      initial={{ opacity: 0, y: 16, scale: 0.994 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.14, ease: EASE_IN_OUT } }}
      transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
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
  distance = 20,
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
      transition={{ duration: 0.42, delay, ease: EASE_OUT_EXPO }}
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
  staggerDelay = 0.055,
  delayChildren = 0.03,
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
 * Staggered child item that rolls in with smooth spring lift + crisp scale settle.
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
        hidden: { opacity: 0, y: 20, scale: 0.975 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.42, ease: EASE_OUT_EXPO },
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
  color = 'bg-[#2E3FD1]',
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
      transition={{ duration: 0.65, delay, ease: EASE_OUT_EXPO }}
      style={{ originX: 0 }}
      className={`h-1 ${color}`}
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
      className={`flex flex-wrap items-center gap-1 p-1 bg-[#E5E8F0] rounded-[3px] ${className}`}
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative ${
              compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'
            } text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
              active ? 'text-[#18191F] font-semibold' : 'text-slate-600 hover:text-[#18191F]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 bg-white rounded-[2px] shadow-xs border border-[#D9DDE5]/70"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`relative z-10 font-mono text-[11px] tabular-nums ${
                  active ? 'text-[#2E3FD1]' : 'text-slate-500'
                }`}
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
  dialogClassName = 'bg-white border border-[#D9DDE5] rounded-[22px] shadow-2xl',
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 bg-[#15171E]/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12, transition: { duration: 0.16 } }}
            transition={SPRING_SMOOTH}
            className={`${dialogClassName} w-full ${maxWidth} overflow-hidden`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#15171E]/55"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%', transition: { duration: 0.24, ease: EASE_IN_OUT } }}
            transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
            className="w-full max-w-lg bg-white h-full border-l border-[#D9DDE5] shadow-2xl flex flex-col"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
    <div className="h-2 w-full bg-[#E5E8F0] rounded-[2px] overflow-hidden">
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.78, delay, ease: EASE_OUT_EXPO }}
        style={{ width: `${percent}%`, originX: 0 }}
        className={`h-full rounded-[2px] ${barClassName}`}
      />
    </div>
  );
}
