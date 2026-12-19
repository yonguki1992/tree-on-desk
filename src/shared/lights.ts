/** 전구 A·B 레이어의 표시 여부 */
export interface LightFrame {
  a: boolean
  b: boolean
}

export const ALL_LIGHTS_ON: LightFrame = { a: true, b: true }
const RANDOM_FRAMES: readonly LightFrame[] = [
  ALL_LIGHTS_ON,
  { a: true, b: false },
  { a: false, b: true },
  { a: false, b: false }
]

/** 무작위 점멸의 다음 조합. 멈춘 것처럼 보이지 않게 지금과 다른 조합만 고른다. */
export function nextLightFrame(current: LightFrame, random = Math.random): LightFrame {
  const others = RANDOM_FRAMES.filter(({ a, b }) => a !== current.a || b !== current.b)
  return others[Math.floor(random() * others.length)]!
}

/** 다음 조합으로 바꾸기까지의 시간(300~900ms) */
export const nextLightDelay = (random = Math.random): number => 300 + random() * 600
