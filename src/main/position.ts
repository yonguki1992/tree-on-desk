import type { Point } from '../shared/types.ts'
import { widgetHeight } from '../shared/widgetState.ts'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

interface Size {
  width: number
  height: number
}

export const treeWindowSize = (width: number): Size => ({
  width,
  height: widgetHeight(width)
})

/** 작업 영역보다 큰 창을 작업 영역 크기로 줄인다. 아래쪽 버튼이 화면 밖으로 나가지 않게 한다. */
export const fitSize = (size: Size, workArea: Size): Size => ({
  width: Math.min(size.width, workArea.width),
  height: Math.min(size.height, workArea.height)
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

/** 위젯과 편집 창 사이 간격(px) */
const BESIDE_GAP = 16

/**
 * 창을 위젯의 왼쪽과 오른쪽 중 더 넓은 쪽에 세로 중심을 맞춰 놓는다.
 * 자리가 모자라면 작업 영역 안으로 옮기며, 이때는 위젯과 겹칠 수 있다.
 */
export function positionBeside(
  widget: Rect,
  size: Size,
  workArea: Rect
): Point {
  const leftRoom = widget.x - workArea.x
  const rightRoom = workArea.x + workArea.width - (widget.x + widget.width)
  const x =
    rightRoom >= leftRoom
      ? widget.x + widget.width + BESIDE_GAP
      : widget.x - BESIDE_GAP - size.width
  const y = Math.round(widget.y + (widget.height - size.height) / 2)
  return clampToWorkArea({ x, y, ...size }, workArea)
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
