import * as T from 'three'
import { size, mid, plaza, height, heights, segments, biome, smooth, noise, coverHeight } from './island.js'
import { rng, rocks } from './world.js'
import { plaza as paintPlaza } from './terrain.js'
import { asset } from './asset.js'
import { buildScenery } from './scenery.js'

const makeCanvas = (n) => Object.assign(document.createElement('canvas'), { width: n, height: n })
export function terrainColor(x, y, h) {
  const biomeId = biome(x, y)
  const n = noise(x / 197, y / 197),
    t = noise(x / 51, y / 51)
  const lush = new T.Color('#45652c').lerp(new T.Color('#abc756'), Math.min(1, 0.68 * n + 0.38 * t))
  const slope = Math.hypot(height(x + 9, y) - height(x - 9, y), height(x, y + 9) - height(x, y - 9)) / 18
  const cliff = new T.Color('#665849').lerp(new T.Color('#a9a293'), t)
  const land =
    biomeId === 2
      ? new T.Color('#a8c9e6').lerp(new T.Color('#f5fcff'), t)
      : biomeId === 3
        ? new T.Color('#bc6239').lerp(new T.Color('#ffcd84'), 0.58 * n + 0.42 * t)
        : lush
  if (biomeId === 3) cliff.set('#a34429')
  land.lerp(cliff, smooth(0.49, 1.05, slope) * 0.87)
  if (biomeId !== 3)
    land.lerp(new T.Color('#f3faff'), smooth(174, 292, h + t * 38) * (1 - smooth(0.62, 1.44, slope)))
  land.lerp(new T.Color(biomeId === 2 ? '#88cccc' : '#f6d79d'), smooth(29, 6, h))
  if (h < 0) land.set('#47dec3').lerp(new T.Color('#056292'), smooth(0, -54, h))
  return land
}

function grain() {
  const n = 256,
    buf = new Uint8Array(n * n * 4),
    rand = rng(257)
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = i >> 8
    buf[i * 4] = Math.min(
      255,
      255 * (0.28 * rand() + 0.36 * noise(x / 7, y / 7) + 0.36 * noise(x / 29, y / 29)),
    )
    buf[i * 4 + 1] = Math.floor(rand() * 255)
    buf[i * 4 + 2] = Math.floor(noise(x / 13, y / 13) * 255)
    buf[i * 4 + 3] = 255
  }
  const tex = new T.DataTexture(buf, n, n, T.RGBAFormat)
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping
  tex.needsUpdate = true
  return tex
}

function createSky(scene) {
  const ready = { value: 0 }
  const pano = new T.TextureLoader().load(asset('art/sky.webp'), () => {
    ready.value = 1
  })
  const sky = new T.Mesh(
    new T.SphereGeometry(6800, 44, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { pano: { value: pano }, ready },
      vertexShader: `
      varying vec3 d;
      void main(){
        d=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 d;
      uniform sampler2D pano;
      uniform float ready;
      void main(){
        vec3 dir=normalize(d);
        float a=atan(dir.x,dir.z);
        vec2 st=vec2(.54+.36*(abs(fract(a*.318309886+.22)*2.-1.)*2.-1.),.652+dir.y*.93+.023*sin(a*5.)+.012*sin(a*11.));
        vec3 col=mix(vec3(.39,.66,.89),texture2D(pano,clamp(st,.01,.998)).rgb,ready);
        col=mix(col,vec3(.11,.35,.64),smoothstep(.31,.58,dir.y));
        col=mix(vec3(.76,.863,.913),col,smoothstep(-.075,.045,dir.y));
        float glare=max(dot(dir,normalize(vec3(.66,.32,-.53))),0.);
        col+=vec3(.38,.28,.14)*pow(glare,18.)+vec3(1.,.98,.9)*pow(glare,460.);
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)
  return sky
}

function landMesh(scene, grainMap, shade) {
  const g = new T.PlaneGeometry(size, size, segments, segments)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position
  const cols = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const h = heights[i]
    pos.setY(i, h)
    terrainColor(pos.getX(i) + mid, pos.getZ(i) + mid, h).toArray(cols, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3))
  g.computeVertexNormals()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map: new T.CanvasTexture(shade) })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: grainMap }
    shader.fragmentShader = 'uniform sampler2D grainMap;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 fine=texture2D(grainMap,vMapUv*22.).rgb;
      float c=texture2D(grainMap,vMapUv*6.4).r;
      diffuseColor.rgb*=max(.35,.34+.43*c+.7*fine.r+.2*fine.g);
    `,
    )
  }
  const land = new T.Mesh(g, mat)
  land.position.set(mid, 0, mid)
  scene.add(land)
  const disk = makeCanvas(1024),
    ctx = disk.getContext('2d')
  ctx.translate(512 - mid, 512 - mid)
  paintPlaza(ctx, rng(50))
  const tex = new T.CanvasTexture(disk)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const floor = new T.Mesh(
    new T.PlaneGeometry(1024, 1024),
    new T.MeshLambertMaterial({ map: tex, alphaTest: 0.5, color: 0xdfdbca }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(mid, plaza + 1, mid)
  scene.add(floor)
}

function water(scene, detail) {
  const depths = new Uint8Array(heights.length)
  heights.forEach((v, i) => (depths[i] = Math.round(255 * Math.max(0, Math.min(1, (v + 82) / 128)))))
  const bed = new T.DataTexture(depths, segments + 1, segments + 1, T.RedFormat)
  bed.needsUpdate = true
  bed.magFilter = bed.minFilter = T.LinearFilter
  const clock = { value: 0 }
  const ocean = new T.Mesh(
    new T.PlaneGeometry(11000, 11000, 1, 1),
    new T.ShaderMaterial({
      uniforms: { detail: { value: detail }, bed: { value: bed }, time: clock },
      vertexShader: `varying vec3 pos;
      void main(){vec4 wp=modelMatrix*vec4(position,1.);pos=wp.xyz;
      gl_Position=projectionMatrix*viewMatrix*wp;}`,
      fragmentShader: `
      varying vec3 pos;
      uniform sampler2D detail;
      uniform sampler2D bed;
      uniform float time;
      void main(){
        vec2 uv=pos.xz*.0035;
        float depth=82.-128.*texture2D(bed,(pos.xz/3600.*216.+.5)/217.).r;
        vec3 eye=normalize(cameraPosition-pos);
        float dist=length(pos-cameraPosition);
        vec3 n=texture2D(detail,uv*vec2(.85,2.)+time*.032).rgb;
        vec3 w=texture2D(detail,uv.yx*vec2(1.7,.67)-time*.018).rgb;
        float ridge=n.r+w.r-1.;
        vec3 normal=normalize(vec3(.2*ridge,1.,.21*(n.b-w.b)));
        float glint=max(0.,dot(reflect(-eye,normal),normalize(vec3(.66,.32,-.53))));
        vec3 col=mix(vec3(.24,.91,.79),vec3(.035,.46,.69),smoothstep(0.,47.,depth+ridge*13.));
        col+=.105*ridge;
        col=mix(col,vec3(.48,.78,.95),.65*pow(1.-max(0.,dot(eye,normal)),3.));
        col+=pow(glint,140.)*.95;
        float foam=(1.-smoothstep(.3,6.,depth+2.7*ridge+sin(time*2.+n.b*6.)))*(.33+.57*w.r);
        col+=foam*vec3(.82,.69,.63);
        col=mix(col,vec3(.76,.863,.913),smoothstep(700.,3450.,dist));
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  )
  ocean.rotation.x = -Math.PI / 2
  ocean.position.set(mid, 0, mid)
  scene.add(ocean)
  return clock
}

function minimap() {
  const n = 360,
    map = makeCanvas(n),
    c = map.getContext('2d'),
    pixels = c.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const X = x * 10,
        Y = y * 10,
        h = height(X, Y)
      const color = terrainColor(X, Y, h)
      const shade =
        h > 0
          ? Math.max(0.4, Math.min(1.28, 0.97 + (height(X + 6, Y + 4) - height(X - 6, Y - 4)) * 0.043))
          : 1
      color.convertLinearToSRGB()
      const offset = (y * n + x) * 4
      pixels.data[offset] = color.r * 255 * shade
      pixels.data[offset + 1] = color.g * 255 * shade
      pixels.data[offset + 2] = color.b * 255 * shade
      pixels.data[offset + 3] = 255
    }
  c.putImageData(pixels, 0, 0)
  c.scale(0.1, 0.1)
  for (const p of rocks) {
    c.fillStyle = p.type > 8 ? '#ffd433' : '#112b434c'
    c.beginPath()
    c.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    c.fill()
  }
  paintPlaza(c, rng(50))
  return map
}
export function environment(scene, software) {
  const sky = createSky(scene),
    detail = grain()
  const shadows = makeCanvas(1024),
    ctx = shadows.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.scale(1024 / size, 1024 / size)
  const cast = (x, y, r, h) => {
    ctx.save()
    ctx.translate(x - 0.28 * h, y + 0.16 * h)
    ctx.rotate(-0.53)
    ctx.scale(r + h * 0.59, r * 1.35)
    const shade = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1)
    shade.addColorStop(0, '#2f43649e')
    shade.addColorStop(0.58, '#28385c70')
    shade.addColorStop(1, '#34507900')
    ctx.fillStyle = shade
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (const p of rocks) cast(p.x, p.y, p.r, coverHeight(p))
  buildScenery(scene, cast, software, detail)
  landMesh(scene, detail, shadows)
  const clock = water(scene, detail)
  const curtain = new T.Mesh(
    new T.CylinderGeometry(1, 1, 960, 128, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      uniforms: { time: clock },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float time;varying vec2 v;
      void main(){float bands=pow(.5+.5*cos(v.y*180.-time*2.),14.);
      gl_FragColor=vec4(1.,.125,.36,(.38+.14*bands)*(1.-smoothstep(.28,.92,v.y)));}`,
    }),
  )
  curtain.position.set(mid, 440, mid)
  scene.add(curtain)
  return {
    map: minimap(),
    update(camera, world, time) {
      sky.position.copy(camera.position)
      clock.value = time
      curtain.visible = world.ring < 1900
      curtain.scale.set(world.ring, 1, world.ring)
    },
  }
}
