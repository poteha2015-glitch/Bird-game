import * as T from 'three'
const cube = new T.BoxGeometry()
const contour = new T.SphereGeometry(1, 24, 16)
const oval = new T.SphereGeometry(1, 10, 7)
const pebble = new T.IcosahedronGeometry(1, 0)
const tmp = new T.Vector3(),
  normal = new T.Vector3(),
  color = new T.Color(),
  up = new T.Vector3(0, 1, 0)
const mat = new T.Matrix4(),
  rotation = new T.Quaternion(),
  nm = new T.Matrix3()
const cylinderCache = new Map()
export const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })

// Bake material tints and transforms into common buffers instead of issuing
// a separate draw call for every branch, feather and column.
export class Batch {
  pos = []
  norm = []
  rgb = []
  idx = []
  part(src, shade, x, y, z, w, h, d, rot = null) {
    const n = this.pos.length / 3,
      a = src.attributes
    color.set(shade)
    rotation.identity()
    if (rot?.isQuaternion) rotation.copy(rot)
    else if (rot) rotation.setFromEuler(new T.Euler(...rot))
    mat.compose(tmp.set(x, y, z), rotation, normal.set(w, h, d))
    nm.getNormalMatrix(mat)
    for (let i = 0; i < a.position.count; i++) {
      tmp.fromBufferAttribute(a.position, i).applyMatrix4(mat)
      normal.fromBufferAttribute(a.normal, i).applyNormalMatrix(nm)
      this.pos.push(tmp.x, tmp.y, tmp.z)
      this.norm.push(normal.x, normal.y, normal.z)
      this.rgb.push(color.r, color.g, color.b)
    }
    if (src.index) for (const i of src.index.array) this.idx.push(n + i)
    else for (let i = 0; i < a.position.count; i++) this.idx.push(n + i)
  }
  tri(a, b, c, one, two = one, three = one) {
    const index = this.pos.length / 3
    normal
      .set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(tmp.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
      .normalize()
    this.pos.push(...a, ...b, ...c)
    for (const tint of [one, two, three]) {
      color.set(tint)
      this.rgb.push(color.r, color.g, color.b)
      this.norm.push(normal.x, normal.y, normal.z)
    }
    this.idx.push(index, index + 1, index + 2)
  }
  box(...args) {
    this.part(cube, ...args)
  }
  smooth(...args) {
    this.part(contour, ...args)
  }
  ball(...args) {
    this.part(oval, ...args)
  }
  rock(...args) {
    this.part(pebble, ...args)
  }
  tube(shade, a, b, r1, r2 = r1, sides = 8) {
    const ratio = r2 / r1,
      key = sides + '-' + ratio.toFixed(2)
    if (!cylinderCache.has(key)) cylinderCache.set(key, new T.CylinderGeometry(ratio, 1, 1, sides))
    tmp.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = tmp.length(),
      q = new T.Quaternion().setFromUnitVectors(up, tmp.normalize())
    this.part(
      cylinderCache.get(key),
      shade,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r1,
      length,
      r1,
      q,
    )
  }
  mesh(material = paint) {
    const g = new T.BufferGeometry()
    for (const [name, data] of [
      ['position', this.pos],
      ['normal', this.norm],
      ['color', this.rgb],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3))
    g.setIndex(this.idx)
    return new T.Mesh(g, material)
  }
}
