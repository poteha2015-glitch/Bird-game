// The menu uses the same enamel, ribbon and brass palette as the lanterns.
export function insignia(kind: 'cup' | 'parcel' | 'quill' | 'medal' | 'coin' | 'pilot') {
  const id = 'art-' + kind + '-'
  function grad(name: string, colors: string[]) {
    return (
      '<linearGradient id="' +
      id +
      name +
      '" x2="0" y2="100%">' +
      colors
        .map((c, i) => '<stop offset="' + i / (colors.length - 1) + '" stop-color="#' + c + '"/>')
        .join('') +
      '</linearGradient>'
    )
  }
  const fill = (c: string) => (c.startsWith('#') || c === 'none' ? c : 'url(#' + id + c + ')')
  const path = (d: string, c: string, s = '#301c32', w = 3) =>
    '<path d="' + d + '" fill="' + fill(c) + '" stroke="' + s + '" stroke-width="' + w + '"/>'
  const star = (x: number, y: number, r: number, c: string, s = '#ffedab') =>
    '<path transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    r / 10 +
    ')" d="M0 -10 L3 -3.4 10 -2 5 3 6 9 -0 6 -6 9 -5 3 -10 -2 -3 -3.4Z" fill="' +
    fill(c) +
    '" stroke="' +
    s +
    '" stroke-width="1.25"/>'
  const both = (el: string) => el + '<g transform="translate(96) scale(-1 1)">' + el + '</g>'
  const circle = (r: number, c: string, s: string, w = 3) =>
    '<circle cx="48" cy="48" r="' +
    r +
    '" fill="' +
    fill(c) +
    '" stroke="' +
    s +
    '" stroke-width="' +
    w +
    '"/>'
  const wing = both(
    path('M39 42Q22 33 4 31Q4 42 13 47L9 47Q11 56 21 59L16 60Q21 69 36 67Z', 'gold') +
      path('M26 44L9 35Q13 42 26 44M27 53L16 49Q18 53 27 53', '#fff8cd', 'none'),
  )
  const feather =
    path('M24 64C21 40 30 20 57 11Q70 6 85 8L78 25 64 34 77 31Q74 47 53 55L63 55Q50 68 29 68Z', 'aqua') +
    path('M27 66Q49 36 81 12L74 26 58 35 71 33Q66 46 45 55L56 56Q48 62 27 66', '#168ba5', 'none') +
    path('M16 82Q37 42 74 19Q35 53 22 86Z', 'gold', '#523048', 2) +
    path('M30 50Q31 25 58 15Q36 28 30 50', '#fffde3', 'none')
  let art = ''
  switch (kind) {
    case 'cup':
      art =
        both(path('M32 23H9Q7 48 32 54L34 45Q20 42 18 31L33 32Z', 'gold')) +
        path('M42 49L40 67 26 74H70L56 67 54 49Z', 'gold') +
        path('M22 18Q22 57 48 61Q74 57 74 18Z', 'gold') +
        path('M28 24Q30 46 40 51Q36 41 36 24Z', '#fff7a4', 'none') +
        path('M67 24Q68 46 51 56Q72 50 71 24Z', '#e88916', 'none') +
        path('M20 13H76Q81 13 78 22H18Q15 13 20 13Z', 'gold') +
        star(48, 38, 12, '#dc6618') +
        path('M29 70H67L74 84H22Z', 'violet') +
        path('M34 73H62V80H34Z', '#ffcb5b', 'none')
      break
    case 'parcel':
      art =
        path('M14 39L48 52 82 39V75L48 88 14 75Z', 'red') +
        path('M48 53V85L80 73V43Z', '#ba3657', 'none') +
        path('M9 29L48 16 87 29V44L48 59 9 44Z', 'red') +
        path('M12 30L48 19 84 30 48 44Z', '#ffab73', 'none') +
        path('M22 35L33 31 69 45V78L59 82V50Z', 'gold', '#873445', 2) +
        path('M74 35L64 31 27 45V78L37 82V50Z', 'gold', '#873445', 2) +
        both(
          path('M49 32Q28 -5 18 15Q9 31 49 32Z', 'gold') +
            path('M42 29Q23 11 22 20Q21 26 42 29Z', '#d15b24', 'none'),
        ) +
        path('M39 21Q48 16 57 21L56 33H40Z', 'gold', '#973828', 2) +
        star(48, 63, 8, 'gold', '#ffe69c')
      break
    case 'quill':
      art =
        path('M13 57Q31 52 47 64L45 85 9 79Z', 'violet') +
        path('M47 64Q66 55 83 58L87 79 45 85Z', 'violet') +
        path('M16 48Q36 46 47 58Q67 44 80 50V72Q62 71 46 80Q28 69 16 73Z', 'paper', '#68394b') +
        feather
      break
    case 'medal':
      art =
        wing +
        path('M36 58L23 87 46 80 48 69 57 81 74 87 61 54Z', 'red') +
        path('M48 5L78 19 75 55 48 76 21 55 18 19Z', 'gold') +
        path('M48 15L70 24 68 51 48 66 28 51 26 24Z', 'violet', '#97512d', 2) +
        path('M31 27L48 19 65 27 32 47Z', '#d4b8ff', 'none') +
        star(48, 39, 15, 'gold')
      break
    case 'pilot':
      art =
        path('M48 4L88 22 83 65 48 91 13 65 8 22Z', 'gold') +
        path('M48 14L79 28 75 60 48 80 21 60 17 28Z', '#106575', '#77413a', 2) +
        '<g transform="translate(12 13) scale(.74)">' +
        feather +
        '</g>'
      break
    case 'coin':
      art =
        circle(40, 'gold', '#69333b', 5) +
        circle(29, '#e78a17', '#fff58a', 4) +
        star(48, 47, 22, 'gold', '#b65421') +
        path('M18 27Q27 11 48 13L46 16Q30 16 18 27', '#fffce5', 'none')
  }
  return (
    '<svg class="enamel" viewBox="0 0 96 96" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><defs>' +
    grad('gold', ['fff8ae', 'ffd942', 'ffa922', 'd6691b']) +
    grad('red', ['ffbd82', 'ff6958', 'd33560']) +
    grad('aqua', ['d0ffdf', '4cedc0', '21adb2']) +
    grad('violet', ['edbeff', 'ab76f5', '6036a6']) +
    grad('paper', ['fff7d1', 'f9c177']) +
    '</defs>' +
    art +
    '</svg>'
  )
}

export function plumeTrim() {
  const wing =
    '<svg viewBox="0 0 100 74" class="trim" aria-hidden="true"><path d="M98 22Q43 24 4 5Q6 23 23 33L14 33Q22 48 40 51L34 54Q46 69 95 64Z" fill="#eb8828" stroke="#743229" stroke-width="5"/><path d="M98 23Q44 24 6 6Q10 22 27 29Q49 36 96 35M96 40Q48 41 18 32Q26 47 52 49L97 50M96 54L39 53Q53 64 96 62" fill="#ffe080" stroke="#fff4b1" stroke-width="3" stroke-linejoin="round"/></svg>'
  return wing + wing
}
