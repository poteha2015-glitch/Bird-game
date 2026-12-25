import * as T from 'three'
import { Batch } from './shapes.js'
import { footfall, gaits } from './gait.js'

const up = new T.Vector3(0, 1, 0)
const axis = new T.Vector3()
const colors = {
  web: 0xf69728,
  dark: 0x62545a,
  talon: 0xefa536,
  pink: 0xe37c8c,
  toe: 0xd68155,
  parrot: 0x806869,
}

function feet(id) {
  const g = gaits[id],
    web = g.foot === 'web',
    claw = g.foot === 'talon',
    split = g.foot === 'parrot'
  const color = colors[g.foot],
    b = new Batch(),
    w = web ? 1.28 : claw ? 1.17 : 0.96
  const spread = web ? 4.6 : 3.85
  b.ball(color, 0, 1, 0, w * 1.77, 1.08, w * 2.15)
  const toes = split
    ? [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]
    : [
        [-1, -1],
        [0, -1],
        [1, -1],
        [0, 1],
      ]
  for (const [side, sign] of toes) {
    const x = side * spread,
      z = sign * (sign === 1 ? 4 : side ? 6 : 8) * w
    const base = [0, 1, 0],
      mid = [x * 0.59, 1.16, z * 0.57],
      tip = [x, 0.65, z]
    if (web && sign === -1 && side)
      b.tri([0, 0.66, 0], [x, 0.5, z], [0, 0.49, -8 * w], 0xffc15e, color, color)
    b.tube(color, base, mid, 1.08 * w, 0.85 * w)
    b.tube(color, mid, tip, 0.87 * w, 0.55 * w)
    if (!web) {
      b.tube(0x30222b, tip, [x * 1.13, 0.14, z + sign * (claw ? 2.45 : 1.2)], 0.65 * w, 0.09)
    }
  }
  return b.mesh()
}

export function legsFor(id, plumage) {
  const g = gaits[id],
    color = colors[g.foot],
    r = g.height > 30 ? 1.04 : g.foot === 'talon' ? 1.66 : 1.28
  const thigh = new Batch(),
    shank = new Batch()
  // Unit bones run along +Y. The rounded hock bends back, with the
  // feathered thigh continuing up inside the body.
  thigh.tube(color, [0, 0, 0], [0, 1, 0], r * 1.55, r)
  thigh.ball(plumage, 0, 0.26, 0, 3.8, 0.4, 4.2)
  shank.tube(color, [0, 0, 0], [0, 1, 0], r, r * 0.81)
  for (let i = 1; i <= 5; i++) {
    const u = i * 0.15
    shank.tube(color, [0, u, 0], [0, u + 0.027, 0], r * 1.035, r * 1.07)
  }
  const joint = new Batch()
  joint.ball(color, 0, 0, 0, r * 1.37, r * 1.28, r * 1.37)
  return [thigh.mesh(), shank.mesh(), joint.mesh(), feet(id)]
}

function bone(mesh, a, b) {
  axis.subVectors(b, a)
  mesh.scale.y = axis.length()
  mesh.quaternion.setFromUnitVectors(up, axis.normalize())
  mesh.position.copy(a)
}
export function attachLeg(root, shapes, side) {
  const [thigh, shank, joint, foot] = shapes.map((m) => m.clone())
  const hip = new T.Vector3(),
    hock = new T.Vector3()
  root.add(thigh, shank, joint, foot)
  return {
    foot,
    hip,
    hock,
    update(pose, terrainOffset) {
      const { gait: g, cycle, land, sway, bob, motion } = pose
      const f = footfall(g, cycle, side, motion)
      const long = g.height > 30
      hip.set(side * 4.65 + sway, -5 + land * bob, 1)
      const tuck = 1 - land
      const offset = terrainOffset ? terrainOffset(f.x, f.z) : 0
      foot.position.set(
        f.x,
        (-g.height + f.y + offset) * land - (long ? 5 : 9) * tuck,
        f.z * land + (long ? g.height : 14) * tuck,
      )
      foot.rotation.set(Math.PI * 0.82 * tuck + land * f.toe, -side * 0.13, 0)
      // Solve two equal segments in the sagittal plane, keeping the foot
      // fixed during stance, even while the body rolls and bobs.
      const dy = foot.position.y + 1 - hip.y,
        dz = foot.position.z - hip.z
      const d = Math.hypot(dy, dz) || 1
      const len = (g.height - 5) * 0.59
      const bend = Math.sqrt(Math.max(0, len * len - 0.25 * d * d)) * (0.46 + 0.54 * land)
      hock.set(
        (hip.x + foot.position.x) * 0.5,
        hip.y + dy * 0.5 + (dz / d) * bend,
        hip.z + dz * 0.5 - (dy / d) * bend,
      )
      joint.position.copy(hock)
      bone(thigh, hip, hock)
      bone(shank, hock, foot.position)
    },
  }
}
