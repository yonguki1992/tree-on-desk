import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWheelStepper, widthShortcut } from './widthInput.ts'

test('휠은 한 칸마다 한 단계씩, 여러 칸이 한 번에 와도 빠뜨리지 않는다', () => {
  const step = createWheelStepper()
  assert.deepEqual([step(120), step(-120), step(360), step(-240)], [1, -1, 3, -2])
})

test('트랙패드의 작은 값은 한 칸이 찰 때까지 모으고 방향이 바뀌면 버린다', () => {
  const step = createWheelStepper()
  assert.equal(
    Array.from({ length: 12 }, () => step(30)).reduce((sum, steps) => sum + steps, 0),
    3
  )
  step(90)
  assert.ok(step(-30) === 0)
  assert.equal(step(-90), -1)
  assert.ok(step(0) === 0)
})

test('유한하지 않은 휠 값은 무시하고 이후 입력을 정상 처리한다', () => {
  const step = createWheelStepper()
  for (const value of [undefined as unknown as number, Number.NaN, Infinity]) {
    assert.equal(step(value), 0)
  }
  assert.equal(step(120), 1)
})

test('크기 단축키는 Ctrl과 함께 쓰고 macOS에서는 Cmd도 받는다', () => {
  const press = (key: string, rest = {}) => ({
    key,
    code: '',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    ...rest
  })
  for (const key of ['+', '=']) assert.equal(widthShortcut(press(key), 'win32'), 1)
  for (const key of ['-', '_']) assert.equal(widthShortcut(press(key), 'win32'), -1)
  assert.equal(widthShortcut(press('0'), 'win32'), 'reset')
  assert.equal(widthShortcut(press('Process', { code: 'Equal' }), 'win32'), 1)
  assert.equal(widthShortcut(press('a'), 'win32'), null)
  assert.equal(widthShortcut(press('+', { altKey: true }), 'win32'), null)
  const command = { ctrlKey: false, metaKey: true }
  assert.equal(widthShortcut(press('-', command), 'darwin'), -1)
  assert.equal(widthShortcut(press('-', command), 'win32'), null)
})
