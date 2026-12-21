import { useRef } from 'react'
import TreeCanvas from '../components/TreeCanvas'
import { useTreeInteraction } from './useTreeInteraction'
import { useWidgetState } from './useWidgetState'

export default function WidgetPage(): React.JSX.Element | null {
  const state = useWidgetState()
  const widgetRef = useRef<HTMLDivElement>(null)
  // 위젯을 끌어 옮기는 동안에는 눈을 숨겼다가 놓으면 다시 내린다.
  const dragging = useTreeInteraction(widgetRef, state)

  if (!state) return null
  return (
    <div ref={widgetRef}>
      <TreeCanvas
        theme={state.theme}
        lightMode={state.lightMode}
        lightColor={state.lightColor}
        ornaments={state.ornaments}
        // Linux는 창을 트리 윤곽으로 잘라 클릭을 통과시키므로 내리는 눈은 겹친 눈 내리기 창(#/snowfall)이 그리고,
        // 드래그 동안 Main이 그 창을 숨긴다.
        snowfall={state.snowfall && !dragging && window.api.platform !== 'linux'}
        treeSnow={state.treeSnow}
      />
    </div>
  )
}
