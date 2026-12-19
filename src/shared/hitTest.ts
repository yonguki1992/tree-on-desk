import { CANVAS } from './ornaments.ts'

/** 140×180 캔버스의 RGBA 값(ImageData.data) */
export type HitMask = ArrayLike<number>

/** 트리 요소 안의 위치(0~1)가 불투명한 본체·장식 위인지 판정한다. 반투명한 가장자리는 절반을 기준으로 나눈다. */
export function isOpaqueAt(mask: HitMask, x: number, y: number): boolean {
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return false
  const column = Math.floor(x * CANVAS.width)
  const row = Math.floor(y * CANVAS.height)
  return mask[(row * CANVAS.width + column) * 4 + 3]! >= 128
}
