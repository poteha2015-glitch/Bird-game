import * as T from 'three'

// A small seamless density field for the moving cumulus layer. Generate it
// once, then use two filtered samples instead of a ray march on mobile.
let density: Uint8Array<ArrayBuffer> | undefined
function cloudField() {
  const n = 256
  if (!density) {
    let seed = 4317
    const values = new Float32Array(n * n)
    for (let scale = 8; scale <= 128; scale *= 2) {
      const layer = Float32Array.from({ length: scale * scale }, () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0
        return (seed >>> 0) / 4294967296 - 0.5
      })
      const weight = 0.69 * Math.pow(8 / scale, 0.91)
      const fade = (u: number) => u * u * (3 - 2 * u)
      const mix = T.MathUtils.lerp
      for (let row = 0; row < n; row++) {
        const v = (row / n) * scale
        const a = Math.floor(v) * scale,
          b = (a + scale) % layer.length
        const y = fade(v % 1)
        for (let col = 0; col < n; col++) {
          const u = (col / n) * scale,
            x = fade(u % 1)
          const l = Math.floor(u),
            r = (l + 1) % scale
          values[row * n + col] +=
            weight * mix(mix(layer[a + l], layer[a + r], x), mix(layer[b + l], layer[b + r], x), y)
        }
      }
    }
    density = Uint8Array.from(values, (v) => T.MathUtils.clamp((v + 0.5) * 255, 0, 255))
  }
  const texture = new T.DataTexture(density, n, n, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// A tea-coloured horizon in the valley, deep blues above the cloud islands.
// The sky follows camera translations exactly, including in the three vote views.
export function atmosphere(scene: T.Scene, lobby: boolean, map: number, lite: boolean) {
  const islands = map === 2,
    city = map === 1
  const valley = !lobby && map === 0
  const clouds = valley ? cloudField() : null
  const haze = lobby ? 0xffb498 : islands ? 0xb6baf7 : city ? 0xffb89b : 0xffd5b3
  scene.fog = new T.FogExp2(haze, lobby ? 0.0195 : islands ? 0.0098 : valley ? 0.00825 : 0.009)
  const time = { value: 0 }
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      defines: valley ? { VALLEY: 1 } : {},
      depthWrite: false,
      uniforms: {
        field: { value: clouds },
        clock: time,
        top: { value: new T.Color(lobby ? 0x586cc6 : islands ? 0x382a98 : city ? 0x6751ac : 0x5788c5) },
        middle: {
          value: new T.Color(lobby ? 0xff9078 : islands ? 0x698cee : city ? 0xffa889 : 0xe0b9ab),
        },
        bottom: {
          value: new T.Color(lobby ? 0xffd793 : islands ? 0xffdfd9 : city ? 0xffdaac : 0xffdbb1),
        },
        sun: {
          value: new T.Vector3(
            lobby ? 0.237 : valley ? 0.51 : 0.4,
            lobby ? 0.047 : city ? 0.15 : valley ? 0.295 : 0.37,
            -1,
          ).normalize(),
        },
        compressed: { value: lobby ? 4.1 : 1 },
      },
      vertexShader: `varying vec3 dir; void main(){dir=position;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=clip.xyww;}`,
      fragmentShader: `varying vec3 dir;
    uniform vec3 top,middle,bottom,sun;
    uniform float compressed,clock;
    #ifdef VALLEY
      uniform sampler2D field;
    #endif
    void main(){
      vec3 d=normalize(dir);
      float y=d.y*compressed;
      vec3 col=mix(bottom,middle,smoothstep(-.03,.31,y));
      col=mix(col,top,smoothstep(.22,.91,y));
      float dist=length(d-sun);
      vec2 uv=vec2(d.x-sun.x,d.y-sun.y);
      float beam=sin(atan(uv.y,uv.x)*16.+clock*.073);
      float wide=sin(atan(uv.y,uv.x)*7.-clock*.063);
      float shaft=pow(max(0.,beam*.32+wide*.27+.42),2.);
      col+=vec3(1.,.51,.115)*(exp(-dist*5.)*(.46+.33*shaft)+1.2*exp(-dist*17.));
      col+=vec3(1.,.34,.08)*.14*(1.-smoothstep(.067,.068,dist));
      col=mix(col,vec3(1.,1.,.82),1.-smoothstep(.041,.042,dist));
      #ifdef VALLEY
        vec2 uvCloud = d.xz*vec2(.085,.108)/max(.08,d.y+.085)+vec2(.313+clock*.0037,.035);
        float mass = texture2D(field,uvCloud).r;
        float towardLight=texture2D(field,uvCloud+vec2(.006,-.013)).r;
        float cloud = smoothstep(.54,.65,mass)*smoothstep(.055,.185,d.y);
        float shine = smoothstep(-.07,.145,mass-towardLight);
        vec3 vapor=mix(vec3(.33,.31,.405),vec3(.98,.802,.63),shine);
        vapor+=vec3(.91,.52,.225)*exp(-dist*4.6)*(1.+shine);
        col=mix(col,vapor,cloud*.86);
      #endif
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  if (clouds) sky.material.addEventListener('dispose', () => clouds.dispose())
  // The fragment shader normalizes the interpolated ray. A box is enough.
  // Draw at far depth after the terrain to skip hidden cloud samples.
  sky.renderOrder = 8
  sky.frustumCulled = false
  scene.add(sky)
  const key = new T.DirectionalLight(
    lobby ? 0xffdab0 : city ? 0xffd09a : islands ? 0xfff0cc : 0xffe6be,
    lobby ? 1.95 : 2.08,
  )
  key.position.set(lobby ? -22 : 31, 48, lobby ? 42 : -17)
  if (valley) {
    key.position.set(33, 34, -56)
    key.color.setHex(0xffdaae)
    key.intensity = 2.38
  }
  key.castShadow = !lite
  if (!lite) {
    const side = lobby ? 5 : 60,
      size = lobby ? 1024 : 2048
    key.shadow.mapSize.set(size, size)
    Object.assign(key.shadow.camera, {
      left: -side,
      right: side,
      top: side,
      bottom: -side,
      near: 0.1,
      far: 158,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias = -0.00015
    key.shadow.normalBias = lobby ? 0.009 : 0.054
    key.shadow.radius = 3
  }
  const rim = new T.DirectionalLight(
    lobby ? 0xffba66 : city ? 0xffb582 : 0xfff2d5,
    lobby ? 2.95 : valley ? 0.8 : 1.04,
  )
  rim.position.set(lobby ? 6 : -9, 5, lobby ? -10 : 11)
  const fill = new T.HemisphereLight(
    lobby ? 0xffe7cf : valley ? 0xd4e1fc : 0xc2eaff,
    lobby ? 0xdd94aa : islands ? 0x9477f2 : valley ? 0xd79673 : 0xe0a9ad,
    lobby ? 1.94 : 1.83,
  )
  scene.add(key, rim, fill)
  return (t: number) => {
    time.value = t
  }
}
