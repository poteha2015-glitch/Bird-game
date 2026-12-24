// Hand-drawn mode illustrations. Keep the focal silhouettes within the middle
// 204 units so the same composition works in square and landscape cards.
type Point = [number, number, number]
const path = (d: string, fill: string, stroke = 'none', width = 0) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const line = (d: string, c: string, w: number) => path(d, 'none', c, w)
const oval = (x: number, y: number, a: number, b: number, c: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}"/>`
const turn = (x: number, y: number, r: number, draw: string, k = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${draw}</g>`
const repeat = (n: number, fn: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('')
const stars = (points: Point[], tint = '#fffde4') =>
  points
    .map(([x, y, r]) =>
      turn(x, y, 0, path('M0-12 Q1-1 9 0 Q1 1 0 12 Q-1 1-9 0 Q-1-1 0-12', tint), r / 12),
    )
    .join('')
const cloud = (x: number, y: number, k: number, c: string) =>
  turn(
    x,
    y,
    0,
    path('M0 0 Q8-7 19-6 C21-18 33-21 42-16 C56-46 93-38 94-16 Q118-21 125-6 Q138-6 153 0 Q83 6 0 0', c),
    k,
  )
function leaves(positions: Point[], a: string, b: string, c: string, size = 1) {
  return positions
    .map(([x, y, r], j) =>
      turn(
        x,
        y,
        r,
        path('M0 0Q-7-31 45-36Q46 1 0 0', j % 3 === 0 ? b : a) +
          path('M0 0 Q23-8 45-36Q46 1 0 0', j % 3 === 0 ? a : c) +
          line('M-3 3 Q19-9 34-24', b, 1.4),
        size * (1 - (j % 3) * 0.14),
      ),
    )
    .join('')
}

let illustrationId = 0
export function banner(index: number): string {
  const prefix = 'bg-mode-' + index + '-' + ++illustrationId + '-'
  let defs = ''
  function paint(name: string, colors: string[], radial?: string) {
    const tag = radial ? 'radialGradient' : 'linearGradient'
    const position = radial || 'x1="0%" y1="0%" x2="0%" y2="100%"'
    defs +=
      `<${tag} id="${prefix + name}" ${position}>` +
      colors
        .map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`)
        .join('') +
      `</${tag}>`
    return `url(#${prefix + name})`
  }
  const sky = paint(
    'sky',
    [
      ['#169eca', '#87deec', '#fff1ac', '#ffb04a'],
      ['#046c9e', '#13b5cf', '#96f8ee', '#fff5b4'],
      ['#212263', '#534698', '#c17bc8', '#ffb3af'],
    ][index],
  )
  const glow = paint(
    'glow',
    index === 0
      ? ['#fffbd9', '#fff67899', '#ffe86700']
      : index === 1
        ? ['#e3ffff', '#5cfeff99', '#4decff00']
        : ['#fff6b8', '#fedca872', '#ffec9700'],
    'cx=".5" cy=".5" r=".5"',
  )
  let art = path('M0 0H360V204H0Z', sky)
  if (index === 0) {
    const gold = paint(
      'egg',
      ['#ffffed', '#fff297', '#ffcc35', '#ff9016', '#bb4b11'],
      'cx=".32" cy=".18" r=".85"',
    )
    const bark = paint('bark', ['#ffbd5b', '#b45724', '#682635'])
    const down = paint('leaf', ['#c7e652', '#3aab51', '#1e6456'])
    art +=
      cloud(-28, 80, 1.2, '#fffae4') +
      cloud(258, 61, 0.96, '#fffada') +
      path('M0 81L37 70 68 96 87 85 122 107 190 93 237 102 303 61 360 95V204H0', '#59bba8') +
      path(
        'M0 81Q26 57 43 90Q62 71 80 106Q119 105 136 135L217 147Q239 93 273 102Q285 68 313 88Q329 50 360 72V204H0',
        down,
      ) +
      oval(169, 79, 130, 130, glow)
    art += repeat(13, (i) => turn(172, 92, i * 28, path('M0 0L-8-136 12-136Z', '#fffbd842')))
    for (const dir of [1, -1]) {
      art +=
        `<g transform="translate(${dir === 1 ? 0 : 360} 0) scale(${dir} 1)">` +
        path('M0 114Q16 72 43 109Q76 101 78 145Q100 135 128 204H0', '#247e58') +
        path('M0 204V94 Q68 165 179 161 L191 219Z', '#673337') +
        path('M0 119Q69 162 150 159L159 179Q47 152 0 143', '#b66332') +
        leaves(
          [
            [20, 204, -36],
            [31, 188, -17],
            [48, 187, 27],
            [63, 193, 51],
            [10, 181, -73],
            [18, 148, 19],
            [38, 161, 10],
            [51, 171, -36],
          ],
          '#1c7455',
          '#49ab59',
          '#154852',
          1.45,
        ) +
        leaves(
          [
            [-6, 28, 69],
            [17, 0, 66],
            [39, 0, 48],
            [18, -16, 116],
            [69, -3, 99],
            [-28, 47, 105],
          ],
          '#5ba931',
          '#afd443',
          '#20815a',
          1.12,
        ) +
        '</g>'
    }
    art +=
      path('M85 120Q84 98 151 92Q225 83 277 117L254 165Q189 201 109 166Z', bark, '#692d26', 4) +
      oval(180, 120, 88, 23, '#783523') +
      oval(180, 122, 80, 17, '#4c2031') +
      line('M90 119Q141 68 267 115M99 117Q158 83 250 104', '#ffc555', 4) +
      leaves(
        [
          [113, 130, -30],
          [138, 127, -76],
          [226, 126, 6],
          [233, 120, 38],
          [119, 128, -114],
          [222, 120, -20],
        ],
        '#8fbb2e',
        '#d1e54e',
        '#408443',
        0.95,
      )
    const shape = 'M180 31 C159 31 137 75 137 102 C137 158 223 158 223 102 C223 75 201 31 180 31Z'
    art +=
      path(shape, gold, '#a04d19', 5) +
      path(shape, gold, '#fff3a7', 2.4) +
      path('M148 88 Q153 54 175 43 Q159 61 148 88', '#fffef7') +
      turn(161, 60, 31, oval(0, 0, 4, 10, '#fff')) +
      turn(152, 81, 18, oval(0, 0, 2.4, 4, '#fff')) +
      line('M218 97Q217 70 196 45', '#ffdf61', 3)
    const dots: Point[] = [
      [187, 49, 2],
      [169, 86, 3],
      [179, 80, 1.6],
      [179, 92, 1.8],
      [205, 78, 3],
      [210, 88, 1.6],
      [205, 105, 4.7],
      [210, 115, 2.2],
      [197, 112, 2],
      [157, 108, 5],
      [148, 101, 2],
      [168, 114, 2.8],
      [181, 117, 1.7],
      [195, 62, 1.4],
    ]
    art +=
      dots.map(([x, y, r]) => turn(x, y, x, oval(0, 0, r, r * 0.79, '#cb631680'))).join('') +
      path(
        'M80 119Q132 141 168 126L188 130Q238 135 279 119L251 163Q198 203 107 166Z',
        bark,
        '#68262a',
        3,
      )
    const weave = [
      'M73 109 Q132 148 225 139 T283 115',
      'M89 127Q146 176 266 125L291 104',
      'M84 135 Q144 184 257 145L279 131',
      'M114 166Q199 195 261 153',
      'M76 146Q119 151 171 129',
      'M185 153Q255 149 274 113',
      'M101 117Q119 143 163 161L210 179',
      'M127 174Q204 154 243 121',
      'M172 130Q201 145 260 155L279 149',
      'M90 119L126 132Q171 143 193 142',
    ]
    art +=
      weave
        .map(
          (d, i) =>
            line(d, '#723026', 9) +
            line(d, i % 2 ? '#e78727' : '#c96328', 5.7) +
            line(d, '#ffcb71', 1.6),
        )
        .join('') +
      leaves(
        [
          [102, 162, 165],
          [225, 169, 66],
          [125, 173, 199],
        ],
        '#63a72e',
        '#b5dd30',
        '#358054',
        0.65,
      ) +
      stars([
        [124, 67, 13],
        [230, 51, 17],
        [244, 74, 6],
        [132, 48, 5],
        [218, 117, 7],
        [291, 96, 7],
        [71, 82, 6],
        [150, 142, 8],
      ]) +
      stars(
        [
          [214, 31, 6],
          [95, 93, 9],
          [265, 84, 5],
          [193, 154, 6],
        ],
        '#ffef64',
      )
  } else if (index === 1) {
    const peaks = paint('peaks', ['#2fc5be', '#216693'])
    const bolt = paint('bolt', ['#ffffed', '#fff781', '#ffbf1a', '#ff7b13'])
    const wind = paint('wind', ['#fcfcff', '#5df4ff', '#07d7ee'])
    art +=
      cloud(-6, 86, 1.1, '#e5ffff') +
      cloud(211, 57, 1.2, '#acffff') +
      cloud(289, 41, 0.63, '#e7fffa') +
      path('M0 148L76 81L123 123L172 83L212 117L294 71L360 126V204H0', '#6dd9ce') +
      path('M0 129L59 73L114 136L183 79L212 121L280 84L360 131V204H0', peaks) +
      path(
        'M29 101L59 73L78 95L53 88L48 94L45 91ZM242 105L280 84L311 102L283 96L280 101L265 97Z',
        '#befff9',
      ) +
      path('M0 81L43 123L65 115L138 178L210 121L240 153L314 100L360 136V204H0', '#16838b') +
      path('M0 123L71 157L133 204H0ZM190 204L264 161L302 128L329 131L360 95V204Z', '#0c526f') +
      path('M0 157L103 204H0ZM221 204L360 142V204Z', '#133967') +
      oval(184, 95, 122, 122, glow)
    // The ribbons pass behind the bolt and reappear in front of the peaks.
    art +=
      path('M-8 128Q198 111 363 22 Q218 124-8 155Z', wind) +
      path('M-8 139Q209 109 363 22Q208 121-8 145Z', '#fafdfa') +
      path('M-8 174Q165 142 362 70Q204 150-8 183Z', '#54ffd8') +
      path('M-8 181Q188 136 302 92Q178 145-8 187Z', '#fff7a4') +
      path('M-5 110L103 106L124 87L130 97L190 73L124 106L122 99L105 112Z', '#fff') +
      path('M201 132L259 105L253 120L332 91L241 132L247 118Z', '#baffff') +
      path('M-7 54L129 73L-7 44ZM4 192L134 160L17 196ZM360 157L275 171L360 164Z', '#81ffffa1')
    const spark = 'M185 29L238 22L200 82L242 76L132 183L162 116L121 124Z'
    art +=
      path(spark, '#07abc0', '#37fcff77', 24) +
      turn(0, 5, 0, path(spark, '#de6413', '#08456b', 8)) +
      path(spark, bolt, '#fffde0', 5) +
      path('M185 29L238 22L218 34L191 38L121 124Z', '#ffffea') +
      path('M238 22L200 82L184 92L219 36Z', '#f8a218') +
      path('M121 124L140 111L177 104L162 116Z', '#ec8c14') +
      path('M242 76L132 183L174 129L218 88Z', '#ff9318') +
      path('M184 92L200 82L242 76L218 88Z', '#fffdd1') +
      path('M132 183L162 116L177 104Z', '#fffde3') +
      path('M149 99L193 40L204 38Z', '#fffdf0') +
      path('M39 161L111 132L94 144ZM226 153L299 125L268 142ZM87 75L150 63L108 65Z', '#00f6ff') +
      stars([
        [107, 71, 13],
        [232, 53, 8],
        [255, 72, 16],
        [121, 149, 7],
        [221, 136, 9],
        [300, 73, 6],
        [66, 133, 6],
        [89, 60, 5],
        [175, 172, 7],
      ])
  } else {
    const lens = paint('lens', ['#e8ffff', '#99edff', '#419ce9', '#5642b9'], 'cx=".32" cy=".2" r=".75"')
    const rim = paint('rim', ['#fffdc9', '#ffdc6b', '#ff952b', '#bf5221'])
    const handle = paint('handle', ['#ffc167', '#e15a44', '#811f57'])
    art +=
      oval(236, 44, 77, 77, glow) +
      path('M245 11A29 29 0 1 0 267 59A27 27 0 0 1 245 11', '#fff5b5') +
      oval(230, 52, 2.4, 2.4, '#ffde82') +
      oval(223, 45, 4, 4, '#ffde82') +
      cloud(-17, 58, 0.97, '#c7abff39') +
      cloud(234, 84, 0.72, '#e8b3fa60') +
      repeat(45, (i) =>
        oval((i * 97) % 358, (i * i * 19) % 89, 1 + (i % 3) * 0.15, 1 + (i % 3) * 0.15, '#fffac883'),
      ) +
      stars([
        [297, 31, 9],
        [274, 18, 4],
        [119, 25, 7],
        [48, 40, 9],
        [103, 59, 5],
        [196, 12, 4],
        [80, 21, 5],
        [319, 70, 6],
      ])
    function tower(x: number, y: number, k: number, c: string, eave: string) {
      return turn(
        x,
        y,
        0,
        path('M-22 0H22V135H-22Z', c) +
          path('M-18 0H1V135H-18Z', '#5948ac55') +
          path('M-30 4Q-9-15 0-44Q10-13 30 4L17 1L0 6L-19 1Z', eave) +
          path('M0-44Q-5-17-12-5L-30 4Q-9-15 0-44', '#d385e4') +
          line('M0-42V-50', eave, 2) +
          oval(0, -50, 3, 3, '#ecacec') +
          path('M-13 27V18A4 4 0 0 1-5 18V27Z M7 39V30A4 4 0 0 1 15 30V39Z', '#ffcf80') +
          line('M-15 22H-1M4 35H16', c, 1.5),
        k,
      )
    }
    art +=
      tower(66, 104, 1.13, '#523d9d', '#433583') +
      tower(269, 126, 0.86, '#6346a2', '#584099') +
      tower(316, 104, 1.22, '#363179', '#342662') +
      path('M0 123L64 105V132L118 102L176 166L267 127L360 120V204H0Z', '#352963') +
      tower(103, 149, 1.18, '#372061', '#261d54') +
      path('M0 111L38 85L97 149L173 114L232 151L277 119L365 134V204H0', '#221a4a') +
      line('M-5 118L38 85L97 149L173 114L232 151L277 119L365 134', '#8040a2', 5) +
      path('M84 163H90V177H84ZM94 163H101V177H94ZM278 140H287V157H278Z', '#ffbd65')
    for (const dir of [1, -1]) {
      art +=
        `<g transform="translate(${dir === 1 ? 0 : 360} 0) scale(${dir} 1)">` +
        leaves(
          [
            [9, 184, -47],
            [21, 169, -4],
            [29, 193, 25],
            [57, 211, 37],
            [16, 121, -49],
            [-12, 143, -8],
          ],
          '#362266',
          '#7946ac',
          '#271a4d',
          1.45,
        ) +
        leaves(
          [
            [-12, 200, -50],
            [9, 193, 6],
            [38, 219, 3],
            [87, 220, 4],
            [128, 217, 14],
            [7, 83, -67],
            [-23, 102, -11],
          ],
          '#15173f',
          '#45367a',
          '#131332',
          1.25,
        ) +
        '</g>'
    }
    art +=
      turn(
        168,
        88,
        41,
        path('M-10 38L-14 102Q0 116 14 102L10 38Z', handle, '#27174b', 6) +
          line('M-6 69V99', '#ff9860', 4) +
          path('M-14 51H14V66H-14ZM-14 96H14V103Q0 115-14 103Z', rim, '#773151', 2),
      ) +
      oval(168, 92, 60, 60, '#2c174b') +
      oval(168, 88, 56.5, 56.5, rim) +
      oval(168, 88, 47, 47, '#923c39') +
      oval(168, 90, 45, 45, '#ffcf68') +
      oval(168, 88, 43, 43, '#28205b') +
      oval(168, 88, 40, 40, lens) +
      path('M132 102Q140 67 178 59L139 114Z M145 119L188 58L194 64L152 123Z', '#effffb6b') +
      line('M118 73Q129 40 165 36', '#fffff0', 5) +
      line('M197 128Q215 115 218 96', '#ffdd50', 4) +
      line('M140 77Q147 60 162 58', '#fff', 6) +
      oval(137, 88, 3.8, 3.8, '#fafaff') +
      stars([
        [178, 94, 15],
        [188, 78, 6],
        [116, 64, 13],
        [221, 103, 10],
        [110, 147, 8],
        [254, 108, 5],
        [202, 160, 6],
      ])
  }
  return `<svg class="modeArt" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 360 204" preserveAspectRatio="xMidYMid slice" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs><g fill-opacity="1">${art}</g></svg>`
}
