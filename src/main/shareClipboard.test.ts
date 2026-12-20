import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_SHARE_BYTES } from '../shared/presets.ts'
import { writeShareText } from './shareClipboard.ts'

const limit = 'a'.repeat(MAX_SHARE_BYTES)
/** 글자 수는 한도 안이지만 UTF-8로는 넘는다. */
const korean = '가'.repeat(MAX_SHARE_BYTES / 2)

test('문자열이 아니거나 한도를 넘는 내용은 클립보드에 쓰지 않는다', async () => {
  const written: string[] = []
  const clipboard = { writeText: async (text: string) => void written.push(text) }
  for (const text of [null, 1, {}, `${limit}a`, korean]) {
    await assert.rejects(writeShareText(clipboard, text), TypeError)
  }
  assert.deepEqual(written, [])
  await writeShareText(clipboard, limit)
  assert.deepEqual(written, [limit])
})
