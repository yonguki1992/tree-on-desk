import { CANVAS, ornamentBox } from '../../../shared/ornaments'
import type { LightColor, LightMode, PlacedOrnament, ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'
import LightLayer from './LightLayer'

interface Props {
  theme: ThemeType
  lightMode: LightMode
  lightColor: LightColor
  ornaments: PlacedOrnament[]
}

const percent = (value: number, total: number): string => `${(value / total) * 100}%`

/** 본체 → 전구 → 오너먼트 순서로 쌓는 트리. 크기는 부모 너비를 따른다. */
export default function TreeCanvas({
  theme,
  lightMode,
  lightColor,
  ornaments
}: Props): React.JSX.Element {
  return (
    <div className="tree-canvas" data-theme={theme} role="img" aria-label="크리스마스 트리">
      <img className="tree-layer" src={assetUrl(theme, 'tree')} alt="" draggable={false} />
      <LightLayer theme={theme} mode={lightMode} color={lightColor} />
      {ornaments.map((placed) => {
        const box = ornamentBox(placed, theme)
        // 모르는 장식이나 좌표를 계산할 수 없는 장식은 저장된 데이터만 남기고 그리지 않는다.
        if (!box) return null
        return (
          <img
            key={placed.instanceId}
            src={assetUrl(theme, placed.ornamentId)}
            style={{
              left: percent(box.x, CANVAS.width),
              top: percent(box.y, CANVAS.height),
              width: percent(box.width, CANVAS.width),
              height: percent(box.height, CANVAS.height)
            }}
            alt=""
            draggable={false}
          />
        )
      })}
    </div>
  )
}
