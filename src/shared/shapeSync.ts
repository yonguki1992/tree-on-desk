import type { Box } from './ornaments.ts'
import type { ViewSize } from './types.ts'

interface Options<Source> {
  /** 창이 실제로 그리는 영역과 배율. 배율에 따라 저장된 너비와 몇 픽셀 다를 수 있다. */
  getView: () => ViewSize & { scale: number }
  compute: (source: Source, view: ViewSize) => Promise<Box[]>
  send: (key: string, view: ViewSize, rects: Box[]) => void
  onError: (error: unknown) => void
}

/**
 * Linux 창 모양을 그림과 실제 표시 영역에 맞춘다.
 * 둘 중 하나라도 바뀌면 이전 모양을 버리고, 새 모양이 준비될 때까지 또는 계산에 실패하면 창 전체를 쓴다.
 */
export function createShapeSync<Source>({ getView, compute, send, onError }: Options<Source>) {
  let target: { key: string; source: Source } | null = null
  let current: { id: string; rects: Box[] | null } | null = null
  let held = false

  function refresh(): void {
    if (!target || held) return
    const { key, source } = target
    const { width, height, scale } = getView()
    const view = { width, height }
    const id = JSON.stringify([key, width, height, scale])
    if (current?.id === id) {
      // 크기를 바꾸는 사이 Main이 받지 않았을 수 있으므로 준비된 모양을 다시 보낸다.
      if (current.rects) send(key, view, current.rects)
      return
    }
    const request: { id: string; rects: Box[] | null } = { id, rects: null }
    current = request
    send(key, view, [{ x: 0, y: 0, ...view }])
    compute(source, view).then(
      (rects) => {
        if (current !== request) return
        request.rects = rects
        if (!held) send(key, view, rects)
      },
      (error: unknown) => {
        // 다음 갱신에서 다시 계산한다.
        if (current === request) current = null
        onError(error)
      }
    )
  }

  return {
    setSource(key: string, source: Source): void {
      if (target?.key === key) return
      target = { key, source }
      current = null
      refresh()
    },
    refresh,
    /** 휠을 굴리는 동안에는 Main이 열어 둔 창 전체를 유지하고, 끝나면 마지막 크기로 맞춘다. */
    hold(next: boolean): void {
      held = next
      if (!held) refresh()
    },
    /** 지금 그림의 모양. 준비되지 않았으면 null이고 창 전체가 입력을 받는다. */
    rects: (): Box[] | null => current?.rects ?? null
  }
}
