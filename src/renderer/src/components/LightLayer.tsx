import { useEffect, useState } from 'react'
import { ALL_LIGHTS_ON, nextLightDelay, nextLightFrame } from '../../../shared/lights'
import type { LightColor, LightMode, ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'

interface Props {
  theme: ThemeType
  mode: LightMode
  color: LightColor
}

/** 무작위 점멸 중에만 타이머를 돌린다. 색상·테마가 바뀌어도 이어서 깜빡인다. */
function useRandomFrame(active: boolean) {
  const [frame, setFrame] = useState(ALL_LIGHTS_ON)
  useEffect(() => {
    if (!active) return
    let timer: number
    const schedule = (): void => {
      timer = window.setTimeout(() => {
        setFrame((current) => nextLightFrame(current))
        schedule()
      }, nextLightDelay())
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [active])
  return active ? frame : ALL_LIGHTS_ON
}

export default function LightLayer({ theme, mode, color }: Props): React.JSX.Element | null {
  const frame = useRandomFrame(mode === 'blink_random')
  if (mode === 'off') return null

  const prefix = color === 'multicolor' ? 'lights_multi' : 'lights_warm'
  return (
    <div className={mode === 'blink_all' ? 'tree-lights lights-blink-all' : 'tree-lights'}>
      {(['a', 'b'] as const).map((layer) => (
        <img
          key={layer}
          className="tree-layer"
          src={assetUrl(theme, `${prefix}_${layer}`)}
          // 숨길 때도 이미지를 남겨 다시 켤 때 디코딩으로 늦지 않게 한다.
          style={{ visibility: frame[layer] ? 'visible' : 'hidden' }}
          alt=""
          draggable={false}
        />
      ))}
    </div>
  )
}
