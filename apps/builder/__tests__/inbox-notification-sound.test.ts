// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest"
import { playIncomingMessageSound } from "../src/features/chat/utils/notification-sound"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
test("does nothing during SSR and when audio is unavailable", () => {
  expect(() => playIncomingMessageSound()).not.toThrow()
  vi.stubGlobal("window", {})
  expect(() => playIncomingMessageSound()).not.toThrow()
})
test("leaves suspended contexts suspended and closes them", () => {
  const close = vi.fn().mockResolvedValue(undefined)
  class AudioContext {
    state = "suspended"
    close = close
  }
  vi.stubGlobal("window", { AudioContext })
  playIncomingMessageSound()
  expect(close).toHaveBeenCalledTimes(1)
})
test("plays two sine tones with an envelope then releases the context", () => {
  vi.useFakeTimers()
  const close = vi.fn().mockResolvedValue(undefined)
  const oscillator = {
    frequency: { value: 0 },
    type: "",
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
  const gain = {
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  }
  const createOscillator = vi.fn(() => oscillator)
  class AudioContext {
    state = "running"
    currentTime = 1
    close = close
    createOscillator = createOscillator
    createGain = () => gain
    destination = {}
  }
  vi.stubGlobal("window", { AudioContext })
  playIncomingMessageSound()
  expect(createOscillator).toHaveBeenCalledTimes(2)
  expect(oscillator.type).toBe("sine")
  expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(400)
  expect(close).toHaveBeenCalledTimes(1)
})

test("absorbs rejected audio cleanup on suspended, completed and failed contexts", async () => {
  vi.useFakeTimers()
  const close = vi.fn().mockRejectedValue(new Error("Already closed"))
  class SuspendedAudio {
    state = "suspended"
    close = close
  }
  vi.stubGlobal("window", { AudioContext: SuspendedAudio })
  playIncomingMessageSound()
  await Promise.resolve()
  class FailedAudio {
    state = "running"
    close = close
    createOscillator() {
      throw new Error("Audio device unavailable")
    }
  }
  vi.stubGlobal("window", { AudioContext: FailedAudio })
  expect(() => playIncomingMessageSound()).not.toThrow()
  await Promise.resolve()
  class RunningAudio {
    state = "running"
    currentTime = 0
    close = close
    destination = {}
    createOscillator() {
      return {
        frequency: { value: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }
    }
  }
  vi.stubGlobal("window", { AudioContext: RunningAudio })
  playIncomingMessageSound()
  await vi.advanceTimersByTimeAsync(400)
  expect(close).toHaveBeenCalledTimes(3)
})
