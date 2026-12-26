import * as T from 'three'
import { posture, sizeFactor } from './gait.js'
import { attachLeg, legsFor } from './legs.js'
import { Batch } from './shapes.js'
import { outfit } from './outfits.js'
import { bill } from './bills.js'
import { foldedWing, train, plume, downMaterial } from './plumes.js'

// Mantle, primaries, breast and head. The four plumage zones are independent.
const palette = [
  'bc3822 451d1c fce2bc 951f19',
  '1760a6 0c2142 fff9e7 103967',
  '664d80 302342 d2b6b5 47394f',
  '71753a 3e3827 e97724 836248',
  'ffc93b 8b571f ffe787 ffce39',
  '283449 121426 374354 191a23',
  'f68188 722940 ffcacc f59495',
  '754737 301c18 a86a38 fff4de',
  '85c524 294b29 d1e745 fadc34',
  '976334 513324 c68e66 855635',
  'dc3220 1351ab f1551c ca251c',
  '0da5a2 123870 5df3c4 178185',
  '8197ac 283347 678697 435d73',
  '202435 111425 fff1d7 1c1826',
  'f279ae 913156 ffd0e0 f087b3',
  'd2e0eb 8d94a3 fffbfa f1ede1',
  'a79071 273448 9b5234 147c5d',
  'fea827 7f2215 db3722 f3b71e',
  '33323e eee5d5 f7eedf 2b2731',
  '21867e 16304e 226ed6 1163a6',
  'fff8f1 253841 ffffff ece0c7',
  'c7d7e1 34404b fefefd ffffff',
  '2671bf 183c6a ef8e38 155b94',
  '242438 563346 fff3d8 37223a',
  '976546 533227 e6d9bb 885c3a',
  '252134 035a76 ffffff 19172a',
  'e39a2f 262235 ffc047 d84627',
  'a48769 563d32 d9cbb4 7b624e',
  'ecd4a0 313246 f8e1ae 263648',
  '193452 251949 096e7b 3f2a64',
].map((row) => row.split(' ').map((s) => new T.Color('#' + s)))
const shade = (color, value) => color.clone().multiplyScalar(value)
const blend = (a, b, f) => a.clone().lerp(b, f)
const highlight = new T.Color('#ffeac4')
const memo = new Map()

// Each feather has a raised central shaft and curved, tapering vanes.
function feather(b, base, tip, width, tint, edge, detail = 5) {
  const [x, y, z] = base,
    dx = tip[0] - x,
    dy = tip[1] - y,
    dz = tip[2] - z,
    n = Math.hypot(dx, dz) || 1
  const p = (u, side) => {
    const breadth = width * Math.sin((0.13 + 0.87 * u) * Math.PI) ** 0.62
    return [
      x + u * dx + (dz / n) * side * breadth,
      y + u * dy + width * 0.46 * Math.sin(u * Math.PI) - Math.abs(side) * breadth * 0.35,
      z + u * dz - (dx / n) * side * breadth,
    ]
  }
  for (let i = 0; i < detail; i++) {
    const u = i / detail,
      v = (i + 1) / detail
    const a = blend(tint, edge, u * u),
      d = blend(tint, edge, v * v)
    for (const side of [-1, 1]) {
      const flank = shade(a, side === 1 ? 0.59 : 0.84)
      b.tri(p(u, 0), p(v, 0), p(u, side), a, d, flank)
      if (b.uv) {
        b.uv.push(u, 0, v, 0, u, side)
        if (i + 1 < detail) b.uv.push(u, side, v, 0, v, side)
      }
      if (i + 1 < detail) b.tri(p(u, side), p(v, 0), p(v, side), flank, d, shade(d, 0.57))
    }
  }
}

function anatomy(id) {
  if (memo.has(id)) return memo.get(id)
  const [main, outer, chest, head] = palette[id]
  const trunk = new Batch(),
    face = new Batch(),
    fan = new Batch()
  let w = new Batch()
  let b = trunk
  const isOwl = id === 2 || id === 15,
    raptor = [0, 7, 24, 2, 15].includes(id)
  const neck = id === 6 ? 20 : id === 28 ? 12 : 0
  const diver = [1, 16, 23].includes(id),
    songbird = [3, 4, 8, 11, 26, 27].includes(id)
  const span = id === 1 ? 0.64 : id === 7 ? 1.26 : diver ? 0.82 : songbird ? 0.88 : 1
  const chord = raptor && id !== 0 ? 1.18 : [0, 11, 21, 22].includes(id) ? 0.69 : 1
  b.smooth(id === 1 ? head : main, 0, 0, 3, 12, 11, id === 1 ? 20 : 23)
  b.smooth(chest, 0, -3.6, -1, 10.7, 9, id === 1 ? 20 : 17)
  if (!neck) b.smooth(head, 0, 4, -10, 10.6, 9, 10)
  if (id === 20) {
    for (let i = -5; i <= 5; i++) {
      const v = i / 5
      plume(
        fan,
        [v * 4, 2, 14],
        [v * 13, 12 - v * v * 8, 43 - Math.abs(i)],
        [3.1, -v * 2, 0],
        [v * 2, 12, 1],
        i % 2 ? 0x105764 : 0x101e33,
        0x151e2f,
        0.21,
      )
    }
  }
  if (neck) {
    let p = [0, 3, -11]
    for (let i = 1; i <= 8; i++) {
      const u = i / 8
      const next = [
        0,
        3 + u * (neck + 3),
        -11 - 4 * u - (id === 6 ? 4.65 : 2.1) * Math.sin(2 * u * Math.PI),
      ]
      b.tube(head, p, next, 4.6 - u * 1.5, 4.4 - u * 1.5, 16)
      b.ball(head, ...next, 4.4 - u * 1.5, 4.4 - u * 1.5, 4.4 - u * 1.5)
      p = next
    }
  }
  b = face
  b.smooth(head, 0, 6 + neck, -15, isOwl ? 13 : 10.1, isOwl ? 12 : 9.7, 11)
  // Paint cheek and throat patches directly into the curved face.
  const maskColor = {
    1: 0xffe6a3,
    10: 0xffdfce,
    13: 0xffedc4,
    18: 0xfff0d7,
    19: 0xfcf1cd,
    22: 0xef8225,
    23: 0xfff3e7,
    27: 0xd9c396,
  }
  if (maskColor[id]) {
    const mask = new T.Color(maskColor[id])
    for (let i = 0; i < face.pos.length; i += 3) {
      const x = Math.abs(face.pos[i]),
        y = face.pos[i + 1] - 6 - neck,
        z = face.pos[i + 2] + 15
      const side =
        id === 1
          ? y < -1.5 && z < 4
          : id === 23 || id === 10
            ? z < -1 && y < 6 + 0.32 * z && y > -7
            : id === 18
              ? y > -3 && y < 3 - z * 0.27
              : id === 27
                ? y > 2 && y < 4
                : id === 19
                  ? Math.abs(y - 2) < 1.9 && z < 0
                  : z < 0 && y < 0.8
      if (side) {
        const tint = id === 1 && x > 8.5 ? new T.Color(0xffbb33) : mask
        tint.toArray(face.rgb, i)
      }
    }
  }
  if (id === 19)
    for (let j = -2; j <= 2; j++) {
      const crown = 0x27b4aa
      b.tube(crown, [j * 0.9, 13, -15], [j * 3, 26 - Math.abs(j) * 2, -7 + j * 2], 0.51, 0.59)
      b.ball(crown, j * 3, 26 - Math.abs(j) * 2, -7 + j * 2, 1.6, 1.9, 1.7)
    }
  for (const s of [-1, 1]) {
    if (isOwl) b.ball(chest, s * 5, 7, -23, 6, 7, 3)
    const x = (isOwl ? 5.4 : 5.85) * s,
      z = isOwl ? -25.25 : -22.72
    const radius = isOwl ? 3.45 : raptor ? 2.16 : 1.93
    const eyeTone = raptor ? 0xf9b943 : id === 1 ? 0x79cfff : 0xac6d2d
    b.ball(0x191629, x, 7.65 + neck, z, radius, radius, radius * 0.7)
    b.ball(eyeTone, x + 0.18 * s, 7.65 + neck, z - 0.56, radius * 0.81, radius * 0.83, radius * 0.59)
    b.ball(0x100e20, x + 0.37 * s, 7.68 + neck, z - 1.09, radius * 0.58, radius * 0.62, radius * 0.51)
    b.ball(0xffffff, x + 0.47 * s, 8.35 + neck, z - 1.08 - radius * 0.49, 0.57, 0.53, 0.45)
    if (id === 0 || id === 24) b.ball(outer, s * 8, 3, -20, 1.85, 6, 4, [0.15, 0.42 * s, 0])
    if (raptor || id === 1 || id === 4 || id === 5)
      b.smooth(head, s * 6.1, isOwl ? 10.25 : 9.66, isOwl ? -25.7 : -21.65, 4.2, 1.38, 2, [
        0,
        s * 0.27,
        s * 0.37,
      ])
    if ([0, 2, 15, 24].includes(id))
      for (let j = 0; j < 4; j++) {
        trunk.ball(
          blend(chest, outer, 0.68),
          s * (2 + (j % 2) * 4),
          -10.65 + (j % 2) * 0.9,
          -9 + j * 3,
          1.05,
          0.89,
          2.25,
          [0.24, s * 0.27, 0.1],
        )
      }
  }
  // Shift only the head vertices from body space before adding local details.
  for (let i = 0; i < face.pos.length; i += 3) {
    face.pos[i + 1] -= 6 + neck
    face.pos[i + 2] += 15
  }
  bill(face, id, raptor)
  outfit(id, face, trunk, head)
  b = fan
  for (let i = -4; i <= 4; i++) {
    const scale =
      id === 19 ? 2.1 : id === 17 || id === 25 ? 1.95 : diver || id === 9 || id === 20 ? 0.58 : 1
    const x = i * scale * 3.1,
      y = -3 + Math.abs(i),
      z = 14 + scale * (21 - Math.abs(i))
    feather(b, [i, 1, 12], [x, y, z], id === 19 ? 6 : 4.7, main, outer)
    if (id === 19) {
      b.ball(0xc99839, x * 0.86, y + 1, z - 6, 2.8, 0.65, 4.1)
      b.ball(0x164ba0, x * 0.86, y + 1.5, z - 6, 1.9, 0.52, 2.9)
    }
  }
  for (let i = 0; i < 13; i++) {
    const u = i / 12
    const tint =
      id === 10
        ? new T.Color(u < 0.33 ? 0xffc12e : u < 0.68 ? 0x17a873 : 0x1d83ca)
        : blend(main, outer, 0.28 + 0.36 * u)
    const tip = id === 16 && i >= 5 && i <= 8 ? new T.Color('#2471b1') : outer
    feather(
      w,
      [2 + u * 24, 2.3, -4 - 6 * u],
      [10 + u * 49, 1 + 6 * u * u, chord * (27 - 34 * u + 5 * Math.sin(Math.PI * u))],
      5.65 - u * 1.5,
      tint,
      tip,
    )
  }
  for (let i = 0; i < 12; i++) {
    const u = i / 11
    feather(
      w,
      [1 + 15 * u, 4, -9],
      [11 + u * 35, 4 + u * 2, 16 - 26 * u],
      5.4,
      main,
      blend(outer, main, 0.36),
      4,
    )
  }
  w.ball(main, 18, 4, -7, 19, 3.7, 7, [0, 0.09, 0.04])
  const headMesh = face.mesh(downMaterial),
    tail = fan.mesh(downMaterial)
  if (id === 1) {
    w = new Batch()
    w.smooth(outer, 25, 0, 0, 28, 2.49, 8, [0, -0.18, 0.04])
    w.ball(0x3663a6, 18, 1, -2, 19, 2, 7, [0, -0.18, 0.04])
  }

  tail.geometry.translate(0, -1, -12)
  const result = {
    body: trunk.mesh(downMaterial),
    head: headMesh,
    neck,
    tail,
    wing: w.mesh(),
    folded: id === 1 ? null : foldedWing(id, main, outer),
    train: id === 19 ? train() : null,
    legs: legsFor(id, main),
    span,
  }
  memo.set(id, result)
  return result
}
export function flyingBird(id) {
  const shape = anatomy(id),
    root = new T.Group()
  const left = shape.wing.clone(),
    right = shape.wing.clone()
  const body = shape.body.clone(),
    head = shape.head.clone(),
    tail = shape.tail.clone()
  root.add(body, left, right, head, tail)
  const folded = shape.folded ? [shape.folded.clone(), shape.folded.clone()] : []
  if (folded.length) body.add(...folded)
  const fan = shape.train?.clone()
  if (fan) root.add(fan)
  const legs = [-1, 1].map((side) => attachLeg(root, shape.legs, side))
  const shield = new T.Mesh(
    new T.IcosahedronGeometry(40, 2),
    new T.MeshBasicMaterial({ color: 0x6bfaff, transparent: true, opacity: 0.27, depthWrite: false }),
  )
  root.add(shield)
  return {
    root,
    legs,
    head,
    body,
    tail,
    wings: [left, right],
    folded,
    fan,
    update(p, t, sampleGround) {
      const pose = posture({ ...p, bird: id }, t)
      const { gait, land, amount, sway, bob, breath, phase } = pose
      const air = 1 - land,
        down = land * land * (3 - 2 * land)
      const stroke = Math.sin(t * (id === 11 ? 23 : id === 7 ? 4.8 : 7.7) + (p.id || 0) * 2.37)
      const turn = (p.bearing ?? p.angle) - p.angle
      const yaw = p.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * amount
      const scale = sizeFactor(p)
      root.rotation.y = -yaw - Math.PI / 2
      root.scale.setScalar(scale)
      const lean =
        down *
          ((p.swimming ? Math.min(gait.lean, 0.3) : gait.lean) + 0.022 * amount * Math.cos(2 * phase)) +
        air * (p.pitch || 0) * 0.32
      const roll = air * Math.sin(t * 2.1 + (p.id || 0)) * 0.09 - sway * 0.037
      body.position.set(sway, bob + breath, 0)
      body.rotation.set(lean, 0, roll, 'ZXY')
      const at = (obj, y, z) =>
        obj.position.set(0, y, z).applyQuaternion(body.quaternion).add(body.position)
      at(head, 6 + shape.neck, -15)
      head.position.z -=
        down * (id === 1 ? 4.7 : id === 23 ? 2.45 : 0) + amount * gait.nod * Math.sin(phase * 2)
      head.position.y += down * ((id === 1 ? 3.5 : shape.neck ? 1 : 2.7) - 0.46 * bob)
      head.rotation.set(
        (p.pitch || 0) * 0.28 + 0.04 * amount * Math.sin(phase * 2),
        0.12 * Math.sin(t * 1.5) * down * (1 - amount) + 0.55 * Math.sin(turn) * amount,
        roll * 0.25,
      )
      at(tail, 1, 12)
      tail.rotation.set(
        lean * 0.12 +
          (id === 20 || id === 25 || id === 17 ? 0.1 : 0.22) * down +
          0.045 * amount * Math.sin(phase * 2),
        sway * 0.033,
        roll,
      )
      if (fan) {
        fan.position.copy(tail.position)
        fan.rotation.x = 1.35 * (1 - down)
        fan.scale.setScalar(Math.max(0.01, down))
        fan.visible = down > 0.3
        tail.visible = down < 0.65
      }
      for (const wing of folded) {
        wing.visible = down > 0.4
        wing.scale.x = (wing === folded[0] ? -1 : 1) * (0.5 + down * 0.5)
      }
      for (const wing of [left, right]) {
        wing.visible = id === 1 || down < 0.79
        const side = wing === left ? -1 : 1
        wing.position.copy(body.position)
        wing.position.x += side * down * (id === 1 ? 11 : 9)
        wing.position.y += down * 1.4
        wing.position.z -= down * 6
        wing.rotation.order = 'XYZ'
        wing.rotation.x = lean * 0.76 + down * (id === 1 ? 0.59 : 0.16)
        wing.rotation.y = side * (stroke * 0.085 * air - down * (id === 1 ? 1.07 : 1.39))
        wing.rotation.z = side * ((stroke * 0.42 + 0.06) * air - down * 0.23) + roll
        wing.scale.set(
          side * (shape.span * (1 - down) + down * (id === 1 ? 0.48 : 0.55)),
          1,
          1 - 0.58 * down,
        )
      }
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y)
      const surface =
        sampleGround && land > 0
          ? (x, z) => {
              const local = sampleGround(p.x + scale * (c * x + s * z), p.y + scale * (c * z - s * x))
              return (local - sampleGround(p.x, p.y)) / scale
            }
          : null
      for (const leg of legs) leg.update(pose, surface)
      shield.visible = p.shield > 0 || p.life > 0 || p.mark > 0 || p.slow > 0 || p.flash > 0
      shield.material.color.set(p.flash ? 0xff3f27 : p.life ? 0xff931c : p.mark ? 0xef1066 : 0x6bfaff)
    },
  }
}

// Close feathers use their own surface coordinates so the shaft and
// angled barbs move with the wing, including on narrow phone screens.
function plumage(batch) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 featherUv;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n featherUv=uv;')
    shader.fragmentShader = 'varying vec2 featherUv;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float along=featherUv.x,side=abs(featherUv.y);
      float quill=(1.-smoothstep(.015,.074,side))*(1.-smoothstep(.84,1.,along));
      float phase=along-.127*side+.028*side*side;
      float edge=smoothstep(.56,1.,side);
      float barb=sin(phase*278.)*.55+.45*sin(phase*212.);
      float stripe=sin(40.*phase);
      diffuseColor.rgb*=1.24-.57*edge+.22*barb+.15*stripe;
      diffuseColor.rgb+=vec3(.29,.215,.126)*quill+vec3(.07,.058,.043)*smoothstep(.62,1.,stripe)*along;
    `,
    )
  }
  const mesh = batch.mesh(mat)
  mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2))
  return mesh
}

// Separate close-up wing geometry, seen from between the bird's eyes.
export function eyes(id) {
  const [main, outer, chest] = palette[id]
  const b = new Batch()
  b.uv = []
  for (let i = 0; i < 14; i++) {
    const t = i / 13
    feather(
      b,
      [12 + 6 * t, -23 + t * 3, -12],
      [13.4 + 25 * t, -17 + 12 * t + 2.8 * Math.sin(t * 3), -30 + 3 * t + Math.sin(i * 1.8) * 1.13],
      2.65,
      blend(main, chest, i % 2 ? 0.09 : 0.18),
      blend(outer, highlight, i % 4 === 0 ? 0.24 : 0.08),
      9,
    )
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13
    feather(
      b,
      [10 + 12 * t, -23, -10],
      [12 + 23 * t, -16.2 + 8 * t, -24],
      2.6,
      blend(main, chest, 0.16),
      blend(main, outer, 0.22),
      8,
    )
  }
  const right = plumage(b),
    left = right.clone()
  const root = new T.Group()
  root.add(left, right)
  return {
    root,
    update(aspect, time, strength) {
      const stroke = Math.sin(time * 5.7)
      for (const side of [-1, 1]) {
        const w = side < 0 ? left : right
        w.scale.set(side * aspect * 0.91, 1, 1)
        w.position.y = 1.5 + stroke * (1.26 + strength * 0.84)
        w.rotation.z = side * stroke * 0.023
      }
    },
  }
}
