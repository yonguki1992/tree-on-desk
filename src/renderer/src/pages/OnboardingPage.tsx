import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { clampSlide, dragOffset, slideAfterSwipe } from '../../../shared/onboarding'
import { RECOMMENDED_PRESETS } from '../../../shared/presets'
import TreeCanvas from '../components/TreeCanvas'
import './onboarding.css'

const SAMPLE = RECOMMENDED_PRESETS[0]!.ornaments

const SLIDES = [
  {
    title: '원하는 자리에 두세요',
    lines: [
      '트리를 끌어 모니터 구석 어디든 옮길 수 있습니다.',
      '자리를 정했다면 우클릭 메뉴의 ‘위치 잠금’으로 고정하세요. 작업 중에 실수로 움직이지 않습니다.'
    ],
    picture: (
      <div className="guide-desktop">
        <div className="guide-corner-tree">
          <TreeCanvas theme="pixel" lightMode="on" lightColor="warm" ornaments={SAMPLE} />
        </div>
      </div>
    )
  },
  {
    title: '우클릭으로 꾸미세요',
    lines: [
      '트리나 트레이 아이콘을 우클릭하면 메뉴가 열립니다.',
      '‘트리 꾸미기’에서 장식을 배치하세요. ‘조명’에서 켜기, 점멸, 끄기를, ‘테마’에서 픽셀과 벡터를 고릅니다.'
    ],
    picture: (
      <>
        <div className="guide-tree">
          <TreeCanvas theme="pixel" lightMode="on" lightColor="warm" ornaments={SAMPLE} />
        </div>
        <div className="guide-tree">
          <TreeCanvas theme="vector" lightMode="blink_all" lightColor="multicolor" ornaments={SAMPLE} />
        </div>
      </>
    )
  },
  {
    title: '프리셋을 쓰고 나누세요',
    lines: [
      '‘트리 꾸미기’의 ‘프리셋 · 공유’ 탭에서 추천 프리셋을 불러와 적용해 보세요.',
      '미리보기의 공유 아이콘을 누르면 JSON이 복사됩니다. 동료는 받은 JSON을 같은 탭의 ‘프리셋 불러오기’에 입력합니다.'
    ],
    picture: RECOMMENDED_PRESETS.map(({ id, ornaments }) => (
      <div key={id} className="guide-tree">
        <TreeCanvas theme="vector" lightMode="on" lightColor="warm" ornaments={ornaments} />
      </div>
    ))
  }
]
const LAST = SLIDES.length - 1
const tabId = (slide: number): string => `guide-tab-${slide}`
const panelId = (slide: number): string => `guide-panel-${slide}`

/** 사용법을 봤다는 기록은 창이 닫힐 때 Main이 저장한다(src/main/index.ts). */
const finish = (): void => window.close()

export default function OnboardingPage(): React.JSX.Element {
  const [index, setIndex] = useState(0)
  /** 끌고 있는 동안의 가로 이동(px). 끌지 않으면 null이다. */
  const [dx, setDx] = useState<number | null>(null)
  const dragRef = useRef<{ pointerId: number; startX: number } | null>(null)

  useEffect(() => {
    document.title = '사용법'
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (event.key === 'Escape') finish()
      else if (event.key === 'ArrowLeft') setIndex((current) => clampSlide(current - 1))
      else if (event.key === 'ArrowRight') setIndex((current) => clampSlide(current + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 단계 표시나 본문에 초점이 있을 때 카드를 넘기면 초점도 새 단계로 옮긴다. 이전 본문은 inert라 초점을 잃는다.
  useLayoutEffect(() => {
    const role = document.activeElement?.getAttribute('role')
    const target = role === 'tab' ? tabId(index) : role === 'tabpanel' ? panelId(index) : null
    if (target) document.getElementById(target)?.focus({ preventScroll: true })
  }, [index])

  const startDrag = (event: PointerEvent): void => {
    if (dragRef.current || event.button !== 0) return
    // 화면이 작아 글에 세로 스크롤바가 생기면 스크롤바를 끄는 동작은 넘기기로 보지 않는다.
    const slide = event.target instanceof Element ? event.target.closest('.guide-slide') : null
    if (slide && event.clientX >= slide.getBoundingClientRect().left + slide.clientWidth) return
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDx(0)
  }
  const moveDrag = (event: PointerEvent): void => {
    const drag = dragRef.current
    if (drag?.pointerId === event.pointerId) setDx(event.clientX - drag.startX)
  }
  const endDrag = (event: PointerEvent): void => {
    const drag = dragRef.current
    if (drag?.pointerId !== event.pointerId) return
    const { width } = event.currentTarget.getBoundingClientRect()
    cancelDrag(event)
    setIndex((current) => slideAfterSwipe(current, event.clientX - drag.startX, width))
  }
  const cancelDrag = (event: PointerEvent): void => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDx(null)
  }

  return (
    <main className="guide">
      <section className="guide-card" role="dialog" aria-modal="true" aria-label="사용법">
        <header>
          <span>Tree on Desk 사용법</span>
          <button type="button" onClick={finish}>
            건너뛰기
          </button>
        </header>
        <div
          className="guide-viewport"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={cancelDrag}
          onLostPointerCapture={cancelDrag}
        >
          <div
            className="guide-track"
            data-dragging={dx !== null}
            style={{
              transform: `translateX(calc(${index * -100}% + ${dx === null ? 0 : dragOffset(index, dx)}px))`
            }}
          >
            {SLIDES.map(({ title, lines, picture }, slide) => (
              <section
                key={title}
                className="guide-slide"
                role="tabpanel"
                id={panelId(slide)}
                aria-labelledby={tabId(slide)}
                tabIndex={0}
                inert={slide !== index}
              >
                <div className="guide-picture" aria-hidden="true">
                  {picture}
                </div>
                <h1>{title}</h1>
                {lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </section>
            ))}
          </div>
        </div>
        <footer>
          <div className="guide-pills" role="tablist" aria-label="사용법 단계">
            {SLIDES.map(({ title }, slide) => (
              <button
                key={title}
                type="button"
                role="tab"
                id={tabId(slide)}
                aria-controls={panelId(slide)}
                tabIndex={slide === index ? 0 : -1}
                aria-label={`${slide + 1}번째 사용법: ${title}`}
                aria-selected={slide === index}
                onClick={() => setIndex(slide)}
              >
                <span />
              </button>
            ))}
          </div>
          {index === LAST ? (
            <button type="button" className="primary" onClick={finish}>
              시작하기
            </button>
          ) : (
            <span>카드를 밀거나 ← → 키로 넘기세요</span>
          )}
        </footer>
      </section>
    </main>
  )
}
