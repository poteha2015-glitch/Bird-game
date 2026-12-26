const paths = {
  water: '<path d="M2 9q2 3 5 0t5 0 5 0 5 0M2 14q2 3 5 0t5 0 5 0 5 0M2 19q2 3 5 0t5 0 5 0 5 0"/>',
  coin: '<circle cx="12" cy="12" r="10.5" fill="#ffb512" stroke="#92510e"/><circle cx="12" cy="11" r="9.5" stroke="#ffef80"/><path d="m12 4 2.2 4.3 4.8.6-3.5 3.4.8 4.8-4.3-2.2-4.3 2.2.8-4.8L5 9l4.8-.6Z" fill="#fffa9a" stroke="none"/>',
  power:
    '<path d="m12 1 10 5v12l-10 5L2 18V6Z" stroke="#7b217f" fill="#e839e2"/><path d="M14 2 5 13h6l-1 8 9-12h-6Z" fill="#ffe4fd" stroke="none"/>',
  seed: '<path d="M5 18C1 11 8 5 19 2c1 10-1 18-7 19-3 1-6-1-7-3Z" fill="#e88e14" stroke="#7e4612"/><path d="M5 16C4 10 10 5 19 2 17 10 16 15 11 18c-2 1-5 0-6-2Z" fill="#ffd850" stroke="#fff299" stroke-width="1.5"/><path d="M4 21 15 9" stroke="#b65c15" stroke-width="1.6"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="3" fill="currentColor"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/><path d="M12 15v2" stroke="#173356"/>',
  cup: '<path d="M7 5H2q0 8 7 8M17 5h5q0 8-7 8M12 12v8M6 22h12" stroke="#ffb02c"/><path d="M5 2h14c0 9-2 14-7 14S5 11 5 2" fill="#ffd946" stroke="#fff694" stroke-width="1.5"/><path d="m12 4 1 2.7 3 .3-2.2 2 .7 3-2.5-1.6L9.5 12l.7-3L8 7l3-.3Z" fill="#db7b12" stroke="none"/>',
  cube: '<path d="M12 2 3 7v10l9 5 9-5V7L12 2Zm0 10L3 7m9 5 9-5m-9 5v10" />',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  flame:
    '<path fill="#ff9214" stroke="#ffe382" stroke-width="1.45" d="M5 10q-.4 3 2 3C10 9 5 7 12 1q-1 4 4 7l1-4c12 16-6 22-12 15q-4-4 0-9Z"/><path fill="#fffcb0" stroke="none" d="M12 10q0 3-3 6c-3 7 11 8 6-2l-1 2Z"/>',
  snow: '<path stroke="#bafcff" d="M12 1v22M9 3l3 3 3-3M9 21l3-3 3 3M2.5 6.5l19 11M2.5 17.5l19-11M3 10l4-1-1-4M18 19l-1-4 4-1M6 19l1-4-4-1M21 10l-4-1 1-4"/>',
  moon: '<path stroke="#fff1ce" stroke-width="1.4" fill="#ffcf42" d="M21 15A10 10 0 0 1 9 2a10 10 0 1 0 12 13Z"/><path d="m16 2 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" fill="#fff6ad" stroke="none"/>',
  play: '<path d="M6 4Q6 2 8 3l13 8q2 1 0 2L8 21q-2 1-2-1Z" stroke-width="1.5" fill="currentColor"/>',
  check: '<path stroke-width="4" d="m4 12 5 5L20 6"/>',
  cross: '<path d="m5 5 14 14m0-14L5 19"/>',
  back: '<path d="m11 5-7 7 7 7m-6-7h16"/>',
  leaf: '<path d="M4 20 15 9M6 18C-2 10 9 5 21 3q-1 21-15 15Z"/>',
  bolt: '<path fill="#ffde29" stroke="#fff6a2" d="M13 2 4 14h7l-1 8 10-13h-8Z"/>',
  target:
    '<circle cx="12" cy="12" r="8"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  heart: '<path fill="#ff5667" d="M12 21C-8 9 8-2 12 7c5-9 20 2 0 14Z"/>',
  shield: '<path d="M12 2q2 2 8 3 1 12-8 17Q3 17 4 5q6-1 8-3Z"/>',
  star: '<path fill="#ffca22" d="m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z"/>',
  wind: '<path d="M2 9h10a3 3 0 1 0-3-3M5 13h14a3 3 0 1 0-3-3M2 17h9a3 3 0 1 1-3 3"/>',
  people:
    '<circle cx="9" cy="7" r="4" fill="currentColor"/><path d="M2 20q0-7 7-7t7 7Z" fill="currentColor"/><path d="M16 4q6 3 0 6m2 3q4 1 4 6h-3"/>',
  tiles:
    '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="currentColor" stroke-width="1"/>',
  pause: '<path stroke-width="5" d="M7.5 5v14m9-14v14"/>',
  copy: '<rect x="3" y="7" width="13" height="14" rx="3"/><path d="M9 4V3h9q3 0 3 3v9h-1"/>',
  skull:
    '<path d="M7 18C0 16 1 3 12 3s12 13 5 15v3H7Z" fill="currentColor"/><path stroke="#162855" stroke-width="4" d="M8 12h.2m7.6 0h.2"/>',
}
export const icon = (key) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.45" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths[key]}</svg>`
