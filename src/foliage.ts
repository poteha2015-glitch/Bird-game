import * as T from 'three'

// One cutout of layered leaves, tinted for the height and variety of each tree.
function spray() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 192
  const g = tile.getContext('2d')!
  const leaf = new Path2D('M0 0 Q-16 -21 0 -35 Q17 -20 0 0')
  for (let i = 0; i < 94; i++) {
    const angle = i * 2.399
    const radius = 60 * Math.sqrt(i / 94)
    const x = radius * Math.cos(angle),
      y = radius * Math.sin(angle)
    g.save()
    g.translate(96 + x, 96 + y)
    g.rotate(angle + Math.PI * 0.5 + Math.sin(7 * i) * 0.93)
    const k = 0.62 + 0.29 * Math.cos(i * 8.01)
    g.scale(k, k)
    const l = 77 + Math.sin(i * 2.4) * 12 - y * 0.16
    g.fillStyle = 'hsl(0 0% ' + l + '%)'
    g.fill(leaf)
    g.fillStyle = '#fffae943'
    g.fill(new Path2D('M0 0 Q-16 -21 0 -35 Z'))
    g.restore()
  }
  const map = new T.CanvasTexture(tile)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Distribute leaf clusters across each canopy on a Fibonacci sphere. All
// clusters share one geometry. The hidden inner volume still provides cover.
export class Foliage {
  centers: number[] = []
  sizes: number[] = []
  colors: number[] = []
  angles: number[] = []
  add(x: number, y: number, z: number, r: number, tone: number, flowering: boolean, lite: boolean) {
    const n = lite ? 10 : 21
    const c = new T.Color(tone)
    for (let i = 0; i < n; i++) {
      const angle = i * 2.4 + x + z
      const h = (2 * (i + 0.5)) / n - 1
      const spread = 1.86 * Math.sqrt(1 - h * h) * r
      const dx = Math.cos(angle) * spread,
        dz = Math.sin(angle) * spread
      this.centers.push(x + dx, y + 1.62 * h * r, z + dz)
      this.sizes.push((1.36 + 0.36 * Math.sin(5.2 * angle)) * r)
      this.angles.push(0.42 * Math.cos(i * 1.27))
      const light = (1.03 + 0.49 * h + 0.16 * Math.cos(9 * angle)) * (flowering ? 1 : 1.39)
      this.colors.push((c.r + 0.07) * light, c.g * light, (c.b + 0.013) * light)
    }
  }
  finish(scene: T.Scene) {
    const g = new T.InstancedBufferGeometry()
    const plane = new T.PlaneGeometry()
    g.setIndex(plane.index)
    g.setAttribute('position', plane.attributes.position)
    g.setAttribute('uv', plane.attributes.uv)
    g.setAttribute('centerPoint', new T.InstancedBufferAttribute(new Float32Array(this.centers), 3))
    g.setAttribute('diameter', new T.InstancedBufferAttribute(new Float32Array(this.sizes), 1))
    g.setAttribute('hue', new T.InstancedBufferAttribute(new Float32Array(this.colors), 3))
    g.setAttribute('tilt', new T.InstancedBufferAttribute(new Float32Array(this.angles), 1))
    g.instanceCount = this.sizes.length
    const clock = { value: 0 }
    const mat = new T.MeshBasicMaterial({ map: spray(), alphaTest: 0.47 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = clock
      shader.vertexShader =
        `
        attribute vec3 centerPoint,hue;
        attribute float diameter,tilt;
        uniform float seconds;
        varying vec3 tint;
      ` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 mvPosition=modelViewMatrix*vec4(centerPoint,1.);
        float a=tilt+.14*sin(seconds*1.95+centerPoint.x+centerPoint.z);
        vec2 leaf=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
        mvPosition.xy+=leaf*diameter*smoothstep(3.,4.7,-mvPosition.z);
        tint=hue;
        gl_Position=projectionMatrix*mvPosition;
      `,
        )
      shader.fragmentShader =
        'varying vec3 tint;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        diffuseColor.rgb*=tint;
      `,
        )
    }
    const leaves = new T.Mesh(g, mat)
    leaves.frustumCulled = false
    scene.add(leaves)
    return (t: number) => {
      clock.value = t
    }
  }
}
