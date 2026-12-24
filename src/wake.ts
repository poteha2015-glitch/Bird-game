import * as T from 'three'
import type { Player } from './game'

// Locate the two outermost flight feathers once in the neutral pose. Store
// coordinates local to their actual moving meshes, independent of the rig.
function primaryTips(root: T.Group) {
  const tips = [-1, 1].map((side) => ({
    side,
    mesh: root as T.Object3D,
    local: new T.Vector3(),
    extent: 0,
  }))
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const transform = new T.Matrix4(),
    point = new T.Vector3()
  root.traverse((part) => {
    if (!(part instanceof T.Mesh)) return
    const vertices = part.geometry.getAttribute('position')
    transform.multiplyMatrices(inverse, part.matrixWorld)
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(transform)
      const tip = tips[point.x < 0 ? 0 : 1]
      const extent = tip.side * point.x
      if (extent > tip.extent) {
        tip.extent = extent
        tip.mesh = part
        tip.local.fromBufferAttribute(vertices, i)
      }
    }
  })
  return tips
}

// A short ribbon of air left behind each wing. World-space history makes
// the line follow individual beats, banks and dives even when the camera turns.
export function wake(scene: T.Scene, root: T.Group) {
  const history = 30,
    subdivisions = 4
  const samples = (history - 1) * subdivisions + 1
  const positions = new T.Float32BufferAttribute(new Float32Array(samples * 4 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const opacity = new T.Float32BufferAttribute(new Float32Array(samples * 4), 1).setUsage(
    T.DynamicDrawUsage,
  )
  const triangles: number[] = []
  const ends = primaryTips(root).map((tip, k) => {
    const start = k * samples * 2
    for (let i = 0; i < samples - 1; i++) {
      const n = start + i * 2
      triangles.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
    const points = Array.from({ length: history }, () => ({ pos: new T.Vector3(), time: -100 }))
    const path = new T.CatmullRomCurve3(
      points.map((pt) => pt.pos),
      false,
      'catmullrom',
      0.45,
    )
    const smooth = Array.from({ length: samples }, () => new T.Vector3())
    return { ...tip, start, points, path, smooth }
  })
  const geometry = new T.BufferGeometry()
  geometry.setIndex(triangles)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('strength', opacity)
  const trail = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute float strength;
    varying float alpha,across;
    void main(){
      alpha=strength;
      across=mod(float(gl_VertexID),2.)*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying float alpha,across;
    void main(){
      float weight=1.-abs(across);
      gl_FragColor=vec4(.71,.91,1.,alpha*weight*weight);
      #include <colorspace_fragment>
    }`,
    }),
  )
  trail.frustumCulled = false
  trail.visible = false
  scene.add(trail)
  const tangent = new T.Vector3(),
    view = new T.Vector3(),
    normal = new T.Vector3(),
    last = new T.Vector3()
  let previous = -Infinity
  return (camera: T.Camera, p: Player, t: number, count: number) => {
    const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z)
    const power = T.MathUtils.smoothstep(speed, 4, 13)
    if (count > 0 || p.sitting || p.landed || p.respawn || p.found || !root.visible || !power) {
      trail.visible = false
      previous = -Infinity
      return
    }
    const reset = t - previous > 0.22 || t < previous || last.distanceToSquared(root.position) > 16
    last.copy(root.position)
    previous = t
    const boost = p.dashing || p.diving || p.attacking
    const duration = Math.min(0.235, 3.8 / speed)
    const density = (boost ? 0.91 : p.flapping ? 0.66 : 0.51) * power
    for (const { mesh, local, points, path, smooth, start } of ends) {
      for (let i = history - 1; i > 0; i--) {
        points[i].pos.copy(points[i - 1].pos)
        points[i].time = points[i - 1].time
      }
      const head = points[0]
      head.time = t
      mesh.localToWorld(head.pos.copy(local))
      if (reset)
        for (const sample of points) {
          sample.pos.copy(head.pos)
          sample.time = t
        }
      // Subdivide between consecutive renders so the wake stays round at 30 Hz.
      for (let i = 0; i < samples; i++) path.getPoint(i / (samples - 1), smooth[i])
      normal.set(0, 1, 0)
      for (let i = 0; i < samples; i++) {
        const pos = smooth[i],
          j = Math.floor(i / subdivisions)
        const time = T.MathUtils.lerp(
          points[j].time,
          points[Math.min(history - 1, j + 1)].time,
          i / subdivisions - j,
        )
        const life = 1 - T.MathUtils.smoothstep(t - time, 0, duration)
        tangent.subVectors(smooth[Math.max(0, i - 1)], smooth[Math.min(i + 1, samples - 1)])
        view.subVectors(camera.position, pos)
        tangent.cross(view)
        if (tangent.lengthSq() > 1e-8) {
          tangent.normalize()
          normal.copy(tangent.multiplyScalar(tangent.dot(normal) < 0 ? -1 : 1))
        }
        const w = (boost ? 0.083 : 0.057) * (0.6 + life * 0.4)
        const n = start + i * 2
        for (let edge = 0; edge < 2; edge++) {
          const side = w * (2 * edge - 1)
          positions.setXYZ(
            n + edge,
            pos.x + side * normal.x,
            pos.y + side * normal.y,
            pos.z + side * normal.z,
          )
          opacity.setX(n + edge, density * life)
        }
      }
    }
    positions.needsUpdate = opacity.needsUpdate = true
    trail.visible = !reset
  }
}
