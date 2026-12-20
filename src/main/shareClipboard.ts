import type { Clipboard } from 'electron'
import { isWithinShareLimit } from '../shared/presets.ts'

/** 공유 한도를 넘는 내용은 편집 창으로 보내지 않고 null을 돌려준다. */
export async function readShareText(clipboard: Pick<Clipboard, 'readText'>): Promise<string | null> {
  const text = await clipboard.readText()
  return isWithinShareLimit(text) ? text : null
}

export async function writeShareText(
  clipboard: Pick<Clipboard, 'writeText'>,
  text: unknown
): Promise<void> {
  if (typeof text !== 'string' || !isWithinShareLimit(text)) {
    throw new TypeError('복사할 수 없는 내용입니다.')
  }
  await clipboard.writeText(text)
}
