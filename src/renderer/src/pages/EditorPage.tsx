import { useEffect, useReducer, useRef, useState } from 'react'
import {
  currentLayout,
  draftNotice,
  draftReducer,
  initDraft,
  isDirty
} from '../../../shared/ornamentDraft'
import { placeOnTop, removeOrnament } from '../../../shared/ornamentEdit'
import type { PlacedOrnament, WidgetState } from '../../../shared/types'
import OrnamentPalette from '../components/OrnamentPalette'
import PresetPanel from '../components/PresetPanel'
import ShareButton from '../components/ShareButton'
import TreeCanvas from '../components/TreeCanvas'
import { useOrnamentDrag } from './useOrnamentDrag'
import { useWidgetState } from './useWidgetState'

const NOTICES = {
  idle: '장식을 끌어다 놓으세요. 우클릭하거나 트리 밖으로 끌면 지워집니다.',
  dirty: '아직 적용하지 않은 변경이 있습니다.',
  applied: '트리에 적용했습니다.',
  failed: '저장하지 못했습니다. 꾸민 배치는 그대로 있으니 다시 적용해 주세요.'
}

const TABS = [
  ['ornaments', '장식'],
  ['presets', '프리셋 · 공유']
] as const

const isTextField = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement

export default function EditorPage(): React.JSX.Element | null {
  const state = useWidgetState()
  useEffect(() => {
    document.title = '트리 꾸미기'
  }, [])
  return state && <Editor state={state} />
}

/** 편집 중인 배치는 이 창에만 두고, 적용할 때만 Main에 저장한다. */
function Editor({ state }: { state: WidgetState }): React.JSX.Element {
  const rootRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const savingRef = useRef(false)
  const [editing, dispatch] = useReducer(draftReducer, state.ornaments, initDraft)
  // effect로 늦추면 적용 직후 이전 배치가 한 번 보일 수 있어 그리기 전에 맞춘다.
  if (editing.source !== state.ornaments) dispatch({ type: 'saved', ornaments: state.ornaments })
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('ornaments')
  const [presetName, setPresetName] = useState('')
  /** 마지막으로 불러오거나 저장한 프리셋 이름. 이름을 입력하지 않고 공유할 때 쓴다. */
  const [presetTitle, setPresetTitle] = useState('나의 트리')
  const ornaments = currentLayout(editing)
  const dirty = isDirty(editing)
  const saving = editing.submitted !== null
  const notice = draftNotice(editing)

  const edit = (next: PlacedOrnament[]): void => dispatch({ type: 'edit', ornaments: next })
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
      // 한글 조합을 취소하는 ESC는 입력기가 쓴다.
      if (event.key !== 'Escape' || event.repeat || event.isComposing || cancel()) return
      // 입력 중에는 창을 닫지 않고 입력란에서만 나온다.
      if (isTextField(document.activeElement)) document.activeElement.blur()
      else window.close()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  })

  const apply = async (): Promise<void> => {
    if (savingRef.current) return
    savingRef.current = true
    dispatch({ type: 'submit' })
    try {
      // 저장된 배치는 Main이 모든 창에 알리는 상태로 받는다.
      await window.api.updateState({ ornaments })
      dispatch({ type: 'applied' })
    } catch (error) {
      console.error('배치를 적용하지 못했습니다.', error)
      dispatch({ type: 'failed' })
    } finally {
      savingRef.current = false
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
            snowfall={state.snowfall}
            treeSnow={state.treeSnow}
            canvasRef={canvasRef}
            draggingId={drag?.placed.instanceId}
            onOrnamentPointerDown={grabPlaced}
            onOrnamentContextMenu={(event, { instanceId }) => {
              event.preventDefault()
              if (!isActive()) edit(removeOrnament(ornaments, instanceId))
            }}
          />
          <div className="editor-drop-area" />
        </div>
        <ShareButton
          name={presetName.trim() || presetTitle}
          ornaments={ornaments}
          disabled={drag !== null}
        />
      </section>
      <aside>
        <div className="editor-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <OrnamentPalette hidden={tab !== 'ornaments'} theme={state.theme} onGrab={grabNew} />
        <PresetPanel
          hidden={tab !== 'presets'}
          customPresets={state.customPresets}
          ornaments={ornaments}
          name={presetName}
          onNameChange={setPresetName}
          onTitleChange={setPresetTitle}
          onLoad={edit}
        />
      </aside>
      <footer>
        <p role="status" data-failed={notice === 'failed'}>
          {NOTICES[notice]}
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
          disabled={drag !== null || saving || !dirty}
          onClick={() => dispatch({ type: 'revert' })}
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
