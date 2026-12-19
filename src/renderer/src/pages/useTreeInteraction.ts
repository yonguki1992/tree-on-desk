import { type RefObject, useEffect, useRef } from 'react'
import { type AlphaMask, isInRects, isOpaqueAt } from '../../../shared/hitTest'
import type { Box } from '../../../shared/ornaments'
import type { Point, WidgetState } from '../../../shared/types'
import { DEFAULT_WIDGET_STATE, widgetHeight } from '../../../shared/widgetState'
import { createWheelStepper, isSizeModifier, widthShortcut } from '../../../shared/widthInput'
import { createHitMask, createShape } from '../components/hitMask'

/** 휠 입력이 이 시간 동안 없으면 크기 조절이 끝난 것으로 본다. */
const WHEEL_IDLE_MS = 400

const { platform, tree, updateState } = window.api
/** Linux는 창 모양을 잘라 클릭을 통과시키고, 나머지는 포인터 위치를 판정해 투과를 켜고 끈다. */
const usesShape = platform === 'linux'

/** 트리 위에서만 마우스를 받고 나머지는 뒤 창으로 통과시킨다. 드래그·메뉴·크기 입력도 여기서 Main에 전달한다. */
export function useTreeInteraction(
  elementRef: RefObject<HTMLElement | null>,
  state: WidgetState | null
): void {
  const maskRef = useRef<AlphaMask | null>(null)
  const shapeRef = useRef<{ width: number; rects: Box[] } | null>(null)
  const refreshRef = useRef<() => void>(() => {})

  // 상태를 받을 때마다 배열이 새로 만들어지므로 내용이 바뀔 때만 다시 그린다.
  const maskKey =
    state && JSON.stringify([state.theme, state.ornaments, usesShape ? state.width : null])
  useEffect(() => {
    if (!maskKey) return
    const [theme, ornaments, width] = JSON.parse(maskKey) as [
      WidgetState['theme'],
      WidgetState['ornaments'],
      number | null
    ]
    let current = true
    const prepare = async (): Promise<void> => {
      if (width === null) {
        const mask = await createHitMask(theme, ornaments)
        if (current) maskRef.current = mask
      } else {
        const rects = await createShape(theme, ornaments, { width, height: widgetHeight(width) })
        if (current) shapeRef.current = { width, rects }
      }
      if (current) refreshRef.current()
    }
    prepare().catch((error: unknown) => console.error('클릭 영역을 만들지 못했습니다.', error))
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
      // 모양을 만들지 못하면 창 전체가 입력을 받으므로 어디서나 조작할 수 있게 한다.
      if (usesShape) return !shapeRef.current || isInRects(shapeRef.current.rects, { x, y })
      const rect = elementRef.current?.getBoundingClientRect()
      if (!rect || !maskRef.current) return false
      return isOpaqueAt(maskRef.current, (x - rect.x) / rect.width, (y - rect.y) / rect.height)
    }
    const judge = (point: Point | null): void => {
      if (usesShape) return
      judged += 1
      // 끌거나 휠을 굴리는 동안에는 포인터가 잠시 트리를 벗어나도 계속 입력을 받는다.
      const next = dragging || wheelTimer !== undefined || (point !== null && isOnTree(point))
      if (next === interactive) return
      interactive = next
      tree.setInteractive(next)
    }
    /** 그림이나 창이 바뀌면 포인터가 그대로여도 클릭 영역을 다시 맞춘다. */
    const refresh = (): void => {
      if (usesShape) {
        // 휠을 굴리는 동안에는 Main이 창 전체를 열어 둔다. 끝나면 마지막 크기의 모양을 적용한다.
        const shape = shapeRef.current
        if (shape && wheelTimer === undefined) tree.setShape(shape.width, shape.rects)
        return
      }
      const before = judged
      void tree.getCursor().then((point) => {
        if (judged === before) judge(point)
      })
    }
    refreshRef.current = refresh

    const endWheel = (): void => {
      if (wheelTimer === undefined) return
      window.clearTimeout(wheelTimer)
      wheelTimer = undefined
      refresh()
    }
    const endDrag = (): void => {
      if (!dragging) return
      dragging = false
      tree.dragEnd()
      refresh()
    }
    const clientPoint = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY })

    const listeners = new AbortController()
    const { signal } = listeners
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
    window.addEventListener('resize', refresh, { signal })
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
    refresh()

    return () => {
      listeners.abort()
      window.clearTimeout(wheelTimer)
      endDrag()
      if (interactive) tree.setInteractive(false)
    }
  }, [elementRef])
}
