import type { ThemeType } from './types.ts'

/** 길이 단위는 140×180 캔버스 좌표다. 화면 크기와 관계없이 같은 모양으로 확대된다. */
export interface Snowflake {
  /** 떨어지기 시작하는 가로 위치 */
  x: number
  size: number
  /** 위에서 아래까지 걸리는 시간(초) */
  duration: number
  /** 음수라 처음 그릴 때부터 눈이 화면 곳곳에 흩어져 있다(초) */
  delay: number
  /** 떨어지는 동안 옆으로 흔들리는 거리. 중간에 그만큼 갔다가 끝에서 반대로 돌아온다. */
  sway: number
  opacity: number
}

export const SNOWFLAKE_COUNT = 24

const between = (random: () => number, min: number, max: number): number =>
  min + random() * (max - min)

/** 픽셀 테마는 캔버스 1px 단위의 각진 눈송이, 벡터 테마는 크기가 고르게 다른 둥근 눈송이다. */
export function createSnowflakes(
  theme: ThemeType,
  count = SNOWFLAKE_COUNT,
  random = Math.random
): Snowflake[] {
  const pixel = theme === 'pixel'
  const snap = (value: number): number => (pixel ? Math.round(value) : value)
  return Array.from({ length: count }, () => {
    const duration = between(random, 7, 13)
    const size = pixel ? 1 + Math.floor(random() * 2) : between(random, 1.2, 3)
    return {
      x: snap(between(random, 0, 140 - size)),
      size,
      duration,
      delay: -random() * duration,
      sway: snap(between(random, -6, 6)),
      opacity: between(random, 0.65, 1)
    }
  })
}

/**
 * 픽셀 눈송이 애니메이션의 단계 수. 세로는 캔버스 위로 몸 크기만큼 숨은 곳에서 바닥(180)까지,
 * 가로는 흔들림 반 주기마다 그 거리만큼 나눠 한 단계가 캔버스 1px이 되게 한다.
 */
export const pixelSteps = ({ size, sway }: Snowflake): { fall: number; sway: number } => ({
  fall: 180 + size,
  sway: Math.max(1, Math.abs(sway))
})
