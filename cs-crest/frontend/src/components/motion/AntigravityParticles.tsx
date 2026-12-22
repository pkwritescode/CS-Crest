import React, { useEffect, useRef } from 'react';

interface IsoDot {
  hx: number; // home x
  hy: number; // home y
  x: number;
  y: number;
  vx: number;
  vy: number;
  energy: number; // 0..1 activation glow
  hue: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speed: number;
  thickness: number;
  strength: number;
}

/**
 * Calm isometric dot matrix background that subtly activates, swells,
 * and ripples as the cursor glides across it (or clicks anywhere).
 */
export function AntigravityParticles({
  className = '',
  mode = 'dark',
  intensity = 'normal',
}: {
  className?: string;
  mode?: 'dark' | 'light';
  intensity?: 'normal' | 'subtle';
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef<'dark' | 'light'>(mode);
  const intensityRef = useRef<'normal' | 'subtle'>(intensity);
  modeRef.current = mode;
  intensityRef.current = intensity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let dots: IsoDot[] = [];

    const SPACING_X = 34;
    const SPACING_Y = SPACING_X * 0.8660254; // sin(60°) for true isometric lattice

    const buildGrid = () => {
      dots = [];
      const cols = Math.ceil(width / SPACING_X) + 2;
      const rows = Math.ceil(height / SPACING_Y) + 2;
      const offsetX = (width - (cols - 1) * SPACING_X) * 0.5;
      const offsetY = (height - (rows - 1) * SPACING_Y) * 0.5;

      for (let r = 0; r < rows; r += 1) {
        const rowShift = (r % 2) * (SPACING_X * 0.5);
        for (let c = 0; c < cols; c += 1) {
          const hx = offsetX + c * SPACING_X + rowShift;
          const hy = offsetY + r * SPACING_Y;
          // Gentle spatial hue gradient across the grid (cobalt -> indigo -> cyan)
          const t = Math.min(1, Math.max(0, (hx / Math.max(width, 1)) * 0.65 + (hy / Math.max(height, 1)) * 0.35));
          const hue = 228 - t * 30; // 228 (cobalt) -> 198 (sky/cyan)
          dots.push({
            hx,
            hy,
            x: hx,
            y: hy,
            vx: 0,
            vy: 0,
            energy: 0,
            hue,
          });
        }
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGrid();
    };

    resize();

    const pointer = {
      x: -9999,
      y: -9999,
      prevX: -9999,
      prevY: -9999,
      active: false,
      distAccum: 0,
    };

    const ripples: Ripple[] = [];

    const spawnRipple = (x: number, y: number, opts?: { alpha?: number; strength?: number; speed?: number; thickness?: number }) => {
      if (ripples.length > 8) ripples.shift();
      ripples.push({
        x,
        y,
        radius: 6,
        alpha: opts?.alpha ?? 0.32,
        speed: opts?.speed ?? 2.8,
        thickness: opts?.thickness ?? 46,
        strength: opts?.strength ?? 0.38,
      });
    };

    const handleMove = (e: PointerEvent) => {
      if (!pointer.active) {
        pointer.prevX = e.clientX;
        pointer.prevY = e.clientY;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
        return;
      }
      const step = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.prevX = pointer.x;
      pointer.prevY = pointer.y;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.distAccum += step;

      // Drop a wake ripple as the cursor glides
      const isSubtle = intensityRef.current === 'subtle';
      const minAccum = isSubtle ? 85 : 42;
      if (!prefersReducedMotion && pointer.distAccum > minAccum) {
        pointer.distAccum = 0;
        spawnRipple(e.clientX, e.clientY, isSubtle
          ? { alpha: 0.2, strength: 0.22, speed: 2.2, thickness: 44 }
          : { alpha: 0.44, strength: 0.58, speed: 2.9, thickness: 60 }
        );
      }
    };

    const handleLeave = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const handleClick = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const isSubtle = intensityRef.current === 'subtle';
      spawnRipple(e.clientX, e.clientY, isSubtle
        ? { alpha: 0.28, strength: 0.35, speed: 3.0, thickness: 48 }
        : { alpha: 0.5, strength: 0.72, speed: 3.6, thickness: 58 }
      );
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);
    window.addEventListener('pointerdown', handleClick, { passive: true });

    let rafId = 0;

    const draw = (staticOnly = false) => {
      ctx.clearRect(0, 0, width, height);

      const isLight = modeRef.current === 'light';
      const isSubtle = intensityRef.current === 'subtle';

      // Subtle ambient cursor wash
      if (pointer.active && !staticOnly) {
        const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, isSubtle ? 170 : 200);
        if (isLight) {
          glow.addColorStop(0, isSubtle ? 'rgba(46, 63, 209, 0.045)' : 'rgba(46, 63, 209, 0.08)');
          glow.addColorStop(0.55, isSubtle ? 'rgba(56, 189, 248, 0.015)' : 'rgba(56, 189, 248, 0.03)');
          glow.addColorStop(1, 'rgba(244, 246, 251, 0)');
        } else {
          glow.addColorStop(0, isSubtle ? 'rgba(99, 124, 255, 0.06)' : 'rgba(99, 124, 255, 0.11)');
          glow.addColorStop(0.55, isSubtle ? 'rgba(56, 189, 248, 0.015)' : 'rgba(56, 189, 248, 0.03)');
          glow.addColorStop(1, 'rgba(7, 9, 17, 0)');
        }
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      }

      // Advance subtle ripples
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.radius += rp.speed;
        rp.alpha *= 0.968;
        if (rp.alpha < 0.012 || rp.radius > Math.max(width, height) * 0.7) {
          ripples.splice(i, 1);
        }
      }

      const hoverRadius = isSubtle ? 120 : 160;
      const pushScale = isSubtle ? 0.42 : 1.25;
      const waveScale = isSubtle ? 1.15 : 2.8;
      const energyGain = isSubtle ? 0.58 : 1.0;

      for (const dot of dots) {
        if (!staticOnly) {
          // Gentle spring return toward isometric home coordinate
          dot.vx += (dot.hx - dot.x) * 0.08;
          dot.vy += (dot.hy - dot.y) * 0.08;

          // Subtle cursor proximity activation & soft outward push
          if (pointer.active) {
            const dx = dot.hx - pointer.x;
            const dy = dot.hy - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < hoverRadius) {
              const falloff = 1 - dist / hoverRadius;
              const eased = falloff * falloff;
              const inv = 1 / Math.max(dist, 1);
              dot.vx += dx * inv * eased * pushScale;
              dot.vy += dy * inv * eased * pushScale;
              dot.energy = Math.max(dot.energy, eased * energyGain);
            }
          }

          // Pass-through subtle ripple rings
          for (const rp of ripples) {
            const dx = dot.hx - rp.x;
            const dy = dot.hy - rp.y;
            const dist = Math.hypot(dx, dy);
            const band = Math.abs(dist - rp.radius);
            if (band < rp.thickness) {
              const wave = Math.cos((band / rp.thickness) * (Math.PI * 0.5));
              const force = wave * rp.alpha * rp.strength;
              const inv = 1 / Math.max(dist, 1);
              dot.vx += dx * inv * force * waveScale;
              dot.vy += dy * inv * force * waveScale;
              dot.energy = Math.max(dot.energy, wave * rp.alpha * (isSubtle ? 1.3 : 1.95));
            }
          }

          // Smooth damping keeps motion silky & calm
          dot.vx *= 0.82;
          dot.vy *= 0.82;
          dot.x += dot.vx;
          dot.y += dot.vy;
          dot.energy *= isSubtle ? 0.94 : 0.962;
        }

        const e = Math.min(1, dot.energy);
        const radius = (isSubtle ? 1.05 : 1.15) + e * (isSubtle ? 1.15 : 2.1);

        if (e > 0.06) {
          if (isLight) {
            ctx.fillStyle = `hsla(${dot.hue}, 82%, 52%, ${e * (isSubtle ? 0.09 : 0.16)})`;
            ctx.beginPath();
            ctx.arc(dot.x, dot.y, radius * 2.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `hsla(${dot.hue}, 82%, ${48 - e * 6}%, ${(isSubtle ? 0.12 : 0.22) + e * (isSubtle ? 0.42 : 0.65)})`;
          } else {
            // Delicate soft halo behind activated dot
            ctx.fillStyle = `hsla(${dot.hue}, 92%, 72%, ${e * (isSubtle ? 0.12 : 0.22)})`;
            ctx.beginPath();
            ctx.arc(dot.x, dot.y, radius * 2.2, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `hsla(${dot.hue}, 90%, ${70 + e * 14}%, ${(isSubtle ? 0.12 : 0.2) + e * (isSubtle ? 0.44 : 0.72)})`;
          }
        } else {
          ctx.fillStyle = isLight
            ? isSubtle ? 'rgba(30, 41, 59, 0.085)' : 'rgba(30, 41, 59, 0.14)'
            : isSubtle ? 'rgba(148, 163, 184, 0.095)' : 'rgba(148, 163, 184, 0.17)';
        }

        ctx.beginPath();
        ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      draw(true);
    } else {
      const loop = () => {
        draw(false);
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
      window.removeEventListener('pointerdown', handleClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 w-full h-full ${className}`}
    />
  );
}
