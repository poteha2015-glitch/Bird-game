import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { birds, type Player } from './game'
import { buildWing } from './wings'
import { buildFeet, buildTail } from './tail'
import { skin } from './plumage'
import { eyesFor, billFor } from './face'

// Local flight axis -Z. Pieces attached to the same joint share a single draw call.
function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const down = new T.SphereGeometry(1, 24, 16)
const quill = down.clone()
const q = quill.attributes.position
for (let i = 0; i < q.count; i++) {
  const z = q.getZ(i),
    x = q.getX(i)
  q.setXYZ(i, x * (1 - 0.38 * z), q.getY(i) + 0.9 * x * x, z)
}
quill.computeVertexNormals()
function oval(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
  rx = 0,
  ry = 0,
  rz = 0,
  geo = down,
) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c }))
  m.position.set(x, y, z)
  m.scale.set(w, h, l)
  m.rotation.set(rx, ry, rz)
  g.add(m)
  return m
}
function plume(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  return oval(g, c, x, y, z, w, h, l, rx, ry, rz, quill)
}
function batch(root: T.Group, lite: boolean, remote: boolean) {
  const small = new T.SphereGeometry(1, remote ? 7 : 13, remote ? 5 : 9),
    slim = small.clone()
  const attr = slim.attributes.position
  for (let i = 0; i < attr.count; i++) attr.setX(i, attr.getX(i) * (1 - 0.38 * attr.getZ(i)))
  slim.computeVertexNormals()
  root.traverse((o) => {
    if (!(o instanceof T.Group)) return
    const geos: T.BufferGeometry[] = []
    for (const m of [...o.children])
      if (m instanceof T.Mesh) {
        m.updateMatrix()
        const geo = (lite || m.scale.length() < 0.23 ? (m.geometry === down ? small : slim) : m.geometry)
          .clone()
          .applyMatrix4(m.matrix)
        const a = new Float32Array(geo.attributes.position.count * 3)
        const { r, g, b } = m.material.color
        for (let i = 0; i < a.length; i += 3) {
          const f =
            1 + (0.09 * (geo.attributes.position.getY(i / 3) - m.position.y)) / Math.max(m.scale.y, 0.08)
          a[i] = r * f
          a[i + 1] = g * f
          a[i + 2] = b * f
        }
        geo.setAttribute('color', new T.BufferAttribute(a, 3))
        geos.push(geo)
        o.remove(m)
        m.material.dispose()
      }
    if (geos.length) {
      const mesh = new T.Mesh(
        mergeGeometries(geos),
        lite
          ? new T.MeshLambertMaterial({ vertexColors: true })
          : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 }),
      )
      mesh.castShadow = true
      mesh.receiveShadow = !lite
      o.add(mesh)
    }
  })
}
const coats = [
  ['#a85b32', '#562f26', '#ffde9e', '#e89345', '#382335'],
  ['#214881', '#142843', '#f9f5e1', '#d75534', '#101e40'],
  ['#58657d', '#293754', '#fff1ce', '#df9e59', '#18233b'],
  ['#a36b4c', '#603528', '#ffedc5', '#cb8342', '#4d2c24'],
  ['#11a790', '#0e596e', '#c3fff4', '#ed3179', '#143952'],
]
export function makeBird(k = 0, items: number[] = [], special = false, lite = false, remote = false) {
  const root = new T.Group(),
    body = joint(root),
    head = joint(body, 0, 0.395, -0.32)
  const owl = k === 3,
    hum = k === 4,
    falcon = k === 2,
    swallow = k === 1
  const [coat, dark, cream, accent, ink] = coats[k]
  const back = items.includes(2) ? '#bf4560' : items.includes(5) ? '#087f86' : coat
  const gold = special ? '#ffe272' : accent
  const bill = hum || swallow ? ink : '#ffae20'
  const palette = [back, dark, cream, gold, ink]
  const shoulderDepth = swallow ? 0.7 : owl ? 1.18 : hum ? 0.67 : 1
  const wings: T.Group[][] = [],
    legs: T.Group[] = []
  const crest = joint(head, 0, 0.443, 0.01)
  const fan = joint(body, 0, -0.05, 0.48)
  if (owl) head.scale.set(1.09, 1.05, 1)
  if (swallow) body.scale.set(0.9, 0.95, 1.16)
  if (falcon) body.scale.set(1.04, 1.03, 1.1)
  if (hum) body.scale.set(0.85, 0.91, 0.94)
  // The crest has its own moving pivot and follows the recovery stroke.
  if (owl) {
    for (const s of [-1, 1]) {
      plume(crest, dark, 0.392 * s, -0.013, 0.028, 0.137, 0.089, 0.286, -0.91, s * 0.84, s * -0.35)
      plume(crest, back, 0.367 * s, 0.013, -0.009, 0.12, 0.064, 0.242, -0.87, s * 0.88, s * -0.35)
      plume(crest, cream, 0.335 * s, -0.015, -0.03, 0.085, 0.051, 0.14, -0.96, s * 0.63, s * -0.35)
    }
  } else {
    for (let i = -1; i <= 1; i++) {
      const high = k === 0 ? 0.092 : hum ? 0.072 : 0.022
      plume(
        crest,
        i === 0 ? back : new T.Color(back).lerp(new T.Color(dark), 0.52).getStyle(),
        i * 0.088,
        high - 0.018 * Math.abs(i),
        0.068,
        0.086,
        0.055,
        0.244 - 0.022 * Math.abs(i),
        k === 0 ? -0.64 : hum ? -0.61 : -0.34,
        i * 0.404,
      )
    }
  }
  for (const s of [-1, 1]) {
    legs.push(joint(body, s * 0.194, -0.387, -0.06))
    const shoulder = joint(body, s * 0.378, 0.147, -0.157)
    shoulder.scale.x = s
    shoulder.scale.z = shoulderDepth
    const wrist = joint(shoulder, 0.624, 0, 0)
    const tip = joint(wrist, 0.45, 0, 0.044)
    const folded = joint(body, s * 0.46, -0.044, 0.127)
    folded.scale.x = s
    wings.push([shoulder, wrist, tip, folded])
  }
  if (items.includes(0) || items.includes(3)) {
    const c = items.includes(0) ? '#e03832' : '#56ebdf'
    oval(body, c, 0, 0.04, -0.198, 0.575, 0.164, 0.588, -0.32)
    plume(body, c, 0.344, 0.022, 0.47, 0.12, 0.08, 0.584, 0.11, 0.41)
  }
  // Overlapping upper-tail coverts lie flat along the taper of the rump.
  for (let i = -2; i <= 2; i++) {
    const h = Math.abs(i)
    plume(
      body,
      h % 2 ? dark : back,
      i * 0.116,
      0.274 - h * 0.03,
      0.667 - h * 0.042,
      0.107,
      0.049,
      0.245,
      0.44,
      i * 0.19,
    )
    plume(
      body,
      special ? gold : h % 2 ? back : dark,
      i * 0.118,
      0.309 - h * 0.03,
      0.658 - h * 0.04,
      0.07,
      0.03,
      0.146,
      0.449,
      i * 0.19,
    )
  }
  batch(root, lite, remote)
  skin(body, k, palette, false, lite, remote)
  skin(head, k, palette, true, lite, remote)
  billFor(head, k, palette, lite, remote)
  const eyes = eyesFor(head, k, remote)
  for (const joints of wings) buildWing(k, joints, palette, lite, remote)
  const tailJoints = buildTail(k, fan, palette, lite, remote)
  buildFeet(k, legs, palette, lite, remote)
  const toes = legs.map((_, i) => (i ? 1 : -1))
  // A distant bird is only a few pixels high. Keep its silhouette, wingbeat
  // and team cues while replacing individual feathers with three simple meshes.
  const distant = joint(root)
  const spans: T.Group[] = []
  if (remote) {
    distant.scale.copy(body.scale)
    oval(distant, back, 0, 0, 0.03, 0.54, 0.51, 0.84, 0.22)
    oval(distant, cream, 0, -0.17, -0.1, 0.48, 0.39, 0.66, 0.07)
    oval(distant, back, 0, 0.3, -0.43, owl ? 0.62 : 0.535, 0.5, 0.5)
    oval(distant, bill, 0, 0.18, -0.92, hum ? 0.045 : 0.14, hum ? 0.05 : 0.12, hum ? 0.66 : 0.23)
    for (const s of [-1, 1]) {
      if (owl) plume(distant, dark, s * 0.43, 0.76, -0.39, 0.13, 0.09, 0.225, -0.94, s * 0.76)
      plume(
        distant,
        dark,
        s * 0.15,
        -0.13,
        0.91,
        swallow ? 0.137 : 0.21,
        0.091,
        swallow ? 1 : 0.52,
        0.07,
        s * (swallow ? 0.25 : 0.19),
      )
      const wing = joint(distant, s * 0.29, 0.16, 0)
      wing.scale.set(s * (swallow ? 1.18 : hum ? 0.9 : 1.05), 1, shoulderDepth)
      oval(wing, back, 0.56, 0, 0.09, 0.78, 0.128, 0.455, 0.14, -0.07)
      plume(wing, dark, 1.26, -0.04, 0.181, 0.345, 0.09, 0.795, 0.024, 1.28)
      plume(wing, gold, 0.82, 0.08, 0.23, 0.093, 0.041, 0.44, 0, 1.25)
      spans.push(wing)
    }
    batch(distant, true, true)
  }
  let phase = 0,
    stroke = 0,
    folding = 0,
    brake = 0,
    takeoff = 0
  function animate(t: number, dt: number, p?: Player, look = 0, launch = false, far = false) {
    const sit = !launch && (!p || p.sitting)
    takeoff = launch ? Math.min(1, takeoff + 6 * dt) : 0
    const open = launch ? T.MathUtils.smoothstep(takeoff, 0, 1) : 1
    const posture = sit ? 0 : open
    const preen = !p && !launch ? Math.pow(Math.max(0, Math.sin(0.86 * t - 2.2)), 22) : 0
    const shuffle = sit ? Math.pow(Math.max(0, Math.sin(1.48 * t - 1)), 12) : 0
    const breath = Math.sin(t * 3.1)
    const flap = launch || !!(p?.flapping || p?.dashing)
    const dive = !!(p?.diving || p?.attacking)
    const blend = 1 - Math.exp(-dt * 17)
    stroke += ((flap && !dive ? 1 : 0) - stroke) * blend
    folding += ((dive ? 1 : 0) - folding) * blend
    brake += ((p?.braking ? 1 : 0) - brake) * blend
    phase += dt * birds[k].flap * 6.283
    distant.visible = remote && far && !sit
    body.visible = !distant.visible
    if (distant.visible) {
      for (const wing of spans) {
        wing.rotation.z = Math.sign(wing.scale.x) * (0.08 + stroke * 0.71 * Math.sin(phase))
        wing.rotation.y = Math.sign(wing.scale.x) * (-0.12 - folding * 0.92)
      }
      return
    }
    body.position.y = sit
      ? 0.016 * breath + 0.058 * shuffle
      : T.MathUtils.lerp(0.028 * Math.sin(t * 3), -0.042 * Math.sin(phase), stroke)
    body.rotation.z = sit ? 0.055 * shuffle : 0
    body.rotation.x = T.MathUtils.lerp(0.025 * breath, 0.29 + (p?.winding ? -0.19 : 0), posture)
    head.position.set(0, 0.395 - 0.155 * posture, -0.32 - 0.135 * posture)
    head.rotation.y = sit ? look * 0.55 + 0.21 * Math.sin(t * 1.6) + 1.16 * preen : 0
    head.rotation.x = T.MathUtils.lerp(0.042 * Math.sin(t * 2.7), -0.28, posture) - 0.71 * preen
    head.rotation.z = sit ? 0.085 * Math.sin(1.9 * t) + 0.18 * preen : 0
    crest.rotation.x = 0.055 * breath + 0.11 * stroke * Math.sin(phase - 0.54) + 0.21 * folding
    for (const e of eyes) e.scale.y = 1 - 0.97 * Math.pow(Math.max(0, Math.cos(1.72 * t + 2)), 290)
    fan.rotation.x = sit ? -0.14 : T.MathUtils.lerp(0.03 + 0.063 * Math.sin(t * 5), -0.54, brake)
    tailJoints.forEach((f, i) => {
      f.rotation.y = (i - 3) * (0.016 + 0.136 * brake - 0.066 * folding)
    })
    wings.forEach(([a, b, c, fold], i) => {
      a.visible = !sit
      fold.visible = sit
      fold.rotation.z = toes[i] * (0.021 * breath + (i === 0 ? -0.29 * preen : 0))
      const mix = T.MathUtils.lerp
      const glide = 0.104 + 0.078 * Math.sin(t * 3.6)
      a.rotation.z = mix(mix(glide, 0.17 + 0.79 * Math.sin(phase), stroke), 0.16, folding)
      a.rotation.y = mix(
        mix(-0.083 + 0.29 * brake, -0.11 - 0.13 * Math.cos(phase), stroke),
        owl ? -0.94 : -1.045,
        folding,
      )
      // Parent rotations happen outside the mirror transform. The wrist
      // and outer joint inherit the reflection from the shoulder.
      a.rotation.z *= toes[i]
      a.rotation.y = toes[i] * mix(owl ? -0.94 : -1.045, a.rotation.y, open)
      a.scale.x = toes[i] * mix(0.46, 1, open)
      b.rotation.z = mix(-0.11, 0.47 * Math.sin(phase - 0.91) - 0.13, stroke)
      b.rotation.y = mix(
        mix(swallow ? -0.27 : -0.04, -0.245 * (1 + Math.cos(phase)), stroke),
        -0.33,
        folding,
      )
      c.rotation.z = mix(0.078 * Math.sin(t * 4.2), 0.32 * Math.sin(phase - 1.42), stroke)
      legs[i].rotation.x = sit ? 0 : p && p.egg !== null ? -0.19 : -1.19
      const step = i === 0 ? 0.086 * shuffle : 0
      legs[i].position.y = sit
        ? (-0.713 - body.position.y - toes[i] * 0.194 * body.rotation.z * body.scale.x) / body.scale.y +
          0.328 +
          step
        : -0.387
      legs[i].position.z = -0.06 - (sit ? step * 0.45 : 0)
    })
  }
  animate(0, 0)
  return { root, animate }
}
