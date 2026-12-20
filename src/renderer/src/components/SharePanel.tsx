import { useState } from 'react'
import { unlessInterrupted } from '../../../shared/interruptible'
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

/** 클립보드를 쓸 수 없어도 입력란에서 직접 복사하고 붙여넣을 수 있다. */
export default function SharePanel({
  hidden,
  name,
  ornaments,
  onImport
}: Props): React.JSX.Element {
  const [text, setText] = useState('')
  const [message, messages] = usePanelMessage(hidden)
  const { show } = messages

  const refuse = (reason: string): void =>
    show({ text: `${reason} 지금 배치는 그대로입니다.`, failed: true })
  const importText = (source: string): void => {
    const parsed = parseSharedPreset(source)
    if (!parsed.ok) {
      refuse(parsed.reason)
      return
    }
    const preset = { ...parsed.value, name: trimPresetName(parsed.value.name) || '공유받은 트리' }
    onImport(preset)
    show({ text: `'${preset.name}'을(를) 불러왔습니다.`, failed: false })
  }
  const copy = async (): Promise<void> => {
    const shared = serializePreset({ id: crypto.randomUUID(), name, ornaments })
    if (!shared.ok) {
      show({ text: `공유할 수 없는 배치입니다. ${shared.reason}`, failed: true })
      return
    }
    setText(shared.value)
    const pending = messages.begin()
    try {
      await window.api.clipboard.writeText(shared.value)
      pending.show({ text: '지금 배치를 클립보드에 복사했습니다.', failed: false })
    } catch (error) {
      console.error('클립보드에 복사하지 못했습니다.', error)
      pending.show({ text: '클립보드를 쓸 수 없습니다. 아래 내용을 직접 복사해 주세요.', failed: true })
    }
  }
  const paste = async (): Promise<void> => {
    show(null)
    const pending = messages.begin()
    let result: { text: string | null } | null
    try {
      // 클립보드 응답이 늦는 동안 다른 조작을 했으면 그 결과를 덮지 않는다.
      result = await unlessInterrupted(
        window,
        window.api.clipboard.readText().then((pasted) => ({ text: pasted }))
      )
    } catch (error) {
      console.error('클립보드를 읽지 못했습니다.', error)
      pending.show({ text: '클립보드를 읽을 수 없습니다. 아래에 직접 붙여넣어 주세요.', failed: true })
      return
    }
    if (result === null) {
      // 그사이 새로 불러오거나 복사했으면 그 안내를 남기고, 탭을 떠났으면 아무것도 띄우지 않는다.
      if (pending.isLatest()) refuse('다른 조작을 해서 붙여넣기를 취소했습니다.')
    } else if (result.text === null) refuse(TOO_LARGE_REASON)
    else {
      setText(result.text)
      importText(result.text)
    }
  }
  /** 넘치는 입력은 일부만 잘라 받지 않고 통째로 거부한다. */
  const enter = (next: string): void => {
    if (isWithinShareLimit(next)) setText(next)
    else refuse(TOO_LARGE_REASON)
  }

  return (
    <section>
      <h2>공유</h2>
      <div className="preset-actions">
        <button type="button" title="지금 배치를 JSON으로 복사합니다." onClick={() => void copy()}>
          복사
        </button>
        <button
          type="button"
          title="클립보드의 JSON을 바로 불러옵니다."
          onClick={() => void paste()}
        >
          붙여넣기
        </button>
      </div>
      <PanelMessage message={message} />
      <textarea
        aria-label="공유 JSON"
        placeholder="받은 JSON을 여기에 붙여넣으세요."
        rows={4}
        spellCheck={false}
        value={text}
        onPaste={(event) => {
          // 입력란에 들어가기 전에 막아야 큰 내용을 화면에 그리지 않는다.
          if (isWithinShareLimit(event.clipboardData.getData('text'))) return
          event.preventDefault()
          refuse(TOO_LARGE_REASON)
        }}
        onChange={(event) => enter(event.target.value)}
      />
      <button type="button" disabled={text.trim() === ''} onClick={() => importText(text)}>
        입력한 JSON 불러오기
      </button>
    </section>
  )
}
