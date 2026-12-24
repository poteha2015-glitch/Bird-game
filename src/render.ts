import * as T from 'three'
import { makeBird } from './bird'
import { wake } from './wake'
import { scenery } from './scenery'
import { worlds, type V } from './world'
import { target, trace, visible } from './sim'
import { flight, type Match, type Member, type Player, rules } from './game'
import { $, esc, icon, touch } from './ui'
const renderer = new T.WebGLRenderer({
  canvas: $('sky'),
  antialias: !touch && localStorage.graphics !== 'lite',
  powerPreference: 'high-performance',
})
renderer.shadowMap.enabled = !touch
renderer.shadowMap.type = T.PCFSoftShadowMap
const camera = new T.PerspectiveCamera(37, 1, 0.055, 280)
const vec = (v: V) => new T.Vector3(v.x, v.y, v.z)
const colors = [0xffaa24, 0x55ceff]
const pi = Math.PI
const clamp = T.MathUtils.clamp
let scene: T.Scene,
  update: (t: number) => void,
  key = '',
  bird: ReturnType<typeof makeBird>,
  look = 0,
  turn = 0
let lightMode = touch,
  resolution = 1,
  slowTime = 0,
  fastTime = 0
let wingWake: ReturnType<typeof wake> | undefined
let flock = new Map<string, ReturnType<typeof makeBird>>()
let rings: T.Mesh[] = [],
  eggs: T.Mesh[] = [],
  course: T.Mesh[] = [],
  labels = new Map<string, HTMLElement>()
let lastCamera = '',
  camDist = 6,
  shake = 0
let previews: { s: T.Scene; tick: (t: number) => void }[] = [],
  frame = 0
const effects: { obj: T.Mesh; life: number; speed: T.Vector3; ring: boolean }[] = []
export const trainingCourse = [
  { x: 0, y: 4, z: 16 },
  { x: 0, y: 4, z: 7 },
  { x: 0, y: 4, z: -7 },
]
function dispose(o: T.Object3D) {
  o.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Sprite || child instanceof T.Points) {
      child.geometry?.dispose()
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      for (const mat of materials) {
        mat.map?.dispose()
        mat.dispose()
      }
    }
    if (child instanceof T.InstancedMesh) child.dispose()
    if (child instanceof T.Light) child.shadow?.dispose()
  })
  o.removeFromParent()
}
function resize() {
  renderer.setPixelRatio(
    resolution *
      Math.min(devicePixelRatio, lightMode ? 1 : 1.6, Math.sqrt(2350000 / (innerWidth * innerHeight))),
  )
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()
function adapt(dt: number) {
  const budget = touch ? 1 / 30 : 1 / 60
  slowTime = dt > budget * 1.35 ? slowTime + dt : Math.max(0, slowTime - dt * 0.3)
  fastTime = dt <= budget * 1.05 ? fastTime + dt : 0
  const old = resolution
  if (slowTime > 1.3) {
    resolution = Math.max(lightMode ? 0.6 : 0.75, resolution - 0.1)
    slowTime = 0
  } else if (fastTime > 6) {
    resolution = Math.min(1, resolution + 0.1)
    fastTime = 0
  }
  if (old !== resolution) resize()
}
function reset(k: string, map: number, lobby: boolean, nests = false) {
  if (scene) dispose(scene)
  if (lobby && resolution !== 1) {
    resolution = 1
    resize()
  }
  key = k
  flock.clear()
  wingWake = undefined
  labels.clear()
  $('tags').replaceChildren()
  rings = []
  eggs = []
  course = []
  effects.length = 0
  lastCamera = ''
  scene = new T.Scene()
  update = scenery(scene, map, lobby, lightMode, nests)
}
export function quality(lite: boolean) {
  resolution = 1
  lightMode = lite
  renderer.shadowMap.enabled = !lite
  resize()
  key = ''
}
export function terrace(me: Member, others: Member[]) {
  const k = 'lobby' + [me.bird, me.equipped, me.special].join('/')
  if (key !== k) {
    reset(k, 0, true)
    bird = makeBird(me.bird, me.equipped, me.special)
    scene.add(bird.root)
    turn = 0
  }
  const next = others.filter((o) => o.id !== me.id).slice(0, 4)
  const ids = next.map((o) => o.id + o.bird + String(o.equipped))
  for (const [id, b] of flock)
    if (!ids.includes(id)) {
      dispose(b.root)
      flock.delete(id)
    }
  next.forEach((o, i) => {
    let b = flock.get(ids[i])
    if (!b) {
      b = makeBird(o.bird, o.equipped, o.special, true, true)
      scene.add(b.root)
      flock.set(ids[i], b)
    }
    b.root.position.set(
      (i < 2 ? 3.45 : 4.6) * (i % 2 ? 1 : -1),
      (i < 2 ? 0.15 : -0.2) + 0.55,
      i < 2 ? -5 : -6.1,
    )
    b.root.rotation.y = pi + (i % 2 ? -0.72 : 0.72)
    b.root.scale.setScalar(0.76)
  })
}
export function inspect(dx: number, x: number) {
  turn += dx * 0.011
  look = x
}
export function lobbyFrame(t: number, dt: number, launch = 0) {
  update(t)
  camera.fov = innerHeight < 520 ? 42 : Math.max(37, Math.min(52, 21 / camera.aspect))
  camera.position.set(0, 1.42, 5.6)
  camera.lookAt(0, innerHeight < 520 ? 0.32 : 0.46, 0)
  camera.updateProjectionMatrix()
  bird.root.position.set(0, 0.72 + launch * 2.7, -launch * 6)
  bird.root.rotation.y = pi - 0.47 + turn + launch * 3.5
  bird.animate(t, dt, undefined, look, launch > 0)
  let n = 1
  for (const b of flock.values()) b.animate(t + n++, dt)
  renderer.render(scene, camera)
}
export function clearPreviews() {
  for (const p of previews) dispose(p.s)
  previews = []
}
export function thumbnails(t: number) {
  const canvases = document.querySelectorAll<HTMLCanvasElement>('.preview')
  if (!canvases.length) return
  const i = frame++ % 3,
    canvas = canvases[i]
  if (!previews[i]) {
    const s = new T.Scene()
    previews[i] = { s, tick: scenery(s, i, false, true, false, true) }
  }
  const { s, tick } = previews[i]
  tick(t)
  const cam = new T.PerspectiveCamera(56, 1.6, 0.1, 220)
  cam.position.set(14 + Math.sin(t * 0.3) * 7, i === 2 ? 31 : 23, 40)
  cam.lookAt(0, i === 2 ? 16 : 6, 0)
  const w = Math.min(innerWidth, innerHeight * 1.6, 352),
    h = w / 1.6
  renderer.setScissorTest(true)
  renderer.setScissor(0, 0, w, h)
  renderer.setViewport(0, 0, w, h)
  renderer.render(s, cam)
  const r = renderer.getPixelRatio()
  canvas
    .getContext('2d')!
    .drawImage(
      renderer.domElement,
      0,
      renderer.domElement.height - h * r,
      w * r,
      h * r,
      0,
      0,
      canvas.width,
      canvas.height,
    )
  renderer.setScissorTest(false)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
}
function hoop(v: V, r: number, c: number, flat = false) {
  const ring = new T.Mesh(new T.TorusGeometry(r, 0.078, 6, 56), new T.MeshBasicMaterial({ color: c }))
  ring.position.copy(v)
  if (flat) ring.rotation.x = pi / 2
  scene.add(ring)
  return ring
}
export function arena(m: Match, training = false) {
  reset('arena', m.map, false, m.mode === 'eggs' && !training)
  const w = worlds[m.map]
  if (training) course = trainingCourse.map((v) => hoop(v, 2.4, 0xffdc5d))
  else if (m.mode === 'eggs') {
    rings = w.nests.map((v, i) => hoop(v, 2.25, colors[Math.floor(i / 2)], true))
    for (let i = 0; i < rules.eggs * 4 + 1; i++) {
      const golden = i === rules.eggs * 4
      const egg = new T.Mesh(
        new T.SphereGeometry(1, 16, 10),
        new T.MeshStandardMaterial({
          color: golden ? 0xffbe13 : 0xfff9d1,
          emissive: golden ? 0xff8114 : 0x402812,
        }),
      )
      egg.scale.set(0.36, 0.47, 0.36)
      egg.visible = false
      eggs.push(egg)
      scene.add(egg)
    }
  }
}
// Reserve the projected space of each bird before placing objectives nearby.
const taken: number[][] = []
function tag(id: string, pos: V, html: string, cls: string, pin = false) {
  let el = labels.get(id)
  if (!el) {
    el = document.createElement('div')
    $('tags').append(el)
    labels.set(id, el)
  }
  const v = vec(pos).applyMatrix4(camera.matrixWorldInverse)
  const behind = v.z >= 0
  if (Math.abs(v.z) < 0.001) v.z = behind ? 0.001 : -0.001
  v.applyMatrix4(camera.projectionMatrix)
  if (behind) {
    v.x = -v.x
    v.y = -v.y
  }
  const edge = behind || Math.abs(v.x) > 0.89 || Math.abs(v.y) > 0.83
  if (edge && !pin) return
  if (behind) {
    v.x = v.x < 0 ? -1 : 1
    v.y = 0
  }
  const x = clamp(((1 + v.x) * innerWidth) / 2, 55, innerWidth - 55)
  let y = clamp(((1 - v.y) * innerHeight) / 2, 98, innerHeight - 85)
  if (cls !== 'aim') {
    const origin = y
    const bottom = touch && (x < 160 || x > innerWidth - 190) ? innerHeight - 210 : innerHeight - 82
    const fits = (yy: number) =>
      yy > 68 &&
      !(
        Math.abs(x - innerWidth / 2) < 130 &&
        (yy < 98 || (!$('toast').hidden && yy < innerHeight * 0.22 + 50))
      ) &&
      yy <= bottom &&
      !(Math.abs(x - innerWidth / 2) < 82 && yy > innerHeight * 0.44 && yy < innerHeight * 0.76) &&
      !taken.some(([tx, ty]) => Math.abs(tx - x) < 102 && Math.abs(ty - yy) < 30)
    if (!fits(y)) {
      for (let i = 1; i <= 9; i++) {
        if (fits(origin - 31 * i)) {
          y = origin - 31 * i
          break
        }
        if (fits(origin + 31 * i)) {
          y = origin + 31 * i
          break
        }
      }
    }
    taken.push([x, y])
  }
  el.hidden = false
  el.className = 'label ' + cls + (edge ? ' edge' : '')
  const text =
    (edge && pin
      ? x < innerWidth * 0.15
        ? '◀ '
        : x > innerWidth * 0.85
          ? '▶ '
          : v.y > 0
            ? '▲ '
            : '▼ '
      : '') + html
  if (el.dataset.str !== text) {
    el.innerHTML = text
    el.dataset.str = text
  }
  el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)'
}
function particle(v: V, c: number, ring = false, trail = false) {
  if (effects.length > (lightMode ? 14 : 48)) return
  const mat = new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })
  const obj = new T.Mesh(
    ring ? new T.TorusGeometry(1, 0.03, 4, 24) : new T.OctahedronGeometry(0.11),
    mat,
  )
  obj.position.copy(v)
  if (ring) obj.quaternion.copy(camera.quaternion)
  else {
    obj.scale.set(0.61, 1, trail ? 2 : 2.6)
    obj.rotation.set(Math.random() * 3, Math.random() * 3, 0)
  }
  const speed = new T.Vector3(
    Math.random() - 0.5,
    Math.random() - 0.4,
    Math.random() - 0.5,
  ).multiplyScalar(trail ? 1 : 8)
  effects.push({ obj, speed, ring, life: 1 })
  scene.add(obj)
}
export function impact(pos: V, team: number, hitMe: boolean) {
  particle(pos, 0xffffff, true)
  for (let i = 0; i < 8; i++) particle(pos, colors[team])
  if (hitMe) shake = 0.13
}
function animateEffects(dt: number) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]
    e.life -= dt * 2.5
    if (e.life <= 0) {
      dispose(e.obj)
      effects.splice(i, 1)
      continue
    }
    ;(e.obj.material as T.Material).opacity = e.life
    if (e.ring) e.obj.scale.setScalar(2.4 * (1 - e.life))
    else {
      e.obj.position.addScaledVector(e.speed, dt)
      e.obj.rotation.x += dt * 6
    }
  }
}
function follow(p: Player, model: T.Group, map: number, dt: number, count: number, shakeOn: boolean) {
  const { x, y, z } = model.position
  const speed = vec(p.vel).length()
  const desired = (camera.aspect < 1 ? 7.3 : 5.35) + Math.min(2, speed * 0.08)
  const pitch = model.rotation.x
  const rad = -model.rotation.y + Math.max(0, count - 0.4) * 0.93
  const forward = new T.Vector3(
    Math.sin(rad) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(rad) * Math.cos(pitch),
  )
  const top = new T.Vector3(
    -Math.sin(rad) * Math.sin(pitch),
    Math.cos(pitch),
    Math.cos(rad) * Math.sin(pitch),
  )
  const pos = new T.Vector3(x, y, z),
    end = pos
      .clone()
      .addScaledVector(forward, -desired)
      .addScaledVector(top, 1.65 + count * 1.6)
  let len = trace(map, pos, end, 0.16)
  if (end.y < 0.3) len = Math.min(len, (y - 0.3) / (y - end.y))
  const dist = desired * len
  if (lastCamera !== p.id) {
    camDist = dist
    lastCamera = p.id
  }
  camDist = Math.min(dist, T.MathUtils.lerp(camDist, dist, 1 - Math.exp(-dt * 7)))
  camera.position.lerpVectors(pos, end, camDist / desired)
  shake = Math.max(0, shake - dt)
  if (shakeOn) camera.position.x += shake * Math.sin(shake * 123)
  camera.lookAt(
    pos.addScaledVector(forward, Math.min(6, camDist)).addScaledVector(top, 0.72 + count * 0.6),
  )
  camera.fov = 61 + Math.min(9, speed * 0.32) + (camera.aspect < 1 ? 10 : 0)
  model.visible = camDist > 1.3
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
export function playFrame(
  m: Match,
  me: Player,
  t: number,
  dt: number,
  count: number,
  shakeOn: boolean,
  stage = -1,
) {
  adapt(dt)
  update(t)
  taken.length = 0
  for (const el of labels.values()) el.hidden = true
  for (const b of flock.values()) b.root.visible = false
  const viewed =
    (me.found
      ? m.players.find((p) => p.id === m.it)
      : me.respawn
        ? m.players.find((p) => p.team === me.team && !p.respawn)
        : me) ?? me
  const w = worlds[m.map]
  for (const p of m.players) {
    if ((p.respawn || p.found) && viewed !== p) continue
    let b = flock.get(p.id)
    const pos = vec(p.pos)
    if (!b) {
      b = makeBird(p.bird, p.equipped, p.special, true, p !== me)
      if (p === me && m.mode !== 'hide') wingWake = wake(scene, b.root)
      b.root.rotation.y = -p.yaw
      b.root.scale.setScalar(0.56)
      b.root.position.copy(pos)
      scene.add(b.root)
      flock.set(p.id, b)
    }
    const r = b.root
    r.visible = true
    r.position.lerp(pos, r.position.distanceToSquared(pos) > 25 ? 1 : 1 - Math.exp(-dt * 26))
    const pitch = p.diving ? Math.min(flight.divePitch, p.pitch) : p.pitch
    const smooth = 1 - Math.exp(-dt * 22)
    const yaw = -r.rotation.y
    const heading = yaw + Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) * smooth
    r.rotation.set(T.MathUtils.lerp(r.rotation.x, pitch, smooth), -heading, -p.bank, 'YXZ')
    b.animate(
      t,
      dt,
      p,
      0,
      false,
      p !== viewed && pos.distanceToSquared(viewed.pos) > (lightMode ? 324 : 784),
    )
    if (p === viewed) follow(p, r, m.map, dt, count, shakeOn)
    if (p.id === m.it && m.mode === 'tag' && Math.random() < dt * 55) {
      const tail = new T.Vector3(0, 0, 0.8).applyQuaternion(r.quaternion).add(r.position)
      particle(tail, 0xffcf26, false, true)
    }
    if (
      m.mode !== 'hide' &&
      (p.dashing || p.equipped?.some((i) => i % 3 === 1)) &&
      Math.random() < dt * 32
    ) {
      const color = p.id === m.it ? 0xffee44 : p.equipped?.includes(4) ? 0x6eedff : 0xffba39
      particle(r.position, color, false, true)
    }
  }
  wingWake?.(camera, me, t, count)
  animateEffects(dt)
  const aim = target(m, me)
  for (const p of m.players) {
    if (p === viewed || p.respawn || p.found || m.mode === 'hide') continue
    const pos = flock.get(p.id)!.root.position.clone()
    const ally = m.mode === 'eggs' && me.team === p.team
    if (!ally && !visible(m.map, viewed.pos, p.pos)) continue
    const projected = pos.clone().project(camera)
    if (projected.z < 1 && projected.z > -1) {
      taken.push([((projected.x + 1) * innerWidth) / 2, ((1 - projected.y) * innerHeight) / 2])
    }
    if (aim === p) tag('aim', pos, '', 'aim')
    pos.y += 1.36
    const cls = m.mode === 'eggs' ? (p.team ? 'moon' : 'sun') : p.id === m.it ? 'sun' : ''
    tag(
      'p' + p.id,
      pos,
      (p.id === m.it ? icon('Zap') : p.egg !== null ? icon('Egg') : '') +
        esc(p.name) +
        (p.bot ? ' • бот' : '') +
        (m.mode === 'eggs' ? ' <i style="width:' + p.hp + '%"></i>' : ''),
      'tiny ' + cls,
      ally && p.egg !== null,
    )
  }
  if (stage >= 0) {
    course.forEach((r, i) => {
      r.visible = i >= stage
    })
    if (course[stage])
      tag('ring', course[stage].position.clone().setY(7), String(stage + 1) + '/3', 'sun', true)
  } else if (m.mode === 'eggs') {
    for (const egg of eggs) egg.visible = false
    rings.forEach((r, i) => {
      const own = me.team === Math.floor(i / 2)
      const n = m.eggs.filter((e) => e.home === i && e.state === 'home').length
      const important = me.egg !== null ? own : !own && n > 0
      r.visible = important || (!m.gold && n > 0)
      const pos = vec(w.nests[i])
      pos.y += 2.6
      if (!important && vec(w.nests[i]).distanceTo(me.pos) < 4) return
      if (!m.gold || important)
        tag(
          'nest' + i,
          pos,
          icon(i < 2 ? 'Sun' : 'Moon') +
            (m.gold ? '' : n + '') +
            (important ? ' · ' + Math.round(vec(w.nests[i]).distanceTo(me.pos)) + ' м' : ''),
          (i < 2 ? 'sun' : 'moon') + (important ? ' goal' : ''),
          important,
        )
    })
    for (const e of m.eggs) {
      if (e.state === 'scored') continue
      const obj = eggs[e.id]
      obj.visible = true
      obj.position.copy(e.pos)
      obj.scale.set(0.36, 0.47, 0.36)
      if (e.carrier) {
        const b = flock.get(e.carrier)
        if (b) {
          obj.position.copy(b.root.position)
          obj.position.y -= 0.5
          obj.scale.set(0.26, 0.32, 0.26)
        }
      } else if (e.state === 'home' && !m.gold) {
        obj.position.x += ((e.id % 3) - 1) * 0.84
        obj.position.y -= 0.46
        obj.position.z += e.id % 3 === 1 ? 0.37 : -0.19
      } else {
        tag(
          'egg' + e.id,
          obj.position.clone().setY(obj.position.y + 1.1),
          icon('Egg') + (m.gold ? 'Золото' : ''),
          'sun',
          true,
        )
      }
    }
  }
  renderer.render(scene, camera)
}
