import { useEffect, useState } from 'react'
import type { WidgetState } from '../../../shared/types'
import TreeCanvas from '../components/TreeCanvas'

export default function WidgetPage(): React.JSX.Element | null {
  const [state, setState] = useState<WidgetState | null>(null)

  useEffect(() => {
    // 먼저 구독해 조회 중에 바뀐 상태를 놓치지 않는다. 이미 받은 변경은 조회 결과로 덮지 않는다.
    const unsubscribe = window.api.onStateChanged(setState)
    void window.api.getState().then((initial) => setState((current) => current ?? initial))
    return unsubscribe
  }, [])

  if (!state) return null
  return (
    <TreeCanvas
      theme={state.theme}
      lightMode={state.lightMode}
      lightColor={state.lightColor}
      ornaments={state.ornaments}
    />
  )
}
