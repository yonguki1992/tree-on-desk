interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** 창 전체가 작업 영역 안에 들어오도록 위치를 옮긴다. 영역이 창보다 작으면 왼쪽 위에 맞춘다. */
export function clampToWorkArea(window: Rect, workArea: Rect): { x: number; y: number } {
  const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(value, max))
  return {
    x: clamp(window.x, workArea.x, workArea.x + workArea.width - window.width),
    y: clamp(window.y, workArea.y, workArea.y + workArea.height - window.height)
  }
}
