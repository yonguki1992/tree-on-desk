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
      />
    </div>
  )
}
