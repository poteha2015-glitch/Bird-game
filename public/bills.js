import * as T from 'three'

// Cross sections are measured from the front of the face. The upper and
// lower mandibles share a dark seam, even where the tip curls downwards.
const dark = 0x221b28,
  orange = 0xffae23
const hooked = [
  [7, -2, 4.35, 4, 2],
  [11, -2.1, 3.8, 3.9, 1.9],
  [14, -2.2, 2.95, 3.3, 1.45],
  [16, -2.8, 1.76, 2.5, 0.75],
  [17, -4, 1.05, 1.6, 0.33],
  [17.36, -6, 0.05, 0.1, 0.05],
]
const toucan = [
  [7, -2, 4.2, 6, 3],
  [11, -1, 4.55, 6.6, 4.2],
  [15, 0, 4.7, 6.6, 4],
  [21, 0.8, 4, 5.75, 3.4],
  [25, 1.2, 3.32, 4, 2.68],
  [28, 1.35, 2.85, 3.2, 1.86],
  [31, 0.65, 1.77, 2.34, 0.9],
  [33, -0.74, 0.07, 0.07, 0.07],
]
const ibis = [
  [7, -1, 2.2, 3, 1.6],
  [13, -1, 2, 2, 1.3],
  [19, -2, 1.6, 1.5, 1.2],
  [25, -4, 1.2, 1, 0.9],
  [30, -7.2, 0.9, 0.8, 0.6],
  [34, -11, 0.1, 0.1, 0.1],
]
const pointed = [
  [8, -2, 3.4, 3.7, 2.2],
  [11, -2, 3, 2.55, 1.6],
  [15, -2.3, 1.4, 1.4, 0.74],
  [19, -2.85, 0.02, 0.1, 0.1],
]

export function bill(b, id, raptor) {
  if (id === 16) {
    b.smooth(0xeb9623, 0, -3, -15, 6.6, 2.1, 10)
    b.ball(dark, 0, -2.2, -24, 1.9, 0.7, 1.2)
    return
  }
  const broad = id === 13 || id === 23
  const bent = raptor || [6, 8, 10, 14].includes(id)
  const needle = [9, 11, 18, 22].includes(id)
  const profile = broad ? toucan : id === 28 ? ibis : bent ? hooked : pointed
  const length =
    id === 23 ? 0.44 : needle ? 2.36 : id === 6 ? 1.38 : id === 1 || bent || broad || id === 28 ? 1 : 0.78
  const width = needle ? 0.55 : id === 1 ? 0.83 : 1
  const base = [5, 11, 18, 27, 28, 29].includes(id)
    ? dark
    : id === 9
      ? 0xdc956e
      : id === 6 || id === 10
        ? 0xffd5aa
        : orange
  const steps = 10
  for (const sign of [-1, 1]) {
    const point = ([z, y, w, top, bottom], j) => {
      const a = (j * Math.PI) / steps
      return [
        width * w * Math.cos(a),
        y + sign * width * (0.12 + Math.sin(a) * (sign === 1 ? top : bottom)),
        -8 - (z - 8) * length,
      ]
    }
    for (let i = 1; i < profile.length; i++) {
      const end = i === profile.length - 1
      let tint = base
      if (broad) tint = [dark, orange, 0xffa912, 0xff6d02, 0xf0450d, 0xff4816, dark, dark][i]
      else if (bent && i >= (id === 6 ? 3 : 4)) tint = [6, 10, 14].includes(id) ? dark : 0x9f5720
      else if (id === 22 && sign < 0) tint = 0xf95519
      const shade = new T.Color(tint).multiplyScalar(sign > 0 ? 1 : 0.53)
      for (let j = 0; j < steps; j++) {
        const a = point(profile[i - 1], j),
          c = point(profile[i], j + 1)
        b.tri(a, point(profile[i], j), c, shade)
        b.tri(a, c, point(profile[i - 1], j + 1), shade)
      }
      if (sign === 1)
        for (const j of [0, steps]) {
          const a = point(profile[i - 1], j),
            c = point(profile[i], j)
          b.tube(dark, a, c, 0.122, end ? 0.05 : 0.122, 5)
        }
    }
  }
}
