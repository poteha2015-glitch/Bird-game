import * as T from 'three'
import { owned } from './progress.js'
import { birds } from './birds.js'
import { flyingBird } from './flock.js'
import { gaits } from './gait.js'
import { icon } from './icons.js'
import { asset } from './asset.js'

// One small, reusable stage. It never renders while a match is running.
function studio() {
  const canvas = document.createElement('canvas')
  canvas.id = 'bird3d'
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-60, 60, 45, -45, 0.1, 550)
  const light = (color, n, x, y, z) => {
    const l = new T.DirectionalLight(color, n)
    l.position.set(x, y, z)
    scene.add(l)
  }
  scene.add(new T.HemisphereLight(0xfff6f0, 0xacc4ff, 1.58))
  light(0xffe6c6, 2.1, -0.65, 1, 0.62)
  light(0x9fe5ff, 2.55, 0.45, 0.67, -1)
  light(0x98caff, 0.55, 1, 0.2, 0.3)
  const pad = new T.Group()
  scene.add(pad)
  function disk(r, h, y, c, lit = false) {
    const material = lit ? new T.MeshLambertMaterial({ color: c }) : new T.MeshBasicMaterial({ color: c })
    const part = new T.Mesh(new T.CylinderGeometry(r, r - 0.45, h, 80), material)
    part.position.y = y
    pad.add(part)
  }
  disk(44, 4, -3.6, 0x193361, true)
  disk(44.2, 0.7, -1.7, 0x74e8ff)
  disk(44, 1.5, -0.88, 0x356aa4, true)
  disk(42, 0.2, -0.18, 0x89e2fc)
  disk(41, 0.1, -0.08, 0x356798, true)
  const ticks = new T.InstancedMesh(
    new T.BoxGeometry(0.52, 0.06, 2.35),
    new T.MeshBasicMaterial({ color: 0xb6edff }),
    48,
  )
  const dummy = new T.Object3D()
  for (let i = 0; i < 48; i++) {
    const a = (2 * Math.PI * i) / 48
    dummy.position.set(39 * Math.sin(a), 0, 39 * Math.cos(a))
    dummy.rotation.y = a
    dummy.scale.x = i % 6 === 0 ? 4 : 1
    dummy.updateMatrix()
    ticks.setMatrixAt(i, dummy.matrix)
  }
  pad.add(ticks)
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 128
  const c = stamp.getContext('2d')
  const fade = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, '#00091dff')
  fade.addColorStop(0.59, '#00071c7a')
  fade.addColorStop(1, '#000c2900')
  c.fillStyle = fade
  c.fillRect(0, 0, 128, 128)
  const tex = new T.CanvasTexture(stamp)
  const shadows = [0, 1, 2].map(() => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    )
    mesh.rotation.x = -Math.PI / 2
    scene.add(mesh)
    return mesh
  })
  let model
  const models = []
  return {
    canvas,
    render(id, mode, t, yaw, tilt, land, travel, motion) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const ratio = Math.min(2, devicePixelRatio || 1)
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio))
        renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
      if (model !== models[id] || !model) {
        if (model) scene.remove(model.root)
        model = models[id] ??= flyingBird(id)
        scene.add(model.root)
      }
      const gait = gaits[id],
        high = gait.height > 30,
        air = 1 - land
      const full = high ? 105 : id === 19 ? 99 : 81
      const size =
        (land * Math.max(full, ((high ? 111 : 97) * h) / w) +
          air * Math.max(109, ((id === 7 ? 164 : 138) * h) / w)) /
        2
      camera.left = (-size * w) / h
      camera.right = (size * w) / h
      camera.top = size
      camera.bottom = -size
      const target = (high ? 40 : id === 19 ? 37 : 30) * land + air * 33
      camera.position.set(0, target + 195 * Math.sin(tilt), 195 * Math.cos(tilt))
      camera.lookAt(0, target, 0)
      camera.updateProjectionMatrix()
      model.update({ bird: id, id, angle: yaw, pitch: 0, motion, landing: land, travel }, t)
      const y = gait.height * land + air * (48 + 2 * Math.sin(t * 4.3))
      model.root.position.y = y
      pad.rotation.y = model.root.rotation.y
      shadows[0].position.y = 0.06
      shadows[0].rotation.z = model.root.rotation.y
      shadows[0].scale.set(22 + air * 6, 27 + air * 4, 1)
      shadows[0].material.opacity = 0.8 - air * 0.57
      model.legs.forEach(({ foot }, i) => {
        const shadow = shadows[i + 1]
        shadow.position.copy(foot.position).applyQuaternion(model.root.quaternion)
        shadow.material.opacity = Math.max(0, 0.84 - (foot.position.y + y) * 0.112) * land
        shadow.position.y = 0.12
        shadow.rotation.z = model.root.rotation.y
        shadow.scale.set(6, 9, 1)
      })
      renderer.render(scene, camera)
    },
  }
}

let stage
export function showcase(initial, popup, remember, progress) {
  if (stage === undefined) stage = studio()
  const modal = document.querySelector('#modal')
  popup(
    birds[initial].name,
    `<div class="modelStage">
    <button class="tool" id="prevBird" aria-label="Предыдущая птица">${icon('back')}</button>
    <div id="perch"></div>
    <button class="tool" id="nextBird" aria-label="Следующая птица">${icon('back')}</button>
    <div class="index"></div>
  </div>
  <div class="motions" role="group" aria-label="Анимация">
    <button data-motion="idle">Покой</button>
    <button data-motion="walk" aria-pressed="true">Ходьба</button>
    <button data-motion="fly">Полёт</button>
  </div>
  <div class="modelPick"><span>Проведи по птице, чтобы повернуть</span>
  <button class="primary" id="select3d">${icon('check')} Выбрать</button></div>`,
  )
  const find = (q) => modal.querySelector(q)
  const perch = find('#perch')
  let id = initial,
    mode = 'walk',
    yaw = 0.73,
    tilt = 0.164,
    travel = 0,
    land = 1,
    motion = 1
  const select = (next) => {
    id = (next + birds.length) % birds.length
    const pick = find('#select3d')
    const open = owned(progress, id)
    pick.disabled = !open
    pick.innerHTML = open ? icon('check') + ' Выбрать' : icon('lock') + ' В сундуках'
    find('h2').textContent = birds[id].name
    find('.index').textContent = String(id + 1).padStart(2, '0') + ' / ' + birds.length
    if (!stage) perch.innerHTML = `<img src="${asset('art/b' + id + '.webp')}" alt="${birds[id].name}">`
  }
  find('#prevBird').onclick = () => select(id - 1)
  find('#nextBird').onclick = () => select(id + 1)
  find('#select3d').onclick = () => remember(id)
  select(initial)
  if (!stage) {
    find('.motions').hidden = true
    find('.modelPick span').textContent = 'Для просмотра в 3D нужен WebGL 2'
    return
  }
  const canvas = stage.canvas
  perch.append(canvas)
  let drag = null
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    yaw -= (e.clientX - drag.x) * 0.012
    tilt = T.MathUtils.clamp(tilt + (e.clientY - drag.y) * 0.007, 0.06, 0.65)
    drag.x = e.clientX
    drag.y = e.clientY
  }
  canvas.onlostpointercapture = () => (drag = null)
  const modes = modal.querySelectorAll('[data-motion]')
  for (const button of modes)
    button.onclick = () => {
      mode = button.dataset.motion
      for (const m of modes) m.setAttribute('aria-pressed', m === button)
    }
  let now = performance.now(),
    time = 0
  function loop3d(next) {
    if (!modal.open || canvas.parentNode !== perch || !perch.isConnected) return
    const dt = Math.max(0, Math.min(0.09, (next - now) * 0.001))
    now = next
    time += dt
    land = T.MathUtils.clamp(land + (mode === 'fly' ? -1 : 1) * dt * 2, 0, 1)
    motion = T.MathUtils.clamp(motion + (mode === 'walk' ? 1 : -1) * dt * 6, 0, 1)
    travel += dt * gaits[id].stride * motion * (id === 6 || id === 28 ? 0.69 : id === 1 ? 1.12 : 1)
    stage.render(id, mode, time, yaw, tilt, land, travel, motion)
    requestAnimationFrame(loop3d)
  }
  loop3d(now)
}
