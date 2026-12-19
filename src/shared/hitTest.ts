import type { Box } from './ornaments.ts'
import type { Point } from './types.ts'

/** 클릭을 받을 그림의 RGBA 값. 브라우저의 ImageData를 그대로 쓸 수 있다. */
export interface AlphaMask {
  data: ArrayLike<number>
  width: number
  height: number
}

/** 그림 안의 위치(0~1)가 불투명한 본체·장식 위인지 판정한다. 반투명한 가장자리는 절반을 기준으로 나눈다. */
export function isOpaqueAt({ data, width, height }: AlphaMask, x: number, y: number): boolean {
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return false
  return data[(Math.floor(y * height) * width + Math.floor(x * width)) * 4 + 3]! >= 128
}

/**
 * 조금이라도 보이는 픽셀과 그 둘레 1px을 덮는 사각형 목록. 가로로 이어진 구간을 만들고 위아래로 같은 구간을 합친다.
 * 창 모양은 그리기도 함께 잘라낸다. 화면 확대와 OS 배율의 반올림으로 그림이 1px 어긋나도 잘리지 않게 여유를 둔다.
 */
export function visibleRects({ data, width, height }: AlphaMask): Box[] {
  const visible = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue
      for (let near = Math.max(0, y - 1); near <= Math.min(height - 1, y + 1); near++) {
        visible.fill(1, near * width + Math.max(0, x - 1), near * width + Math.min(width, x + 2))
      }
    }
  }

  const rects: Box[] = []
  let above = new Map<string, Box>()
  for (let y = 0; y < height; y++) {
    const row = new Map<string, Box>()
    for (let x = 0; x < width; x++) {
      const start = x
      while (x < width && visible[y * width + x]) x++
      if (x === start) continue
      const key = `${start}-${x}`
      const rect = above.get(key) ?? { x: start, y, width: x - start, height: 0 }
      if (rect.height === 0) rects.push(rect)
      rect.height += 1
      row.set(key, rect)
    }
    above = row
  }
  return rects
}

export const isInRects = (rects: Box[], { x, y }: Point): boolean =>
  rects.some((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
