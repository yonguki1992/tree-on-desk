import SnowfallLayer from '../components/SnowfallLayer'
import { useWidgetState } from './useWidgetState'

/** Linux 눈 내리기 창(#/snowfall). 위젯 창과 같은 크기라 같은 캔버스 좌표로 트리 주변 여백까지 그린다. */
export default function SnowfallPage(): React.JSX.Element | null {
  const state = useWidgetState()
  if (!state?.snowfall) return null
  return (
    <div className="tree-canvas" data-theme={state.theme} aria-hidden>
      <SnowfallLayer theme={state.theme} />
    </div>
  )
}
