import type { GamePhase } from '../types/game';

/** Compute target sled/turbine RPM from phase, forward speed, boost, and slingshot tension. */
export function computeTargetRpm(
  phase: GamePhase,
  speedZ: number,
  isBoosting: boolean,
  slingshotPower: number,
): number {
  if (phase === 'menu') return 650;
  if (phase === 'slingshot') {
    const p = Math.max(0, Math.min(100, slingshotPower));
    return Math.round(900 + p * 34);
  }
  if (phase === 'playing') {
    const raw = 1600 + Math.max(0, speedZ) * 85 + (isBoosting ? 1800 : 0);
    return Math.min(9800, Math.round(raw));
  }
  if (phase === 'paused') return 600;
  return 0;
}

/** Smoothly approach target RPM so HUD gauge and propeller never jump abruptly. */
export function smoothRpm(currentRpm: number, targetRpm: number, dt: number): number {
  const alpha = Math.min(1, Math.max(0, dt * 8.5));
  return Math.round(currentRpm + (targetRpm - currentRpm) * alpha);
}

/**
 * Convert live RPM to a frame-safe propeller rotation delta (radians),
 * avoiding 90-degree stroboscopic wagon-wheel aliasing on 4-arm symmetric blades.
 */
export function computePropellerDelta(rpm: number, dt: number): number {
  const safeRpm = Math.max(0, rpm);
  if (safeRpm === 0 || dt <= 0) return 0;
  // Scale down visual rotation slightly and cap frame step below 0.52 rad (~30 deg)
  const radPerSec = (safeRpm / 60) * Math.PI * 2 * 0.28;
  return Math.min(0.52, radPerSec * dt);
}

/** Gradually ramp precipitation intensity rather than snapping straight into heavy rain/snow. */
export function stepWeatherIntensity(
  current: number,
  target: number,
  dt: number,
  rate = 0.16,
): number {
  const alpha = Math.min(1, Math.max(0, dt * rate));
  return current + (target - current) * alpha;
}

/** Deterministically wrap a local precipitation coordinate inside [min, max). */
export function wrapLocalCoord(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  return min + ((((value - min) % span) + span) % span);
}

/** Exact sweet-spot percentage threshold shared between slingshot launch logic and SVG arc UI. */
export function getSlingshotSweetSpotMin(slingshotLevel: number): number {
  return Math.max(72, 84 - slingshotLevel * 1.1);
}

/** Exact (x, y) point along the 160x86 slingshot semicircle arc (center 80,76 radius 65) for 0..100%. */
export function getSlingshotArcPoint(powerPct: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(100, powerPct));
  const angle = (clamped / 100) * Math.PI;
  return {
    x: 80 - 65 * Math.cos(angle),
    y: 76 - 65 * Math.sin(angle),
  };
}
