import { useState } from 'react'
import {
  isWithinShareLimit,
  parseSharedPreset,
  TOO_LARGE_REASON,
  trimPresetName
} from '../../../shared/presets'
import type { TreePreset } from '../../../shared/types'
import PanelMessage from './PanelMessage'
import { usePanelMessage } from './usePanelMessage'

interface Props {
  hidden: boolean
  onImport: (preset: TreePreset) => void
}

/** 공유받은 JSON을 입력해 불러온다. 내보내기는 미리보기의 ShareButton이 맡는다. */
export default function SharePanel({ hidden, onImport }: Props): React.JSX.Element {
  const [received, setReceived] = useState('')
  const [message, messages] = usePanelMessage(hidden)

  const refuse = (reason: string): void =>
    messages.show({ text: `${reason} 지금 배치는 그대로입니다.`, failed: true })
  const importReceived = (): void => {
    const parsed = parseSharedPreset(received)
    if (!parsed.ok) {
      refuse(parsed.reason)
      return
    }
    const preset = { ...parsed.value, name: trimPresetName(parsed.value.name) || '공유받은 트리' }
    onImport(preset)
    messages.show({ text: `'${preset.name}'을(를) 불러왔습니다.`, failed: false })
  }
  /** 넘치는 입력은 일부만 잘라 받지 않고 통째로 거부한다. */
  const enter = (next: string): void => {
    if (isWithinShareLimit(next)) setReceived(next)
    else refuse(TOO_LARGE_REASON)
  }

  return (
    <section>
      <h2>프리셋 불러오기</h2>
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
      <PanelMessage message={message} />
    </section>
  )
}
