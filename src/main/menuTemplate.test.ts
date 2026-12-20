import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MenuItemConstructorOptions } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { DEFAULT_WIDGET_STATE } from '../shared/widgetState.ts'
import { menuTemplate } from './menuTemplate.ts'

function open(state: Partial<WidgetState> = {}) {
  const calls: unknown[] = []
  const items = menuTemplate(
    { ...DEFAULT_WIDGET_STATE, ...state },
    {
      update: (patch) => calls.push(patch),
      openEditor: () => calls.push('editor'),
      openOnboarding: () => calls.push('onboarding'),
      quit: () => calls.push('quit')
    }
  )
  const flat = items.flatMap((item) =>
    Array.isArray(item.submenu) ? (item.submenu as MenuItemConstructorOptions[]) : [item]
  )
  const click = (label: string): unknown => {
    const item = flat.find((candidate) => candidate.label?.startsWith(label))
    ;(item!.click as () => void)()
    return calls.at(-1)
  }
  return { flat, click, checked: flat.filter((item) => item.checked).map((item) => item.label) }
}

test('현재 상태를 선택 표시로 보여 준다', () => {
  assert.deepEqual(open().checked, ['점등', '웜', '픽셀', '작게 (SM) 280px'])
  assert.deepEqual(
    open({
      lightMode: 'blink_random',
      lightColor: 'multicolor',
      theme: 'vector',
      width: 560,
      alwaysOnTop: true,
      locked: true
    }).checked,
    ['무작위 점멸', '멀티컬러', '벡터', '크게 (LG) 560px', '항상 위', '위치 잠금']
  )
})

test('빠른 크기가 아닌 너비에서는 크기를 선택 표시하지 않고 현재 너비를 알린다', () => {
  const { flat, checked } = open({ width: 294 })
  assert.deepEqual(checked, ['점등', '웜', '픽셀'])
  assert.ok(flat.some((item) => item.label === '현재 너비 294px' && item.enabled === false))
  // radio 그룹은 선택이 없으면 Electron이 첫 항목을 고른다.
  assert.ok(flat.filter((item) => /\d+px$/.test(item.label ?? '')).every((i) => i.type !== 'radio'))
})

test('각 항목이 해당 상태만 바꾼다', () => {
  const { click } = open({ locked: true })
  assert.deepEqual(click('전체 점멸'), { lightMode: 'blink_all' })
  assert.deepEqual(click('꺼짐'), { lightMode: 'off' })
  assert.deepEqual(click('멀티컬러'), { lightColor: 'multicolor' })
  assert.deepEqual(click('벡터'), { theme: 'vector' })
  assert.deepEqual(click('보통'), { width: 420 })
  assert.deepEqual(click('항상 위'), { alwaysOnTop: true })
  assert.deepEqual(click('위치 잠금'), { locked: false })
  assert.equal(click('트리 꾸미기'), 'editor')
  assert.equal(click('사용법'), 'onboarding')
  assert.equal(click('종료'), 'quit')
})
