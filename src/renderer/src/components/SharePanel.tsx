import { useState } from 'react'
import {
  MAX_SHARE_BYTES,
  parseSharedPreset,
  serializePreset,
  trimPresetName
} from '../../../shared/presets'
import type { PlacedOrnament, TreePreset } from '../../../shared/types'
import PanelMessage, { type Message } from './PanelMessage'

interface Props {
  name: string
  ornaments: PlacedOrnament[]
  onImport: (preset: TreePreset) => void
}

/** 클립보드를 쓸 수 없어도 입력란에서 직접 복사하고 붙여넣을 수 있다. */
export default function SharePanel({ name, ornaments, onImport }: Props): React.JSX.Element {
  const [text, setText] = useState('')
  const [message, setMessage] = useState<Message | null>(null)

  const importText = (source: string): void => {
    const parsed = parseSharedPreset(source)
    if (!parsed.ok) {
      setMessage({ text: `${parsed.reason} 지금 배치는 그대로입니다.`, failed: true })
      return
    }
    const preset = { ...parsed.value, name: trimPresetName(parsed.value.name) || '공유받은 트리' }
    onImport(preset)
    setMessage({ text: `'${preset.name}'을(를) 불러왔습니다.`, failed: false })
  }
  const copy = async (): Promise<void> => {
    const shared = serializePreset({ id: crypto.randomUUID(), name, ornaments })
    if (!shared.ok) {
      setMessage({ text: `공유할 수 없는 배치입니다. ${shared.reason}`, failed: true })
      return
    }
    setText(shared.value)
    try {
      await window.api.clipboard.writeText(shared.value)
      setMessage({ text: '지금 배치를 클립보드에 복사했습니다.', failed: false })
    } catch (error) {
      console.error('클립보드에 복사하지 못했습니다.', error)
      setMessage({ text: '클립보드를 쓸 수 없습니다. 아래 내용을 직접 복사해 주세요.', failed: true })
    }
  }
  const paste = async (): Promise<void> => {
    let pasted: string
    try {
      pasted = await window.api.clipboard.readText()
    } catch (error) {
      console.error('클립보드를 읽지 못했습니다.', error)
      setMessage({ text: '클립보드를 읽을 수 없습니다. 아래에 직접 붙여넣어 주세요.', failed: true })
      return
    }
    // 아주 긴 내용을 입력란에 넣으면 화면이 멈출 수 있다. 어차피 거부되므로 넣지 않는다.
    if (pasted.length <= MAX_SHARE_BYTES) setText(pasted)
    importText(pasted)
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
        onChange={(event) => setText(event.target.value)}
      />
      <button type="button" disabled={text.trim() === ''} onClick={() => importText(text)}>
        입력한 JSON 불러오기
      </button>
    </section>
  )
}
