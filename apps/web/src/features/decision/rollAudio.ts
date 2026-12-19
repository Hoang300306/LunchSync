// Synthesized sound for the dish roll: a short tick while tiles pass the marker, then a
// rising three-note chime. Built with Web Audio so there are no audio files or third-party assets.
export interface RollVoice {
  tick(): void
  reveal(): void
  setEnabled(enabled: boolean): void
  close(): void
}

type AudioContextClass = typeof AudioContext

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
export function openRollVoice(enabled: boolean): RollVoice | null {
  const created = createContext()
  if (!created) return null
  const ctx: AudioContext = created
  void ctx.resume().catch(() => {})
  const master = ctx.createGain()
  master.gain.value = enabled ? 0.9 : 0
  master.connect(ctx.destination)

  // One short noise buffer is enough for every tick of this roll.
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function tick() {
    if (ctx.state === 'closed') return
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

    const thock = ctx.createOscillator()
    thock.type = 'sine'
    thock.frequency.setValueAtTime(190, now)
    thock.frequency.exponentialRampToValueAtTime(95, now + 0.05)
    const body = ctx.createGain()
    body.gain.setValueAtTime(0.0001, now)
    body.gain.exponentialRampToValueAtTime(0.15, now + 0.006)
    body.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
    thock.connect(body)
    body.connect(master)
    thock.start(now)
    thock.stop(now + 0.08)
  }

  function reveal() {
    if (ctx.state === 'closed') return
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

  return {
    tick,
    reveal,
    setEnabled(on) {
      if (ctx.state === 'closed') return
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.02)
    },
    close() {
      if (ctx.state !== 'closed') void ctx.close().catch(() => {})
    },
  }
}
