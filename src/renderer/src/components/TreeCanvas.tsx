import type { MouseEvent, PointerEvent, Ref } from 'react'
import { CANVAS, ornamentBox } from '../../../shared/ornaments'
import type { LightColor, LightMode, PlacedOrnament, ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'
import LightLayer from './LightLayer'
import SnowfallLayer from './SnowfallLayer'

interface Props {
  theme: ThemeType
  lightMode: LightMode
  lightColor: LightColor
  ornaments: PlacedOrnament[]
  /** 눈 효과. 사용법 화면처럼 넘기지 않으면 끈다. */
  snowfall?: boolean
  treeSnow?: boolean
  /** 내리는 눈을 트리 본체 윤곽 안으로 제한한다(Linux 위젯). */
  clipSnowToTree?: boolean
  /** 아래는 편집 화면에서만 쓴다. */
  canvasRef?: Ref<HTMLDivElement>
  /** 끌고 있는 장식. 트리 밖으로 나가면 흐리게 표시한다. */
  draggingId?: string
  onOrnamentPointerDown?: (event: PointerEvent, placed: PlacedOrnament) => void
  onOrnamentContextMenu?: (event: MouseEvent, placed: PlacedOrnament) => void
}

const percent = (value: number, total: number): string => `${(value / total) * 100}%`

/** 본체 → 쌓인 눈 → 전구 → 오너먼트 → 내리는 눈 순서로 쌓는 트리. 크기는 부모 너비를 따른다. */
export default function TreeCanvas({
  theme,
  lightMode,
  lightColor,
  ornaments,
  snowfall = false,
  treeSnow = false,
  clipSnowToTree = false,
  canvasRef,
  draggingId,
  onOrnamentPointerDown,
  onOrnamentContextMenu
}: Props): React.JSX.Element {
  return (
    <div
      ref={canvasRef}
      className="tree-canvas"
      data-theme={theme}
      role="img"
      aria-label="크리스마스 트리"
    >
      <img className="tree-layer" src={assetUrl(theme, 'tree')} alt="" draggable={false} />
      {treeSnow && (
        <img className="tree-layer" src={assetUrl(theme, 'tree_snow')} alt="" draggable={false} />
      )}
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
            data-dragging={placed.instanceId === draggingId || undefined}
            onPointerDown={onOrnamentPointerDown && ((event) => onOrnamentPointerDown(event, placed))}
            onContextMenu={onOrnamentContextMenu && ((event) => onOrnamentContextMenu(event, placed))}
          />
        )
      })}
      {snowfall && <SnowfallLayer theme={theme} clipToTree={clipSnowToTree} />}
    </div>
  )
}
