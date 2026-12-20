import { useEffect, useRef, useState } from 'react'
import {
  isSameLayout,
  placeOnTop,
  removeOrnament,
  withUniqueIds
} from '../../../shared/ornamentEdit'
import type { PlacedOrnament, WidgetState } from '../../../shared/types'
import OrnamentPalette from '../components/OrnamentPalette'
import TreeCanvas from '../components/TreeCanvas'
import { useOrnamentDrag } from './useOrnamentDrag'
import { useWidgetState } from './useWidgetState'

const HINT = '장식을 끌어다 놓으세요. 우클릭하거나 트리 밖으로 끌면 지워집니다.'

export default function EditorPage(): React.JSX.Element | null {
  const state = useWidgetState()
  useEffect(() => {
    document.title = '오꾸'
  }, [])
  return state && <Editor state={state} />
}

/** 편집 중인 배치는 이 창에만 두고, 적용할 때만 Main에 저장한다. */
function Editor({ state }: { state: WidgetState }): React.JSX.Element {
  const rootRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const savingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null)

  const saved = withUniqueIds(state.ornaments)
  /** null이면 저장된 배치를 그대로 보여 준다. */
  const [draft, setDraft] = useState<PlacedOrnament[] | null>(null)
  const ornaments = draft ?? saved
  const dirty = draft !== null && !isSameLayout(draft, saved)

  const edit = (next: PlacedOrnament[] | null): void => {
    setDraft(next)
    setNotice(null)
  }
  const { drag, cancel, isActive, grabNew, grabPlaced, rootHandlers } = useOrnamentDrag(
    rootRef,
    canvasRef,
    ({ placed, inside }) =>
      edit(
        inside ? placeOnTop(ornaments, placed) : removeOrnament(ornaments, placed.instanceId)
      )
  )

  useEffect(() => {
    if (!dirty) return
    // 막으면 Main이 확인창을 띄운다(src/main/windows.ts).
    const keepOpen = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener('beforeunload', keepOpen)
    return () => window.removeEventListener('beforeunload', keepOpen)
  }, [dirty])

  useEffect(() => {
    const onEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.repeat && !cancel()) window.close()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  })

  const apply = async (): Promise<void> => {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setNotice(null)
    try {
      // 저장된 배치는 Main이 모든 창에 알리는 상태로 받는다. 초안은 실패해도 그대로 둔다.
      await window.api.updateState({ ornaments })
      setNotice({ text: '트리에 적용했습니다.', failed: false })
    } catch (error) {
      console.error('배치를 적용하지 못했습니다.', error)
      setNotice({
        text: '저장하지 못했습니다. 꾸민 배치는 그대로 있으니 다시 적용해 주세요.',
        failed: true
      })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <main className="editor" ref={rootRef} {...rootHandlers}>
      <section className="editor-preview" data-drag={drag ? (drag.inside ? 'in' : 'out') : undefined}>
        <div>
          <TreeCanvas
            theme={state.theme}
            lightMode={state.lightMode}
            lightColor={state.lightColor}
            ornaments={drag ? placeOnTop(ornaments, drag.placed) : ornaments}
            canvasRef={canvasRef}
            onOrnamentPointerDown={grabPlaced}
            onOrnamentContextMenu={(event, { instanceId }) => {
              event.preventDefault()
              if (!isActive()) edit(removeOrnament(ornaments, instanceId))
            }}
          />
          <div className="editor-drop-area" />
        </div>
      </section>
      <aside>
        <h1>장식</h1>
        <OrnamentPalette theme={state.theme} onGrab={grabNew} />
      </aside>
      <footer>
        <p role="status" data-failed={notice?.failed}>
          {notice?.text ?? (dirty ? '아직 적용하지 않은 변경이 있습니다.' : HINT)}
        </p>
        <button
          type="button"
          disabled={drag !== null || ornaments.length === 0}
          onClick={() => edit([])}
        >
          전체 비우기
        </button>
        <button
          type="button"
          title="마지막으로 적용한 배치로 되돌립니다."
          disabled={drag !== null || !dirty}
          onClick={() => edit(null)}
        >
          되돌리기
        </button>
        <button
          type="button"
          className="primary"
          disabled={drag !== null || saving || !dirty}
          onClick={() => void apply()}
        >
          적용
        </button>
        <button type="button" onClick={() => window.close()}>
          닫기
        </button>
      </footer>
    </main>
  )
}
