import revealUrl from './sounds/reveal.mp3'
import tickUrl from './sounds/tick.wav'

// Sound for the dish roll. Both samples come from the team's reference recording:
// sounds/tick.wav is one item's four-tick flutter (the reel plays it per tile) and
// sounds/reveal.mp3 is the item-revealed chime. If a sample cannot be decoded, a small
// Web Audio synthesiser with the same rhythm takes over instead.
export interface RollVoice {
  tick(): void
  reveal(): void
  setEnabled(enabled: boolean): void
  close(): void
}

type AudioContextClass = typeof AudioContext

interface Shared {
  ctx: AudioContext
  buffers: { tick?: AudioBuffer; reveal?: AudioBuffer }
}

let shared: Shared | null = null
let openVoices = 0

// Fetch both samples once so the first roll can decode them without waiting on the network.
const sampleBytes = {
  tick: fetch(tickUrl)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null),
  reveal: fetch(revealUrl)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null),
}

function createContext(): AudioContext | null {
  const scope = window as typeof window & { webkitAudioContext?: AudioContextClass }
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}

/** Call inside the click handler so browsers treat the sound as a user gesture. */
function shareContext(): Shared | null {
  if (shared) {
    if (shared.ctx.state === 'suspended') void shared.ctx.resume().catch(() => {})
    return shared
  }
  const ctx = createContext()
  if (!ctx) return null
  void ctx.resume().catch(() => {})
  const owner: Shared = { ctx, buffers: {} }
  shared = owner
  void Promise.all([sampleBytes.tick, sampleBytes.reveal]).then(async ([tick, reveal]) => {
    if (tick) owner.buffers.tick = await ctx.decodeAudioData(tick).catch(() => undefined)
    if (reveal) owner.buffers.reveal = await ctx.decodeAudioData(reveal).catch(() => undefined)
  })
  return owner
}

function synthTick(ctx: AudioContext, master: AudioNode, noise: AudioBuffer) {
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1700 + Math.random() * 900
  filter.Q.value = 1.1
  const click = ctx.createGain()
  click.gain.setValueAtTime(0.0001, now)
  click.gain.exponentialRampToValueAtTime(0.2 + Math.random() * 0.08, now + 0.004)
  click.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
  source.connect(filter)
  filter.connect(click)
  click.connect(master)
  source.start(now)
  source.stop(now + 0.06)
}

function synthReveal(ctx: AudioContext, master: AudioNode) {
  const start = ctx.currentTime + 0.02
  for (const [index, frequency] of [783.99, 987.77, 1174.66].entries()) {
    const at = start + index * 0.075
    const tone = ctx.createOscillator()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    const envelope = ctx.createGain()
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.exponentialRampToValueAtTime(0.18, at + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.55)
    tone.connect(envelope)
    envelope.connect(master)
    tone.start(at)
    tone.stop(at + 0.58)
  }
}

export function openRollVoice(enabled: boolean): RollVoice | null {
  const owner = shareContext()
  if (!owner) return null
  const { ctx } = owner
  openVoices += 1
  const master = ctx.createGain()
  master.gain.value = enabled ? 1 : 0
  master.connect(ctx.destination)
  const active = new Set<AudioScheduledSourceNode>()
  let closed = false

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function play(buffer: AudioBuffer, gainValue: number, rate: number) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    if (rate !== 1) source.playbackRate.value = rate
    const gain = ctx.createGain()
    gain.gain.value = gainValue
    source.connect(gain)
    gain.connect(master)
    active.add(source)
    source.addEventListener('ended', () => active.delete(source))
    source.start(ctx.currentTime)
  }

  return {
    tick() {
      if (closed) return
      const buffer = owner.buffers.tick
      // 0.33–0.38 keeps the tick at the recording's own level relative to the reveal chime,
      // and the tiny playback-rate spread avoids an identical, machine-gun repeat without
      // shifting the pitch away from the source.
      if (buffer) play(buffer, 0.33 + Math.random() * 0.05, 0.99 + Math.random() * 0.02)
      else synthTick(ctx, master, noise)
    },
    reveal() {
      if (closed) return
      const buffer = owner.buffers.reveal
      if (buffer) play(buffer, 0.9, 1)
      else synthReveal(ctx, master)
    },
    setEnabled(on) {
      if (closed) return
      master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.02)
    },
    close() {
      if (closed) return
      closed = true
      for (const node of active) {
        try {
          node.stop()
        } catch {
          // The node may already have finished.
        }
      }
      active.clear()
      master.gain.value = 0
      window.setTimeout(() => {
        try {
          master.disconnect()
        } catch {
          // Already disconnected.
        }
      }, 60)
      openVoices -= 1
      if (openVoices === 0 && ctx.state === 'running') void ctx.suspend().catch(() => {})
    },
  }
}
