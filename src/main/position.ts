import type { Point } from '../shared/types.ts'
import { widgetHeight } from '../shared/widgetState.ts'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const treeWindowSize = (width: number): { width: number; height: number } => ({
  width,
  height: widgetHeight(width)
})

/** 창 전체가 작업 영역 안에 들어오도록 위치를 옮긴다. 영역이 창보다 작으면 왼쪽 위에 맞춘다. */
export function clampToWorkArea(window: Rect, workArea: Rect): { x: number; y: number } {
  const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(value, max))
  return {
    x: clamp(window.x, workArea.x, workArea.x + workArea.width - window.width),
    y: clamp(window.y, workArea.y, workArea.y + workArea.height - window.height)
  }
}

/** 크기를 바꿔도 포인터가 그림의 같은 지점을 가리키도록 창 위치를 정한다. */
export function zoomPosition(window: Rect, width: number, cursor: Point): Point {
  const ratio = width / window.width
  return {
    x: Math.round(cursor.x - (cursor.x - window.x) * ratio),
    y: Math.round(cursor.y - (cursor.y - window.y) * ratio)
  }
}

/** 드래그를 시작한 때의 창 위치에 포인터가 움직인 만큼을 더한다. */
export function dragPosition(origin: Point, from: Point, to: Point): Point {
  return { x: Math.round(origin.x + to.x - from.x), y: Math.round(origin.y + to.y - from.y) }
}
