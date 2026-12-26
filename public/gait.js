import { contact } from './altitude.js'

// Distances are in the same units as the island and combat simulation.
// Height at rest, body pitch, full stride, foot clearance, lateral sway,
// head thrust, stance width, and type of foot. Order is the saved bird ID.
export const gaits = [
  [23, 0.63, 39, 5, 1.3, 1.8, 5.1, 'talon'], // peregrine
  [24, 1.17, 25, 3, 3.8, 0.65, 6.8, 'web'], // penguin
  [24, 0.78, 31, 4, 1.8, 0.5, 5.2, 'talon'], // eagle owl
  [20, 0.49, 29, 4, 1.2, 2.1, 4, 'toe'],
  [20, 0.52, 27, 4, 1.2, 1.9, 4, 'toe'],
  [23, 0.46, 40, 5, 1.4, 2.4, 5, 'dark'],
  [44, 0.16, 62, 11, 1.8, 1.2, 4.6, 'pink'], // flamingo
  [26, 0.72, 43, 6, 1.5, 1.3, 6, 'talon'],
  [21, 0.67, 30, 4, 2, 1.7, 4.7, 'parrot'],
  [21, 0.12, 33, 5, 2, 2.4, 5.7, 'dark'],
  [24, 0.68, 35, 5, 2.1, 1.8, 5, 'parrot'],
  [19, 0.49, 25, 3, 1, 1.4, 3.6, 'dark'],
  [22, 0.47, 36, 4, 1.4, 3.4, 4.5, 'toe'], // pigeon
  [23, 0.54, 35, 5, 1.6, 1.5, 5, 'dark'],
  [23, 0.74, 32, 5, 1.9, 1.9, 5.5, 'parrot'],
  [24, 0.8, 33, 4, 1.6, 0.65, 5.5, 'talon'],
  [19, 0.19, 32, 4, 2.6, 1.8, 6, 'web'],
  [25, 0.37, 46, 6, 1.6, 2.2, 5.4, 'toe'],
  [22, 0.66, 31, 5, 1.4, 2.3, 4.5, 'parrot'],
  [27, 0.39, 46, 6, 1.2, 2.4, 5.1, 'toe'],
  [26, 0.62, 44, 7, 1.7, 2.7, 5.7, 'toe'],
  [23, 0.32, 37, 5, 1.5, 2, 5, 'web'],
  [20, 0.47, 26, 4, 1, 1.4, 4, 'toe'],
  [21, 0.95, 27, 4, 3.1, 0.9, 6.1, 'web'],
  [24, 0.66, 40, 6, 1.3, 1.6, 5.3, 'talon'],
  [23, 0.42, 37, 5, 1.4, 2.5, 4.5, 'dark'],
  [20, 0.51, 28, 4, 1.3, 1.8, 4, 'toe'],
  [20, 0.41, 28, 5, 1.3, 2.3, 4, 'toe'],
  [38, 0.23, 56, 9, 1.4, 1.9, 4.4, 'dark'], // ibis
  [22, 0.42, 34, 4, 1.3, 2.4, 4.5, 'dark'],
].map(([height, lean, stride, clearance, sway, nod, width, foot]) => ({
  height,
  lean,
  stride,
  clearance,
  sway,
  nod,
  width,
  foot,
}))

export const sizeFactor = (p) => (p.tiny > 0 ? 0.54 : 1)
export const stanceHeight = (p) => gaits[p.bird].height * sizeFactor(p)
export const TAU = Math.PI * 2

// One foot stays planted during the first half-cycle. Its local velocity
// cancels the travel of the body. The other foot swings forward with lift.
export function footfall(gait, cycle, side, amount) {
  const u = (cycle + (side === 1 ? 0.5 : 0)) % 1
  const v = Math.max(0, 2 * u - 1)
  const raise = Math.sin(Math.PI * v)
  const swing = v * v * (3 - 2 * v)
  return {
    x: side * gait.width,
    y: amount * gait.clearance * raise * raise,
    z: 1 + amount * gait.stride * (u - 0.25 - swing),
    toe: amount * raise * Math.cos(Math.PI * v) * -0.43,
  }
}

export function posture(p, t) {
  const gait = gaits[p.bird]
  const land = contact(p),
    amount = (p.motion || 0) * land
  const cycle = (p.travel || 0) / gait.stride
  if (p.swimming) {
    const phase = t * 3.3 + (p.id || 0)
    return {
      gait,
      land,
      amount: amount * 0.35,
      motion: 0,
      cycle: 0,
      phase,
      sway: Math.sin(phase) * 0.34,
      bob: Math.cos(phase) * 0.46,
      breath: 0.16 * Math.sin(phase * 0.6),
    }
  }
  const phase = cycle * TAU
  const sway = -amount * Math.sin(phase) * gait.sway
  const bob = amount * (0.4 - 0.74 * Math.cos(2 * phase))
  const breath = 0.35 * Math.sin(3 * t + (p.id || 0))
  return { gait, land, amount, motion: p.motion || 0, cycle, phase, sway, bob, breath }
}
