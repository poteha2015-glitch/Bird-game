import { birds, type Player } from './game'
let ctx: AudioContext, wind: GainNode, noise: AudioBuffer, master: GainNode
let enabled = localStorage.sound !== 'off',
  nextFlap = 0
export function toggleSound() {
  enabled = !enabled
  localStorage.sound = enabled ? 'on' : 'off'
  if (master) master.gain.value = enabled ? 0.42 : 0
}
export function soundOn() {
  return enabled
}
export function unlock() {
  if (!window.AudioContext) return
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume()
    return
  }
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = enabled ? 0.42 : 0
  master.connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
  wind = ctx.createGain()
  wind.gain.value = 0
  wind.connect(master)
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter()
  src.buffer = noise
  src.loop = true
  filter.frequency.value = 560
  src.connect(filter).connect(wind)
  src.start()
}
function swish(hz: number, duration: number, volume: number) {
  const src = ctx.createBufferSource(),
    gain = ctx.createGain(),
    filter = ctx.createBiquadFilter(),
    t = ctx.currentTime
  src.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(hz, t)
  filter.frequency.exponentialRampToValueAtTime(hz * 0.38, t + duration)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.018)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  src.connect(filter).connect(gain).connect(master)
  src.start(t, Math.random())
  src.stop(t + duration)
}
const tunes: Record<string, number[]> = {
  click: [640],
  steal: [621, 931],
  pickup: [760, 968],
  catch: [659, 988, 1318],
  return: [784, 523],
  gold: [659, 784, 1047, 1318],
  score: [523, 659, 784, 1047],
  minute: [440, 330, 440],
  tag: [492, 831],
  found: [698, 1047],
  kill: [290, 174],
  hit: [164],
  respawn: [391, 523],
}
export function play(type: string) {
  if (!ctx || !enabled) return
  if (type === 'miss' || type === 'dash' || type === 'hit')
    swish(type === 'hit' ? 1560 : 920, type === 'dash' ? 0.4 : 0.18, type === 'miss' ? 0.31 : 0.89)
  tunes[type]?.forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      start = ctx.currentTime + i * 0.088
    osc.type = 'triangle'
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.linearRampToValueAtTime(0.22, start + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.001, start + (type === 'click' ? 0.09 : 0.31))
    osc.connect(gain).connect(master)
    osc.start(start)
    osc.stop(start + 0.34)
  })
}
export function ambient(p?: Player) {
  if (!ctx) return
  const v = p?.vel
  wind.gain.setTargetAtTime(v ? Math.hypot(v.x, v.y, v.z) * 0.011 : 0, ctx.currentTime, 0.12)
  if (p?.flapping && ctx.currentTime >= nextFlap && enabled) {
    const f = birds[p.bird].flap
    nextFlap = ctx.currentTime + 1 / f
    swish(320 + f * 113, 0.8 / f, p.bird === 3 ? 0.048 : 0.145)
  }
}
