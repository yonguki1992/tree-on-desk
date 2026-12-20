import { useEffect, useState } from 'react'
import type { WidgetState } from '../../../shared/types'

/** Main이 확정한 상태를 구독한다. 첫 상태를 받기 전에는 null이다. */
export function useWidgetState(): WidgetState | null {
  const [state, setState] = useState<WidgetState | null>(null)
  useEffect(() => {
    // 먼저 구독해 조회 중에 바뀐 상태를 놓치지 않는다. 이미 받은 변경은 조회 결과로 덮지 않는다.
    const unsubscribe = window.api.onStateChanged(setState)
    void window.api.getState().then((initial) => setState((current) => current ?? initial))
    return unsubscribe
  }, [])
  return state
}
