import { type CSSProperties, useEffect, useMemo, useState } from 'react'
import { createSnowflakes, pixelSteps } from '../../../shared/snow'
import type { ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'

interface Props {
  theme: ThemeType
  /** 트리 본체 윤곽 안에서만 보인다(Linux 위젯). 창 모양에 눈송이를 넣지 않아도 잘린 자국이 생기지 않는다. */
  clipToTree?: boolean
}

/** 창이 보이지 않는 동안 true. 최소화하거나 가려진 창에서는 애니메이션을 멈춘다. */
function usePageHidden(): boolean {
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const update = (): void => setHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    update()
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return hidden
}

/** 트리 위로 내리는 눈. CSS 애니메이션(transform)만 쓰고 입력은 아래 장식과 트리로 통과시킨다. */
export default function SnowfallLayer({ theme, clipToTree = false }: Props): React.JSX.Element {
  const flakes = useMemo(() => createSnowflakes(theme), [theme])
  const hidden = usePageHidden()
  const mask = clipToTree ? assetUrl(theme, 'tree') : undefined
  return (
    <div
      className="snowfall"
      data-paused={hidden || undefined}
      style={mask ? { maskImage: `url("${mask}")` } : undefined}
      aria-hidden
    >
      {flakes.map((flake, index) => {
        const steps = pixelSteps(flake)
        return (
          <span
            key={index}
            className="snowflake"
            style={
              {
                '--x': flake.x,
                '--size': flake.size,
                '--sway': flake.sway,
                // 픽셀 테마만 쓴다(global.css).
                '--fall-steps': steps.fall,
                '--sway-steps': steps.sway,
                opacity: flake.opacity,
                animationDuration: `${flake.duration}s`,
                animationDelay: `${flake.delay}s`
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}
