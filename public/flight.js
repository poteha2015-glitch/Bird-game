import * as T from 'three'
import { posture, sizeFactor } from './gait.js'
import { environment } from './environment.js'
import { birds } from './birds.js'
import { flyingBird, eyes } from './flock.js'
import { controlRadius, zoneTint } from './modes.js'
import { altitude, ground, mid, plaza } from './island.js'
import { fieldOfView } from './aim.js'
import { overlay } from './radar.js'
import { clamp, distance } from './world.js'
const up = new T.Vector3(0, 1, 0),
  tmp = new T.Vector3(),
  glCanvas = document.querySelector('#scene')
const beam = new T.CylinderGeometry(0.13, 1, 1, 6)
const orb = new T.IcosahedronGeometry(1, 1)
const shard = new T.OctahedronGeometry(1)
const crescent = new T.TorusGeometry(1, 0.125, 5, 16, Math.PI * 1.12)
const rainbow = ['#ff7044', '#ffcb32', '#59ed78', '#66ecff', '#b3acff']
const boundary = new T.CylinderGeometry(1, 1, 1, 80, 1, true)
const ring = new T.TorusGeometry(1, 0.039, 6, 40)
const halo = new T.RingGeometry(0.9, 1, 36)
const shaft = new T.CylinderGeometry(1, 1, 1, 40, 1, true)
const disc = new T.CircleGeometry(1, 16)

function build() {
  const gl = glCanvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas: glCanvas, context: gl, alpha: false, antialias: false })
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    ext && /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(71, 1, 0.65, 7800)
  scene.background = new T.Color(0x9ac4ee)
  scene.fog = new T.FogExp2(0xc0dfef, 0.000465)
  const daylight = new T.HemisphereLight(0xfffaff, 0xb5cdfc, 1.66)
  const sun = new T.DirectionalLight(0xffe6bf, 2.38)
  sun.position.set(0.66, 0.93, -0.53)
  scene.add(daylight, sun, camera)
  const landscape = environment(scene, software)
  const cache = [],
    pool = []
  let cursor = 0
  function part(geometry, position, tint, alpha = 1) {
    if (!pool[cursor]) {
      const obj = new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false }),
      )
      scene.add(obj)
      pool[cursor] = obj
    }
    const obj = pool[cursor++]
    obj.geometry = geometry
    obj.visible = true
    obj.material.color.set(tint)
    obj.material.opacity = alpha
    obj.position.copy(position)
    obj.rotation.set(0, 0, 0)
    obj.scale.setScalar(1)
    return obj
  }
  function line(a, b, tint, r, alpha) {
    const obj = part(beam, a, tint, alpha)
    obj.position.lerp(b, 0.5)
    tmp.subVectors(b, a)
    obj.scale.set(r, tmp.length(), r)
    obj.quaternion.setFromUnitVectors(up, tmp.normalize())
  }
  const arms = new T.Scene(),
    firstPerson = new T.PerspectiveCamera(70, 1, 0.1, 80)
  arms.add(daylight.clone(), sun.clone())
  const wings = []
  const packs = [false, true].map((heal) => {
    const mesh = new T.Group()
    const cube = new T.BoxGeometry(1, 1, 1)
    const jewel = new T.Mesh(
      new T.OctahedronGeometry(13),
      new T.MeshStandardMaterial({
        color: heal ? 0x00ff98 : 0xffae00,
        emissive: heal ? 0x008344 : 0xc96200,
      }),
    )
    jewel.scale.set(1, 1.28, 1)
    mesh.add(jewel)
    const ribbon = new T.Mesh(ring, new T.MeshBasicMaterial({ color: heal ? 0x61ffbe : 0xffe774 }))
    ribbon.scale.setScalar(19)
    ribbon.rotation.x = -1.24
    mesh.add(ribbon)
    if (heal) {
      for (const i of [0, 1]) {
        const stripe = new T.Mesh(cube, new T.MeshBasicMaterial({ color: 0xffffff }))
        stripe.position.y = 22
        stripe.scale.set(i ? 14 : 4, i ? 4 : 14, 4)
        mesh.add(stripe)
      }
    }
    return mesh
  })
  const loot = []
  let last = 0,
    alt = null,
    res = 1,
    frames = 0,
    measured = 0
  renderer.autoClear = false
  return {
    renderer,
    reset() {
      alt = null
      last = 0
    },
    draw(canvas, world, me, view, fx, t, touch, watching) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        aspect = w / h
      const dt = last ? clamp(t - last, 0.001, 0.12) : 0.016
      last = t
      // Keep phones and integrated GPUs responsive without reducing HUD clarity.
      frames++
      measured += dt
      if (frames === 12) {
        if (measured > 0.47) res = Math.max(0.56, res * 0.78)
        else if (measured < 0.23) res = Math.min(1, res + 0.1)
        frames = 0
        measured = 0
      }
      const base = Math.min(
        devicePixelRatio || 1.1,
        touch ? 1.55 : 1.32,
        Math.sqrt((software ? 413000 : 1670000) / (w * h)),
      )
      const width = Math.round(w * res * base),
        height = Math.round(h * res * base)
      if (glCanvas.width !== width || glCanvas.height !== height) renderer.setSize(width, height, false)
      const facing = watching ? me.angle : view.yaw
      const pitch = watching ? -0.105 : view.pitch
      camera.aspect = firstPerson.aspect = aspect
      camera.fov = fieldOfView(aspect)
      camera.updateProjectionMatrix()
      firstPerson.updateProjectionMatrix()
      const { land, sway, bob, breath } = posture(me, t)
      const eyeHeight = altitude(me) + me.landing * sizeFactor(me) * (me.bird === 6 ? 21 : 15)
      if (alt === null) alt = eyeHeight
      const before = alt
      alt += (eyeHeight - alt) * (1 - Math.exp(-19 * dt))
      alt = Math.max(ground(me.x, me.y) + 14, alt)
      const rise = (1 - land) * 1.25 * Math.sin(t * 5.7) + land * (bob * 0.63 + breath)
      camera.position.set(
        me.x - sway * 0.32 * Math.sin(facing),
        alt + rise,
        me.y + sway * 0.32 * Math.cos(facing),
      )
      camera.rotation.set(pitch, -facing - Math.PI / 2, -sway * 0.004, 'YXZ')
      landscape.update(camera, world, t)
      cursor = 0
      if (world.mode === 'control') {
        const color = zoneTint(world, me)
        const floor = part(disc, new T.Vector3(mid, plaza + 2, mid), color, 0.18)
        floor.scale.setScalar(controlRadius)
        floor.rotation.x = -Math.PI / 2
        const wall = part(boundary, new T.Vector3(mid, plaza + 92, mid), color, 0.085)
        wall.scale.set(controlRadius, 184, controlRadius)
        for (const dy of [6, 182]) {
          const band = part(boundary, new T.Vector3(mid, plaza + dy, mid), color, 0.86)
          band.scale.set(controlRadius, dy === 6 ? 11 : 3, controlRadius)
        }
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          const marker = part(
            shard,
            new T.Vector3(
              mid + controlRadius * Math.cos(a),
              plaza + 182 + 4 * Math.sin(t * 3 + i),
              mid + controlRadius * Math.sin(a),
            ),
            color,
            0.88,
          )
          marker.scale.set(6, 13, 6)
        }
      }
      for (const entry of cache) if (entry) entry.root.visible = false
      for (const p of world.units) {
        if (p.hp <= 0) continue
        const x = p.x,
          y = altitude(p),
          z = p.y
        const shade = part(disc, new T.Vector3(x, ground(x, z) + 3, z), 0x071429, 0.26 - 0.14 * p.lift)
        shade.rotation.x = -Math.PI / 2
        shade.scale.set((28 - 13 * p.landing) * sizeFactor(p), (16 + 4 * p.landing) * sizeFactor(p), 1)
        shade.rotation.z = -p.angle - Math.PI / 2
        if (p.swimming) {
          const ripple = part(ring, new T.Vector3(x, 3, z), 0xbfffff, 0.68)
          ripple.scale.set(24 + Math.sin(4 * t), 31 + 2 * Math.cos(t * 4), 10)
          ripple.rotation.x = -Math.PI / 2
          ripple.rotation.z = shade.rotation.z
        }
        if (p.id === me.id || distance(me, p) > (software ? 1030 : 1720)) continue
        let obj = cache[p.id]
        if (!obj || obj.kind !== p.bird) {
          if (obj) scene.remove(obj.root)
          obj = cache[p.id] = flyingBird(p.bird)
          obj.kind = p.bird
          scene.add(obj.root)
        }
        obj.root.visible = true
        obj.root.position.set(x, y + Math.sin(t * 7.7 + p.id) * 2 * (1 - p.landing), z)
        obj.update(p, t, ground)
      }
      for (const group of loot) group.visible = false
      let count = 0
      for (const item of world.items) {
        if (distance(me, item) > 1480) continue
        const i = +item.heal
        let group = loot[count]
        if (!group || group.kind !== i) {
          if (group) scene.remove(group)
          group = loot[count] = packs[i].clone()
          group.kind = i
          scene.add(group)
        }
        count++
        group.visible = true
        group.position.set(item.x, ground(item.x, item.y) + 57 + Math.sin(t * 2.6 + item.y) * 4, item.y)
        group.rotation.y = t * 1.7
      }
      for (const q of world.shots) {
        if (q.delay > 0 || distance(q, me) > 1400) continue
        const tint = q.kind === 10 ? rainbow[q.id % 5] : birds[world.units[q.owner].bird].tint
        const a = new T.Vector3(q.x, q.h, q.y)
        const length = distance(me, q)
        const dir = new T.Vector3(Math.cos(q.a), q.vy / (q.speed || 680), Math.sin(q.a)).normalize()
        const muzzle = clamp(length / 182, 0.09, 1)
        const radius = muzzle * (q.kind === 13 ? 11 : q.kind === 14 ? 7 : q.kind === 11 ? 2.2 : 5.5)
        // Offset the muzzle from the eye. A centered first-person projectile
        // otherwise covers the entire view when the trigger is pressed.
        if (q.owner === me.id) {
          if (length < 19) continue
          a.y -= clamp(1 - length / 175, 0, 1) * 18
        }
        const b = a.clone().addScaledVector(dir, -Math.min(54, length * 0.32))
        line(b, a, tint, radius * 0.57, 0.76)
        const isSharp = [0, 1, 3, 5, 8, 11, 15, 19, 22, 24, 25].includes(q.kind) || q.style === 'lance'
        const core = part(isSharp ? shard : orb, a, 0xfffcde)
        core.scale.set(radius * 0.7, radius * (isSharp ? 2.3 : 0.7), radius * 0.7)
        core.quaternion.setFromUnitVectors(up, dir)
        const glow = part(core.geometry, a, tint, 0.32)
        glow.quaternion.copy(core.quaternion)
        glow.scale.copy(core.scale).multiplyScalar(2.1)
        if (q.kind === 14 || q.kind === 28 || q.kind === 2 || q.kind === 23) {
          const loop = part(q.kind === 28 || q.kind === 2 ? crescent : ring, a, tint, 0.89)
          loop.scale.setScalar(muzzle * ((q.width || 0) + 13))
          loop.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir)
          loop.rotateZ(t * 11 + q.id * 3.14)
        }
      }
      for (const f of world.fields) {
        const base = ground(f.x, f.y),
          col = birds[f.kind].tint
        const r = f.kind === 9 ? 32 : f.r
        const rim = part(halo, new T.Vector3(f.x, base + 6, f.y), col, 0.8)
        rim.rotation.x = Math.PI / 2
        rim.scale.setScalar(r)
        const pillar = part(shaft, new T.Vector3(f.x, base + 68, f.y), col, 0.17)
        pillar.scale.set(r, 136, r)
        for (let j = 0; j < 20; j++) {
          const a = t * 3 + j * 2.4
          part(
            orb,
            new T.Vector3(
              f.x + r * 0.86 * Math.cos(a),
              base + 10 + ((j * 29 + t * 62) % 152),
              f.y + r * 0.86 * Math.sin(a),
            ),
            col,
            0.75,
          ).scale.setScalar(3)
        }
      }
      for (const e of fx)
        if (e.from) {
          line(
            new T.Vector3(e.from.x, e.from.h, e.from.y),
            new T.Vector3(e.x, e.h, e.y),
            birds[e.value].tint,
            7,
            1 - e.age / e.duration,
          )
        }
      for (let i = cursor; i < pool.length; i++) pool[i].visible = false
      for (const wing of wings) if (wing) wing.root.visible = false
      if (!wings[me.bird]) {
        wings[me.bird] = eyes(me.bird)
        arms.add(wings[me.bird].root)
      }
      const wing = wings[me.bird]
      wing.root.visible = land < 1
      wing.root.position.y = -land * 18
      wing.update(aspect, t, Math.min(1, Math.abs(before - alt) * 0.22))
      renderer.clear()
      renderer.render(scene, camera)
      renderer.clearDepth()
      renderer.render(arms, firstPerson)
      overlay(
        canvas,
        camera,
        world,
        me,
        watching ? { ...view, yaw: facing } : view,
        fx,
        landscape.map,
        touch,
        watching,
      )
    },
  }
}
let engine
export function prepareFlight() {
  if (engine === undefined) engine = build()
  engine?.reset()
  return engine
}
