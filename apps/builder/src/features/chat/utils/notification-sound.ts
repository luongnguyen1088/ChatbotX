/** A short two-tone chime; browsers retain control over audio activation. */
export function playIncomingMessageSound() {
  if (typeof window === "undefined" || !window.AudioContext) {
    return
  }
  let context: AudioContext | undefined
  try {
    context = new window.AudioContext()
    if (context.state !== "running") {
      context.close().catch(() => {
        /* Audio may already be closed. */
      })
      return
    }
    const now = context.currentTime
    for (const [frequency, delay] of [
      [1046.5, 0],
      [1568, 0.075],
    ]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = "sine"
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, now + delay)
      gain.gain.linearRampToValueAtTime(0.07, now + delay + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.2)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now + delay)
      oscillator.stop(now + delay + 0.22)
    }
    const audio = context
    setTimeout(() => {
      audio.close().catch(() => {
        /* Audio may already be closed. */
      })
    }, 400)
  } catch {
    context?.close().catch(() => {
      /* Audio may already be closed. */
    })
  }
}
