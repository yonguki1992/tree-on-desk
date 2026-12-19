import { type RefObject, useEffect, useRef } from 'react'
import { type HitMask, isOpaqueAt } from '../../../shared/hitTest'
import type { Point, WidgetState } from '../../../shared/types'
import { DEFAULT_WIDGET_STATE } from '../../../shared/widgetState'
import { createWheelStepper, isSizeModifier, widthShortcut } from '../../../shared/widthInput'
import { createHitMask } from '../components/hitMask'

/** 휠 입력이 이 시간 동안 없으면 크기 조절이 끝난 것으로 본다. */
const WHEEL_IDLE_MS = 400

const { platform, tree, updateState } = window.api

/** 트리 위에서만 마우스를 받고 나머지는 뒤 창으로 통과시킨다. 드래그·메뉴·크기 입력도 여기서 Main에 전달한다. */
export function useTreeInteraction(
  elementRef: RefObject<HTMLElement | null>,
  state: WidgetState | null
): void {
  const maskRef = useRef<HitMask | null>(null)
  const recheckRef = useRef<() => void>(() => {})

  // 상태를 받을 때마다 배열이 새로 만들어지므로 내용이 바뀔 때만 다시 그린다.
  const maskKey = state && JSON.stringify([state.theme, state.ornaments])
  useEffect(() => {
    if (!maskKey) return
    const [theme, ornaments] = JSON.parse(maskKey) as [
      WidgetState['theme'],
      WidgetState['ornaments']
    ]
    let current = true
    createHitMask(theme, ornaments).then(
      (mask) => {
        if (!current) return
        maskRef.current = mask
        recheckRef.current()
      },
      (error: unknown) => console.error('클릭 영역을 만들지 못했습니다.', error)
    )
    return () => {
      current = false
    }
  }, [maskKey])

  useEffect(() => {
    let interactive = false
    let dragging = false
    let wheelTimer: number | undefined
    let judged = 0
    const wheelSteps = createWheelStepper()

    const isOnTree = ({ x, y }: Point): boolean => {
      const rect = elementRef.current?.getBoundingClientRect()
      if (!rect || !maskRef.current) return false
      return isOpaqueAt(maskRef.current, (x - rect.x) / rect.width, (y - rect.y) / rect.height)
    }
    const judge = (point: Point | null): void => {
      judged += 1
      // 끌거나 휠을 굴리는 동안에는 포인터가 잠시 트리를 벗어나도 계속 입력을 받는다.
      const next = dragging || wheelTimer !== undefined || (point !== null && isOnTree(point))
      if (next === interactive) return
      interactive = next
      tree.setInteractive(next)
    }
    /** 포인터는 그대로인데 그림이나 창이 바뀐 경우 다시 판정한다. */
    const recheck = (): void => {
      const before = judged
      void tree.getCursor().then((point) => {
        if (judged === before) judge(point)
      })
    }
    recheckRef.current = recheck

    const endWheel = (): void => {
      if (wheelTimer === undefined) return
      window.clearTimeout(wheelTimer)
      wheelTimer = undefined
      recheck()
    }
    const endDrag = (): void => {
      if (!dragging) return
      dragging = false
      tree.dragEnd()
      recheck()
    }
    const clientPoint = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY })

    const listeners = new AbortController()
    const { signal } = listeners
    const unsubscribeCursor = tree.onCursor(judge)
    const root = document.documentElement

    root.addEventListener(
      'pointerdown',
      (event) => {
        // macOS의 Ctrl+클릭은 우클릭이다.
        if (event.button !== 0 || (platform === 'darwin' && event.ctrlKey)) return
        if (!isOnTree(clientPoint(event))) return
        root.setPointerCapture(event.pointerId)
        dragging = true
        tree.dragStart()
      },
      { signal }
    )
    root.addEventListener(
      'pointermove',
      (event) => {
        // 창에 키보드 포커스가 없으면 keyup이 오지 않으므로 Ctrl을 놓았는지 여기서도 확인한다.
        if (!isSizeModifier(event, platform)) endWheel()
        if (dragging) tree.dragMove()
        else judge(clientPoint(event))
      },
      { signal }
    )
    root.addEventListener('pointerup', endDrag, { signal })
    root.addEventListener('pointercancel', endDrag, { signal })
    root.addEventListener('lostpointercapture', endDrag, { signal })
    root.addEventListener('mouseleave', () => judge(null), { signal })
    window.addEventListener(
      'blur',
      () => {
        endDrag()
        endWheel()
      },
      { signal }
    )
    window.addEventListener(
      'keyup',
      (event) => {
        if (!isSizeModifier(event, platform)) endWheel()
      },
      { signal }
    )
    window.addEventListener('resize', recheck, { signal })
    window.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault()
        endDrag()
        if (isOnTree(clientPoint(event))) tree.showMenu()
      },
      { signal }
    )
    window.addEventListener(
      'wheel',
      (event) => {
        if (!isSizeModifier(event, platform)) return
        event.preventDefault()
        // deltaY는 OS 스크롤 설정에 따라 달라져 한 칸이 항상 120인 wheelDeltaY를 쓴다.
        const steps = wheelSteps((event as WheelEvent & { wheelDeltaY: number }).wheelDeltaY)
        if (steps !== 0) tree.stepWidth(steps, true)
        window.clearTimeout(wheelTimer)
        wheelTimer = window.setTimeout(endWheel, WHEEL_IDLE_MS)
      },
      { signal, passive: false }
    )
    window.addEventListener(
      'keydown',
      (event) => {
        const action = widthShortcut(event, platform)
        if (action === null) return
        event.preventDefault()
        if (action === 'reset') void updateState({ width: DEFAULT_WIDGET_STATE.width })
        else tree.stepWidth(action, false)
      },
      { signal }
    )
    recheck()

    return () => {
      listeners.abort()
      window.clearTimeout(wheelTimer)
      unsubscribeCursor()
      endDrag()
      if (interactive) tree.setInteractive(false)
    }
  }, [elementRef])
}
