// The normal cruising height is level 4. Above it the simulation uses lift,
// below it the landing fraction. Keep both fields for older room clients.
export const cruise = 4
export const ceiling = 10

export function flightLevel(p) {
  return cruise + (p.lift || 0) * (ceiling - cruise) - (p.landing || 0) * cruise
}

// Hovering near the surface must not trigger walking or swimming.
export const contact = (p) => Math.max(0, 1 - cruise * (1 - (p.landing || 0)))

export function advanceHeight(p, input, kind, water, dt) {
  const minimum = water && kind !== 'water' ? 1 : 0
  // Bots and clients from 1.0.0 still send two switches.
  const goal = Number.isFinite(input.flightLevel)
    ? Math.max(minimum, Math.min(ceiling, input.flightLevel))
    : input.high
      ? ceiling
      : input.walk && !minimum
        ? 0
        : cruise
  const current = flightLevel(p)
  const speed =
    current > cruise || (current === cruise && goal > cruise)
      ? (ceiling - cruise) * (kind === 'air' ? 1.5 : 1.12)
      : cruise * 1.82
  const level = current < goal ? Math.min(goal, current + speed * dt) : Math.max(goal, current - speed * dt)
  p.landing = Math.max(0, (cruise - level) / cruise)
  p.lift = Math.max(0, (level - cruise) / (ceiling - cruise))
  p.swimming = water && kind === 'water' && contact(p) > 0
}

// Send a persistent target, so even taps between two network ticks register.
// Delay repetition slightly so a short press always moves exactly one level.
export function heightControl(input) {
  let source = null,
    direction = 0,
    repeat = 0,
    pressedAt = 0,
    minimum = 0
  input.flightLevel = cruise
  function move() {
    input.flightLevel = Math.max(minimum, Math.min(ceiling, input.flightLevel + direction))
  }
  function stop() {
    direction = 0
    source = null
  }
  return {
    press(id, sign, now = 0) {
      if (source === id) return
      source = id
      direction = sign
      pressedAt = now
      repeat = 0.26
      move()
    },
    release(id) {
      if (source === id) stop()
    },
    stop,
    respawn() {
      stop()
      minimum = 0
      input.flightLevel = cruise
    },
    update(dt, canLand, now = Infinity) {
      minimum = canLand ? 0 : 1
      input.flightLevel = Math.max(minimum, input.flightLevel)
      if (!direction) return
      // On a slow frame, time before the press must not count towards a repeat.
      repeat -= Math.min(dt, Math.max(0, (now - pressedAt) / 1000))
      while (repeat <= 0) {
        move()
        repeat += 0.18
      }
    },
    get direction() {
      return direction
    },
  }
}
