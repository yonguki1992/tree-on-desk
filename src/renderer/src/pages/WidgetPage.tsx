import { useRef } from 'react'
import TreeCanvas from '../components/TreeCanvas'
import { useTreeInteraction } from './useTreeInteraction'
import { useWidgetState } from './useWidgetState'

export default function WidgetPage(): React.JSX.Element | null {
  const state = useWidgetState()
  const widgetRef = useRef<HTMLDivElement>(null)
  useTreeInteraction(widgetRef, state)

  if (!state) return null
  return (
    <div ref={widgetRef}>
      <TreeCanvas
        theme={state.theme}
        lightMode={state.lightMode}
        lightColor={state.lightColor}
        ornaments={state.ornaments}
        snowfall={state.snowfall}
        treeSnow={state.treeSnow}
        // Linux는 창을 트리 윤곽으로 잘라 클릭을 통과시키므로 눈도 그 안에서만 보인다.
        clipSnowToTree={window.api.platform === 'linux'}
      />
    </div>
  )
}
