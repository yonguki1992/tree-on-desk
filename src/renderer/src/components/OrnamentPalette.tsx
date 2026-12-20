import type { PointerEvent } from 'react'
import { ORNAMENTS } from '../../../shared/ornaments'
import type { ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'

/** 픽셀 도트가 고르게 보이도록 제작 크기의 정수배로 표시한다. */
const ICON_SCALE = 3

interface Props {
  theme: ThemeType
  onGrab: (event: PointerEvent, ornamentId: string) => void
}

export default function OrnamentPalette({ theme, onGrab }: Props): React.JSX.Element {
  return (
    <ul className="palette" data-theme={theme}>
      {ORNAMENTS.map(({ id, name, width, height }) => (
        <li key={id} onPointerDown={(event) => onGrab(event, id)}>
          <span>
            <img
              src={assetUrl(theme, id)}
              width={width * ICON_SCALE}
              height={height * ICON_SCALE}
              alt=""
              draggable={false}
            />
          </span>
          {name}
        </li>
      ))}
    </ul>
  )
}
