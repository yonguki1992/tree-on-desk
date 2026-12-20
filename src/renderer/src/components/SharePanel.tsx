import { useLayoutEffect, useRef, useState } from 'react'
import { isSameLayout } from '../../../shared/ornamentEdit'
import {
  isWithinShareLimit,
  parseSharedPreset,
  serializePreset,
  TOO_LARGE_REASON,
  trimPresetName
} from '../../../shared/presets'
import type { PlacedOrnament, TreePreset } from '../../../shared/types'
import PanelMessage from './PanelMessage'
import { usePanelMessage } from './usePanelMessage'

interface Props {
  hidden: boolean
  name: string
  ornaments: PlacedOrnament[]
  onImport: (preset: TreePreset) => void
}

/**
 * 받은 JSON 불러오기와 지금 배치 내보내기. 입력란과 안내를 서로 나눠 쓴다.
 * 복사 결과는 늦게 나타나므로 내보내기를 맨 아래에 둬 누르던 불러오기 버튼이 밀리지 않게 한다.
 */
export default function SharePanel({
  hidden,
  name,
  ornaments,
  onImport
}: Props): React.JSX.Element {
  const [received, setReceived] = useState('')
  /** 복사 버튼을 눌렀을 때만 보여 주는 JSON. 클립보드를 쓸 수 없으면 여기서 직접 복사한다. */
  const [exported, setExported] = useState<string | null>(null)
  const [importMessage, importMessages] = usePanelMessage(hidden)
  const [exportMessage, exportMessages] = usePanelMessage(hidden)
  const targetRef = useRef({ name, ornaments })
  const resultRef = useRef<HTMLDivElement>(null)

  // 탭을 떠나면 내보낸 JSON을 감춘다. 받은 JSON 입력란은 남겨 둔다.
  useLayoutEffect(() => {
    if (hidden) setExported(null)
  }, [hidden])

  // 배치나 이름이 바뀌면 이전 JSON과 안내를 지우고 기다리던 복사 결과도 버린다.
  useLayoutEffect(() => {
    const previous = targetRef.current
    targetRef.current = { name, ornaments }
    if (previous.name === name && isSameLayout(previous.ornaments, ornaments)) return
    setExported(null)
    exportMessages.show(null)
  }, [name, ornaments, exportMessages])

  // 작은 창에서도 누른 직후에 결과가 보이게 한다. 늦게 온 안내로는 스크롤하지 않는다.
  useLayoutEffect(() => {
    if (exported !== null) resultRef.current?.scrollIntoView({ block: 'nearest' })
  }, [exported])

  const refuse = (reason: string): void =>
    importMessages.show({ text: `${reason} 지금 배치는 그대로입니다.`, failed: true })
  const importReceived = (): void => {
    const parsed = parseSharedPreset(received)
    if (!parsed.ok) {
      refuse(parsed.reason)
      return
    }
    const preset = { ...parsed.value, name: trimPresetName(parsed.value.name) || '공유받은 트리' }
    onImport(preset)
    importMessages.show({ text: `'${preset.name}'을(를) 불러왔습니다.`, failed: false })
  }
  /** 넘치는 입력은 일부만 잘라 받지 않고 통째로 거부한다. */
  const enter = (next: string): void => {
    if (isWithinShareLimit(next)) setReceived(next)
    else refuse(TOO_LARGE_REASON)
  }
  const copy = async (): Promise<void> => {
    const shared = serializePreset({ id: crypto.randomUUID(), name, ornaments })
    if (!shared.ok) {
      setExported(null)
      exportMessages.show({ text: `공유할 수 없는 배치입니다. ${shared.reason}`, failed: true })
      return
    }
    setExported(shared.value)
    exportMessages.show(null)
    const pending = exportMessages.begin()
    try {
      await window.api.clipboard.writeText(shared.value)
      pending.show({ text: '지금 배치를 클립보드에 복사했습니다.', failed: false })
    } catch (error) {
      console.error('클립보드에 복사하지 못했습니다.', error)
      pending.show({ text: '클립보드를 쓸 수 없습니다. 위 내용을 직접 복사해 주세요.', failed: true })
    }
  }

  return (
    <>
      <section>
        <h2>공유받은 프리셋 불러오기</h2>
        <textarea
          aria-label="받은 JSON 입력"
          placeholder="받은 JSON을 여기에 붙여넣으세요."
          rows={4}
          spellCheck={false}
          value={received}
          onPaste={(event) => {
            // 입력란에 들어가기 전에 막아야 큰 내용을 화면에 그리지 않는다.
            if (isWithinShareLimit(event.clipboardData.getData('text'))) return
            event.preventDefault()
            refuse(TOO_LARGE_REASON)
          }}
          onChange={(event) => enter(event.target.value)}
        />
        <button type="button" disabled={received.trim() === ''} onClick={importReceived}>
          입력한 프리셋 불러오기
        </button>
        <PanelMessage message={importMessage} />
      </section>
      <section>
        <h2>지금 배치 내보내기</h2>
        <button
          type="button"
          title="지금 배치를 JSON으로 복사합니다."
          onClick={() => void copy()}
        >
          현재 배치 복사
        </button>
        <div className="share-result" data-open={exported !== null} ref={resultRef}>
          {exported !== null && (
            <textarea aria-label="내보낸 JSON" rows={4} spellCheck={false} readOnly value={exported} />
          )}
          <PanelMessage message={exportMessage} />
        </div>
      </section>
    </>
  )
}
