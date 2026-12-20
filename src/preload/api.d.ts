import type { Box } from '../shared/ornaments'
import type { PlacedOrnament, Point, RendererStatePatch, ViewSize, WidgetState } from '../shared/types'

/** 위젯 창(#/)에서만 동작한다. 다른 창이 부르면 Main이 거부한다. 좌표는 창 왼쪽 위 기준이다. */
export interface TreeApi {
  /** Windows·macOS: false면 클릭을 뒤 창으로 통과시킨다. */
  setInteractive: (interactive: boolean) => void
  getCursor: () => Promise<Point>
  /**
   * Linux: 창을 이 모양으로 자른다. 밖은 보이지 않고 클릭이 통과한다.
   * key(shapeKey)와 view(계산한 표시 영역)가 지금 상태·창과 다르면 Main이 버린다.
   */
  setShape: (key: string, view: ViewSize, rects: Box[]) => void
  dragStart: () => void
  dragMove: () => void
  dragEnd: () => void
  showMenu: () => void
  /** 현재 너비에서 14px 단계만큼 바꾼다. atCursor면 포인터 위치를 기준으로 커지고 작아진다. */
  stepWidth: (steps: number, atCursor: boolean) => void
}

/** 개인 프리셋. 트리 꾸미기 창에서만 동작한다. 결과는 저장까지 끝난 전체 상태이며 위젯의 배치는 바꾸지 않는다. */
export interface PresetApi {
  /** 새 ID로 저장한다. 이미 3개면 거부한다. */
  save: (name: string, ornaments: PlacedOrnament[]) => Promise<WidgetState>
  delete: (id: string) => Promise<WidgetState>
}

/** 트리 꾸미기 창에서만 동작한다. 공유 JSON 한도(UTF-8 64KiB)까지만 다룬다. */
export interface ClipboardApi {
  /** 한도를 넘으면 내용을 보내지 않고 null을 돌려준다. */
  readText: () => Promise<string | null>
  writeText: (text: string) => Promise<void>
}

export interface WindowApi {
  platform: string
  getVersion: () => Promise<string>
  getState: () => Promise<WidgetState>
  /** 위젯과 트리 꾸미기 창에서만 동작한다. 바뀐 필드만 보낸다. width는 위젯 창만 바꿀 수 있다. 저장까지 끝난 전체 상태를 돌려준다. */
  updateState: (patch: RendererStatePatch) => Promise<WidgetState>
  /** 확정된 상태를 받는다. 돌려준 함수를 부르면 구독을 끝낸다. */
  onStateChanged: (listener: (state: WidgetState) => void) => () => void
  presets: PresetApi
  clipboard: ClipboardApi
  tree: TreeApi
}

declare global {
  interface Window {
    api: WindowApi
  }
}
