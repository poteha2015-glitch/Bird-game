import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { birds, type Player } from './game'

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
  const feet = '#eb8129'
  const wings: T.Group[][] = [],
    legs: T.Group[] = [],
    eyes: T.Group[] = [],
    tail: T.Mesh[] = []
  const fan = joint(body, 0, -0.05, 0.48)
  if (owl) head.scale.set(1.09, 1.05, 1)
  if (swallow) body.scale.set(0.9, 0.95, 1.16)
  if (falcon) body.scale.set(1.04, 1.03, 1.1)
  if (hum) body.scale.set(0.85, 0.91, 0.94)
  oval(body, back, 0, 0, 0.08, 0.54, 0.56, 0.77, -0.27)
  oval(body, cream, 0, -0.09, -0.105, 0.502, 0.49, 0.59, -0.36)
  oval(body, owl ? dark : back, 0, 0.235, 0.21, 0.493, 0.385, 0.54, -0.48)
  oval(head, back, 0, 0, 0, 0.53, 0.515, 0.515)
  oval(head, cream, 0, -0.135, -0.094, 0.515, 0.38, 0.46)
  oval(head, dark, 0, 0.127, -0.02, 0.549, 0.408, 0.507)
  oval(head, back, 0, 0.209, 0.015, 0.524, 0.391, 0.49)
  // Rounded crown, brows and a swept crest
  for (let i = -1; i <= 1; i++)
    plume(
      head,
      i === 0 ? back : dark,
      i * 0.088,
      0.558,
      0.078,
      0.084,
      0.057,
      0.235 - 0.035 * Math.abs(i),
      -0.66,
      i * 0.39,
    )
  for (const s of [-1, 1]) {
    oval(head, cream, s * 0.265, -0.065, -0.261, 0.275, owl ? 0.377 : 0.253, 0.235, 0, -s * 0.55)
    if (!owl) {
      oval(head, ink, s * 0.298, 0.028, -0.324, 0.257, 0.152, 0.162, -0.05, -s * 0.72, -s * 0.15)
      plume(
        head,
        cream,
        s * 0.31,
        0.214,
        -0.355,
        0.07,
        0.039,
        0.216,
        -(falcon ? 0.44 : -0.1),
        s * 0.8,
        s * 0.22,
      )
      oval(head, swallow ? accent : gold, s * 0.413, -0.118, -0.406, 0.116, 0.064, 0.043, 0, -s * 0.89)
      if (!hum) oval(head, dark, s * 0.498, -0.07, -0.231, 0.06, 0.073, 0.042, 0, -s * 0.85)
    } else {
      plume(head, dark, s * 0.39, 0.395, 0.03, 0.13, 0.09, 0.3, -1, s * 0.84, s * -0.35)
    }
    const eye = joint(head, s * 0.263, 0.045, -0.457)
    eyes.push(eye)
    eye.rotation.y = -s * 0.51
    if (owl) oval(eye, '#ffa426', 0, 0, 0, 0.192, 0.204, 0.085)
    oval(eye, ink, 0, 0, -0.028, 0.123, 0.144, 0.078)
    oval(eye, '#874024', 0, -0.009, -0.043, 0.107, 0.116, 0.074)
    oval(eye, '#130f1d', 0, 0.012, -0.061, 0.099, 0.108, 0.073)
    oval(eye, '#ffffff', -0.029, 0.057, -0.126, 0.034, 0.037, 0.015)
    oval(eye, '#fff6dc', 0.041, -0.017, -0.133, 0.013, 0.013, 0.008)
    const leg = joint(body, s * 0.194, -0.387, -0.06)
    legs.push(leg)
    oval(leg, cream, 0, -0.034, 0.013, 0.123, 0.155, 0.14)
    oval(leg, feet, 0, -0.181, -0.024, 0.052, 0.149, 0.055, 0.23)
    for (let j = -1; j <= 1; j++) {
      oval(leg, feet, j * 0.055, -0.279, -0.148, 0.039, 0.049, 0.153, 0.045, -j * 0.36)
      oval(leg, dark, j * 0.103, -0.301, -0.271, 0.024, 0.027, 0.046, 0.16, -j * 0.36)
    }
    oval(leg, feet, 0, -0.268, 0.038, 0.045, 0.04, 0.108)
    const shoulder = joint(body, s * 0.378, 0.147, -0.157)
    shoulder.scale.x = s
    shoulder.scale.z = swallow ? 0.7 : owl ? 1.18 : hum ? 0.67 : 1
    const wrist = joint(shoulder, 0.624, 0, 0)
    const tip = joint(wrist, 0.45, 0, 0.044)
    const folded = joint(body, s * 0.46, -0.044, 0.127)
    folded.scale.x = s
    wings.push([shoulder, wrist, tip, folded])
    // Primary feathers are progressively swept back towards the wrist.
    const span = swallow || falcon ? 1.26 : hum ? 0.72 : 1
    for (let i = 0; i < 7; i++) {
      const u = i / 6
      plume(
        tip,
        i % 2 ? dark : ink,
        0.34 * span - u * 0.19,
        -0.032 - i * 0.008,
        0.028 + u * 0.36,
        0.116,
        0.042,
        (0.625 - 0.25 * u) * span,
        0,
        1.34 - u * 0.74,
        -0.08,
      )
    }
    for (let i = 0; i < 6; i++) {
      const u = i / 5
      plume(
        wrist,
        i % 2 ? back : dark,
        0.195 + u * 0.38,
        0.015,
        0.213 - u * 0.103,
        0.135,
        0.064,
        0.38 - 0.055 * u,
        0,
        0.373 + u * 0.65,
      )
      plume(
        shoulder,
        i % 2 ? ink : dark,
        0.081 + u * 0.57,
        -0.028,
        0.326,
        0.132,
        0.054,
        0.435 - 0.052 * u,
        0,
        0.04 + u * 0.38,
      )
      plume(shoulder, back, 0.091 + u * 0.55, 0.044, 0.194, 0.134, 0.067, 0.351, 0, 0.05 + u * 0.4)
      plume(
        shoulder,
        i % 2 ? cream : gold,
        0.088 + u * 0.535,
        0.098,
        0.144,
        0.102,
        0.033,
        0.212,
        0,
        0.08 + u * 0.39,
      )
    }
    oval(shoulder, back, 0.28, 0.078, 0.056, 0.445, 0.13, 0.249)
    oval(wrist, back, 0.203, 0.069, 0.032, 0.397, 0.102, 0.207, 0, -0.14)
    plume(wrist, gold, 0.245, 0.143, 0.019, 0.083, 0.023, 0.274, 0, 1.34)
    // Closed wing has overlapping coverts down the flank.
    for (let i = 0; i < 5; i++) {
      plume(
        folded,
        i % 2 ? ink : dark,
        0.041,
        0.108 - i * 0.067,
        0.258 - i * 0.069,
        0.104,
        0.115,
        0.545,
        0.18,
        -0.197,
      )
      plume(folded, back, 0.087, 0.126 - i * 0.039, 0.109 - i * 0.063, 0.116, 0.106, 0.373, 0.29, -0.163)
      plume(
        folded,
        i % 2 ? cream : gold,
        0.175,
        0.094 - i * 0.068,
        0.132 - i * 0.059,
        0.042,
        0.063,
        0.149,
        0.28,
        -0.178,
      )
    }
    oval(folded, back, 0.089, 0.036, -0.104, 0.169, 0.269, 0.34, 0.43)
    for (let i = 0; i < 3; i++)
      plume(folded, dark, 0.24, 0.14 - i * 0.095, -0.082 - i * 0.039, 0.024, 0.039, 0.105, 0.27, -0.054)
  }
  for (let i = -3; i <= 3; i++) {
    const len = swallow
      ? 0.232 + 0.199 * Math.abs(i)
      : hum
        ? 0.283
        : falcon
          ? 0.63
          : 0.54 - 0.018 * Math.abs(i)
    tail.push(
      plume(
        fan,
        i % 2 ? dark : ink,
        i * 0.047,
        -0.021 * Math.abs(i),
        len * 0.79,
        0.101,
        0.048,
        len,
        0,
        i * 0.072,
      ),
    )
  }
  if (k === 0 || hum || swallow)
    oval(body, hum || swallow ? accent : ink, 0, -0.013, -0.67, 0.165, 0.156, 0.111, -0.47)
  if (falcon || owl)
    for (let i = -2; i <= 2; i++)
      plume(body, dark, i * 0.119, -0.164, -0.676 + 0.019 * i * i, 0.036, 0.047, 0.076, 1.07)
  if (hum) oval(head, ink, 0, -0.084, -0.837, 0.034, 0.029, 0.42)
  else oval(head, ink, 0, -0.099, -0.579, 0.095, 0.023, 0.147)
  if (!hum) {
    plume(head, '#e97316', 0, -0.129, -0.597, 0.122, 0.061, 0.151, 0, Math.PI)
    plume(head, bill, 0, -0.061, -0.599, 0.143, 0.092, 0.219, 0, Math.PI)
    if (falcon || owl) oval(head, ink, 0, -0.096, -0.758, 0.071, 0.104, 0.046, 0.38)
  }
  if (items.includes(0) || items.includes(3)) {
    const c = items.includes(0) ? '#e03832' : '#56ebdf'
    oval(body, c, 0, 0.04, -0.198, 0.575, 0.164, 0.588, -0.32)
    plume(body, c, 0.344, 0.022, 0.47, 0.12, 0.08, 0.584, 0.11, 0.41)
  }
  // The mantle overlaps the roots of the wings and the shorter tail coverts.
  for (let i = -2; i <= 2; i++) {
    const h = Math.abs(i)
    plume(
      body,
      h % 2 ? dark : back,
      i * 0.143,
      0.313 - h * 0.047,
      0.517 - h * 0.054,
      0.118,
      0.066,
      0.292,
      0.78,
      i * 0.221,
    )
    plume(
      body,
      special ? gold : accent,
      i * 0.143,
      0.383 - h * 0.047,
      0.477 - h * 0.054,
      0.077,
      0.037,
      0.106,
      0.64,
      i * 0.221,
    )
  }
  // Tail stays articulated after batching.
  const tailJoints = tail.map((mesh) => {
    const j = joint(fan)
    j.add(mesh)
    return j
  })
  batch(root, lite, remote)
  const toes = legs.map((_, i) => (i ? 1 : -1))
  // A distant bird is only a few pixels high. Keep its silhouette, wingbeat
  // and team cues while replacing individual feathers with three simple meshes.
  const distant = joint(root)
  const spans: T.Group[] = []
  if (remote) {
    oval(distant, back, 0, 0, 0.03, 0.54, 0.51, 0.84, 0.22)
    oval(distant, cream, 0, -0.17, -0.1, 0.48, 0.39, 0.66, 0.07)
    oval(distant, back, 0, 0.28, -0.43, 0.49, 0.5, 0.5)
    oval(distant, bill, 0, 0.18, -0.92, 0.14, 0.12, hum ? 0.48 : 0.23)
    for (const s of [-1, 1]) {
      plume(distant, dark, s * 0.15, -0.13, 0.91, 0.21, 0.091, swallow ? 0.77 : 0.52, 0.07, s * 0.19)
      const wing = joint(distant, s * 0.29, 0.16, 0)
      wing.scale.x = s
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
    brake = 0
  function animate(t: number, dt: number, p?: Player, look = 0, launch = false, far = false) {
    const sit = !launch && (!p || p.sitting)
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
        wing.rotation.z = 0.08 + stroke * 0.71 * Math.sin(phase)
        wing.rotation.y = -0.12 - folding * 0.92
      }
      return
    }
    body.position.y = sit
      ? 0.016 * breath + 0.058 * shuffle
      : T.MathUtils.lerp(0.028 * Math.sin(t * 3), -0.042 * Math.sin(phase), stroke)
    body.rotation.z = sit ? 0.055 * shuffle : 0
    body.rotation.x = sit ? 0.025 * breath : 0.29 + (p?.winding ? -0.19 : 0)
    head.rotation.y = sit ? look * 0.55 + 0.21 * Math.sin(t * 1.6) + 1.16 * preen : 0
    head.rotation.x = (sit ? 0.042 * Math.sin(t * 2.7) : -0.28) - 0.71 * preen
    head.rotation.z = sit ? 0.085 * Math.sin(1.9 * t) + 0.18 * preen : 0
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
        -1.045,
        folding,
      )
      b.rotation.z = mix(-0.11, 0.47 * Math.sin(phase - 0.91) - 0.13, stroke)
      b.rotation.y = mix(
        mix(swallow ? -0.27 : -0.04, -0.245 * (1 + Math.cos(phase)), stroke),
        -0.33,
        folding,
      )
      c.rotation.z = mix(0.078 * Math.sin(t * 4.2), 0.32 * Math.sin(phase - 1.42), stroke)
      legs[i].rotation.x = sit ? 0 : p && p.egg !== null ? -0.19 : -1.19
      legs[i].position.y = -0.387 - body.position.y + (i === 0 ? 0.104 * shuffle : 0)
    })
  }
  animate(0, 0)
  return { root, animate }
}
