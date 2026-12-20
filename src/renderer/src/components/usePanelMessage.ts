import { useLayoutEffect, useState } from 'react'
import { createMessageSlot, type MessageSlot } from '../../../shared/messageSlot'
import type { Message } from './PanelMessage'

/** 탭을 떠나면(hidden) 지워지는 안내. 떠나기 전에 시작한 요청이나 더 오래된 요청의 늦은 안내도 남지 않는다. */
export function usePanelMessage(hidden: boolean): [Message | null, MessageSlot<Message>] {
  const [message, setMessage] = useState<Message | null>(null)
  const [slot] = useState(() => createMessageSlot<Message>(setMessage))
  useLayoutEffect(() => {
    if (hidden) slot.show(null)
  }, [hidden, slot])
  return [message, slot]
}
