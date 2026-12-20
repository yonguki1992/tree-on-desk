import { useEffect, useLayoutEffect, useRef } from 'react'
import { isSameLayout } from '../../../shared/ornamentEdit'
import { serializePreset } from '../../../shared/presets'
import type { PlacedOrnament } from '../../../shared/types'
import PanelMessage from './PanelMessage'
import { usePanelMessage } from './usePanelMessage'
import './share.css'

/** 다른 조작이 없어도 안내를 이만큼만 띄운다. */
const MESSAGE_MS = 3000

interface Props {
  name: string
  ornaments: PlacedOrnament[]
  disabled: boolean
}

/** 지금 배치를 공유 JSON으로 클립보드에 복사한다. 안내는 미리보기 위에 겹쳐 띄워 다른 조작을 밀지 않는다. */
export default function ShareButton({ name, ornaments, disabled }: Props): React.JSX.Element {
  const [message, messages] = usePanelMessage()
  const targetRef = useRef({ name, ornaments })

  // 배치나 이름이 바뀌면 이전 안내를 지우고 기다리던 복사의 안내도 버린다.
  useLayoutEffect(() => {
    const previous = targetRef.current
    targetRef.current = { name, ornaments }
    if (previous.name === name && isSameLayout(previous.ornaments, ornaments)) return
    messages.show(null)
  }, [name, ornaments, messages])

  // 창에서 다른 조작을 하면 안내를 지우고 기다리던 복사의 안내도 버린다. 복사 자체는 끝까지 한다.
  // 공유 버튼을 누를 때도 먼저 지우고, 이어지는 onClick이 새 복사를 시작한다.
  useEffect(() => {
    const clear = (): void => messages.show(null)
    const types = ['pointerdown', 'keydown', 'click']
    for (const type of types) window.addEventListener(type, clear, true)
    return () => {
      for (const type of types) window.removeEventListener(type, clear, true)
    }
  }, [messages])

  // 안내가 바뀌거나 지워지면 타이머도 정리해 이전 타이머가 새 안내를 일찍 지우지 않게 한다.
  useEffect(() => {
    if (message === null) return
    const timer = setTimeout(() => messages.show(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message, messages])

  const copy = async (): Promise<void> => {
    const shared = serializePreset({ id: crypto.randomUUID(), name, ornaments })
    if (!shared.ok) {
      messages.show({ text: `공유할 수 없는 배치입니다. ${shared.reason}`, failed: true })
      return
    }
    messages.show(null)
    const pending = messages.begin()
    try {
      await window.api.clipboard.writeText(shared.value)
      pending.show({ text: '클립보드에 복사했습니다.', failed: false })
    } catch (error) {
      console.error('클립보드에 복사하지 못했습니다.', error)
      pending.show({ text: '복사하지 못했습니다. 다시 시도해 주세요.', failed: true })
    }
  }

  return (
    <div className="share">
      <button
        type="button"
        aria-label="현재 배치 공유"
        title="현재 배치를 JSON으로 복사합니다."
        disabled={disabled}
        onClick={() => void copy()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
        </svg>
      </button>
      <PanelMessage message={message} />
    </div>
  )
}
