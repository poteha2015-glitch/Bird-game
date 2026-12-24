import * as T from 'three'
import type { Layout } from './world'

// One shared map anchors the soil, distant grass and the pattern of near blades
// to the same world coordinates. R: dryness, G: light, B: height. The alpha
// channel carries a separately tiled carpet of short blades and fine litter.
const resolution = 512
const span = 120
const cache = new WeakMap<Layout, Uint8Array>()
const saturate = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => x * x * (3 - 2 * x)

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function pattern(w: Layout) {
  const saved = cache.get(w)
  if (saved) return saved
  const n = resolution
  const rng = randomSource(175)
  const data = new Uint8Array(n * n * 4)
  const lut = Float32Array.from({ length: 256 * 256 }, rng)
  const at = (x: number, y: number) => lut[(x & 255) + (y & 255) * 256]
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const u = smooth(x - i),
      v = smooth(y - j)
    return (
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
      (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    )
  }
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n - 0.5) * span
    const left = w.land.find((b) => b.max.x < 0 && z >= b.min.z && z < b.max.z)
    const right = w.land.find((b) => b.min.x > 0 && z >= b.min.z && z < b.max.z)
    // Keep the winding tracks and stone stairs clear.
    const trail = Math.sign(z) * (19.5 + 2 * Math.cos(((Math.abs(z) - 4) * 0.28) / 1.2))
    for (let i = 0; i < n; i++) {
      const index = (j * n + i) * 4
      data[index + 3] = 72 + 110 * rng()
      const x = ((i + 0.5) / n - 0.5) * span
      const edge = x < 0 ? left?.max.x : right?.min.x
      if (edge === undefined) continue
      const bank = Math.abs(x) - Math.abs(edge)
      const u = x + 0.73 * noise(x * 0.49, z * 0.48),
        v = z + 0.92 * noise(z * 0.39, x * 0.33)
      const wide = noise(u * 0.11 - v * 0.035, v * 0.14 + u * 0.026)
      const patch = noise(v * 0.28 + 19, u * 0.41)
      const leaf = noise(u * 1.72, v * 1.4)
      const trailDistance = Math.abs(x - trail) + 0.68 * (leaf - 0.5)
      const track = Math.abs(z) < 47 ? smooth(saturate((trailDistance - 1.42) / 0.76)) : 1
      const stairs = Math.abs(x) < 27 ? saturate((Math.abs(z) - 2.84) * 2) : 1
      const moisture = saturate(bank * 0.38)
      const dry = 0.56 * wide + 0.29 * patch + 0.15 * leaf
      const hue = saturate(dry * 1.46 - 0.2 + 0.23 * (1 - track) - 0.14 * (1 - moisture))
      const light = 0.45 + 0.21 * leaf + 0.21 * patch + 0.1 * wide + 0.14 * (rng() - 0.5)
      data[index] = 255 * hue
      data[index + 1] = 255 * light * (0.74 + 0.26 * moisture)
      data[index + 2] =
        255 * saturate((bank - 0.13) * 5) * track * stairs * saturate(0.11 + 0.74 * patch + 0.29 * leaf)
    }
  }
  // Diffuse contact bands under roots and walls remain visible with shadows off.
  function bed(x: number, z: number, rx: number, rz: number, width: number, amount: number) {
    const units = n / span
    const radius = (Math.max(rx, rz) + width) * units
    const cx = (x / span + 0.5) * n,
      cz = (z / span + 0.5) * n
    for (let j = Math.max(0, Math.floor(cz - radius)); j < Math.min(n, cz + radius); j++) {
      for (let i = Math.max(0, Math.floor(cx - radius)); i < Math.min(n, cx + radius); i++) {
        const dx = Math.max(0, Math.abs(i + 0.5 - cx) / units - rx)
        const dz = Math.max(0, Math.abs(j + 0.5 - cz) / units - rz)
        const k = (j * n + i) * 4
        const shade = 1 - smooth(saturate(Math.sqrt(dx * dx + dz * dz) / width))
        data[k + 1] *= 1 - amount * shade
        data[k + 2] *= 1 - 0.78 * shade
      }
    }
  }
  for (const tree of w.trees) bed(tree.x, tree.z, 0.19, 0.19, 2.52 * tree.size, 0.68)
  for (const h of w.houses) bed(h.x, h.z, h.w / 2, h.d / 2, 1.52, 0.62)
  for (const s of [-1, 1]) {
    bed(24 * s, 32 * s, 1.42, 1.42, 3.98, 0.83)
    bed(16 * s, 0, 9.7, 2.73, 1.08, 0.61)
    for (let j = 0; j < 8; j++) bed((29 + j * 2) * s, 25 * s, 0, 0, 0.7, 0.56)
  }

  // Draw short, directionally clustered strokes into the tile, wrapping each
  // stroke around either edge. Mipmaps average them smoothly during a dive.
  for (let k = 0; k < 19600; k++) {
    const x = rng() * n,
      y = rng() * n
    const wind = 2.8 * noise(x * 0.019, y * 0.024) + rng() * 2.36
    const length = 3 + 9 * rng()
    const value = rng() > 0.57 ? 178 + 77 * rng() : 5 + 82 * rng()
    for (let j = 0; j < length; j++) {
      const u = (x + j * Math.cos(wind) - 0.021 * j * j) & (n - 1)
      const v = (y + j * Math.sin(wind)) & (n - 1)
      data[(v * n + u) * 4 + 3] = value
    }
  }
  cache.set(w, data)
  return data
}

const paint = `
vec3 meadowColor(vec3 p){
  vec3 moss=mix(vec3(.051,.142,.054),vec3(.183,.354,.078),smoothstep(.0,.63,p.r));
  vec3 straw=mix(moss,vec3(.407,.437,.125),smoothstep(.57,.98,p.r));
  return straw*(p.g*1.28);
}
`

function floor(scene: T.Scene, w: Layout, map: T.DataTexture, clock: { value: number }) {
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = []
  for (const { min, max } of w.land) {
    const n = vertices.length / 3
    for (const [x, z] of [
      [min.x, min.z],
      [min.x, max.z],
      [max.x, max.z],
      [max.x, min.z],
    ]) {
      vertices.push(x, max.y, z)
      uv.push(0.5 + x / span, 0.5 + z / span)
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const soil = new T.MeshLambertMaterial({ map })
  soil.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = clock
    shader.fragmentShader =
      'uniform float meadowTime;\n' +
      paint +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 patchColor=texture2D(map,vMapUv).rgb;
        vec2 plane=(vMapUv-.5)*120.;
        vec2 crosswind=mat2(.8,.6,-.6,.8)*plane;
        float fiber=texture2D(map,plane*.14).a-.5;
        float shortGrass=texture2D(map,crosswind*.33).a-.5;
        float fleck=texture2D(map,crosswind*.037+patchColor.rr*.005).a-.5;
        float drift=sin(plane.x*.85+plane.y*.37+meadowTime*2.+patchColor.r*3.);
        vec3 lawn=meadowColor(patchColor);
        diffuseColor.rgb*=lawn*(1.+fiber*.61+shortGrass*.36+fleck*.55+.052*drift);
      `,
      )
  }
  const mesh = new T.Mesh(geo, soil)
  mesh.receiveShadow = true
  scene.add(mesh)
}

function blades(scene: T.Scene, map: T.DataTexture, clock: { value: number }, lite: boolean) {
  // A single instanced tuft follows the camera. Instances wrap only at the
  // invisible far edge. Every blade remains rooted at a stable world position.
  const rng = randomSource(645)
  const geo = new T.InstancedBufferGeometry()
  const vertices: number[] = [],
    normals: number[] = [],
    offsets: number[] = [],
    indices: number[] = []
  for (let j = 0; j < 5; j++) {
    const a = 2.39996 * j
    const x = 0.113 * Math.sin(a),
      z = 0.113 * Math.cos(a)
    const width = 0.041 + 0.028 * rng(),
      h = 0.33 + 0.39 * rng()
    const right = width * Math.cos(a + 0.46),
      forward = width * Math.sin(a + 0.46)
    const n = vertices.length / 3
    vertices.push(x - right, 0, z + forward, x + right, 0, z - forward)
    if (j === 0 && !lite) {
      // One curling blade bends at a second joint near the tip.
      vertices.push(
        x * 1.52 - right * 0.72,
        h * 0.63,
        z * 1.52 + forward * 0.72,
        x * 1.52 + right * 0.72,
        h * 0.63,
        z * 1.52 - forward * 0.72,
      )
      indices.push(n, n + 1, n + 2, n + 1, n + 2, n + 3, n + 2, n + 3, n + 4)
    } else indices.push(n, n + 1, n + 2)
    vertices.push(x * (1.93 + rng()), h, z * (1.93 + rng()))
    for (let i = n; i < vertices.length / 3; i++) normals.push(x * 2, 0.958, z * 2)
  }
  const count = lite ? 1400 : 4160
  for (let i = 0; i < count; i++) offsets.push(rng(), rng(), rng(), rng())
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(offsets), 4))
  geo.instanceCount = count
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = clock
    shader.uniforms.patternMap = { value: map }
    shader.uniforms.strideSize = { value: lite ? 18 : 27 }
    shader.vertexShader =
      paint +
      `
      attribute vec4 seed;
      uniform sampler2D patternMap;
      uniform float meadowTime;
      uniform float strideSize;
      varying vec3 vBlade;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      // Favour terrain ahead of the bird without letting grass slide as we turn.
      vec2 center=cameraPosition.xz-.2*strideSize*vec2(viewMatrix[0].z,viewMatrix[2].z);
      vec2 relative=(fract(seed.xy-center/strideSize+.5)-.5)*strideSize;
      vec2 origin=center+relative;
      vec3 patchColor=texture2D(patternMap,origin/120.+.5).rgb;
      float radius=length(relative)/strideSize;
      float fade=1.-smoothstep(.255+.11*seed.z,.49,radius);
      fade*=smoothstep(.09,.82,length(origin-cameraPosition.xz)+abs(cameraPosition.y-2.27));
      float height=patchColor.b*fade*(.72+.86*seed.w);
      if(abs(origin.x)>59.75 || abs(origin.y)>53.75)height=0.;
      float angle=6.283*seed.z;
      vec2 lateral=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xz;
      float gust=sin(origin.x*.85+origin.y*.37+meadowTime*2.+patchColor.r*3.);
      float breeze=.29*gust+.094*cos(meadowTime*4.3+angle);
      lateral+=position.y*position.y*vec2(.31+breeze,.162*gust);
      vec3 transformed=vec3(origin.x,1.982,origin.y)+
        vec3(lateral.x*min(1.0,height*1.81),position.y*height,lateral.y*min(1.0,height*1.81));
      float tip=smoothstep(.03,.54,position.y);
      vBlade=meadowColor(patchColor)*mix(.49,1.67+.26*gust,tip)*(.79+.43*seed.w);
      vBlade+=tip*.054*vec3(1.,.68,.16);
      vBlade+=vec3(.39,.21,.069)*tip*smoothstep(.61,.95,patchColor.r)*seed.z;
    `,
      )
    shader.fragmentShader =
      'varying vec3 vBlade;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vBlade;').replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        normal*=faceDirection;
      `,
      )
  }
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.receiveShadow = !lite
  scene.add(mesh)
}

export function meadow(scene: T.Scene, w: Layout, lite: boolean, preview: boolean, trail: T.Material) {
  const map = new T.DataTexture(pattern(w), resolution, resolution)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = lite ? 1 : 4
  map.needsUpdate = true
  const clock = { value: 0 }
  floor(scene, w, map, clock)
  // Dust catches in the irregular edges of the original path meshes.
  trail.onBeforeCompile = (shader) => {
    shader.uniforms.patternMap = { value: map }
    shader.vertexShader =
      'varying vec3 worldPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldPoint=position;',
      )
    shader.fragmentShader =
      'varying vec3 worldPoint;uniform sampler2D patternMap;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float grit=texture2D(patternMap,worldPoint.xz*.19).a;
        vec3 pigment=texture2D(patternMap,worldPoint.xz*.03).rgb;
        float dry=smoothstep(2.003,2.073,worldPoint.y+grit*.015);
        diffuseColor.rgb*=mix(vec3(.29,.48,.35),vec3(.91,.97,1.56),dry);
        diffuseColor.rgb*=.53+.35*grit+.29*pigment.g+.13*pigment.r;
      `,
      )
  }
  if (!preview) blades(scene, map, clock, lite)
  return (time: number) => {
    clock.value = time
  }
}
