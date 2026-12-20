import type { Clipboard } from 'electron'
import { isWithinShareLimit } from '../shared/presets.ts'

/** 공유 한도를 넘는 내용은 클립보드에 쓰지 않는다. */
export async function writeShareText(
  clipboard: Pick<Clipboard, 'writeText'>,
  text: unknown
): Promise<void> {
  if (typeof text !== 'string' || !isWithinShareLimit(text)) {
    throw new TypeError('복사할 수 없는 내용입니다.')
  }
  await clipboard.writeText(text)
}
