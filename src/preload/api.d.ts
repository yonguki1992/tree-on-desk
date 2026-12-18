import type { RendererStatePatch, WidgetState } from '../shared/types'

export interface WindowApi {
  platform: string
  getVersion: () => Promise<string>
  getState: () => Promise<WidgetState>
  /** 바뀐 필드만 보낸다. 저장까지 끝난 전체 상태를 돌려준다. */
  updateState: (patch: RendererStatePatch) => Promise<WidgetState>
  /** 확정된 상태를 받는다. 돌려준 함수를 부르면 구독을 끝낸다. */
  onStateChanged: (listener: (state: WidgetState) => void) => () => void
}

declare global {
  interface Window {
    api: WindowApi
  }
}
