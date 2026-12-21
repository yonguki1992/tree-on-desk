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
  assert.deepEqual(open().checked, ['점등', '멀티컬러', '픽셀', '작게 (SM) 140px', '항상 위'])
  assert.deepEqual(
    open({
      lightMode: 'blink_random',
      lightColor: 'multicolor',
      theme: 'vector',
      snowfall: true,
      treeSnow: true,
      width: 560,
      alwaysOnTop: true,
      locked: true
    }).checked,
    ['무작위 점멸', '멀티컬러', '벡터', '눈 내리기', '트리에 눈 덮기', '크게 (LG) 560px', '항상 위', '위치 잠금']
  )
})

test('빠른 크기가 아닌 너비에서는 크기를 선택 표시하지 않고 현재 너비를 알린다', () => {
  const { flat, checked } = open({ width: 294 })
  assert.deepEqual(checked, ['점등', '멀티컬러', '픽셀', '항상 위'])
  assert.ok(flat.some((item) => item.label === '현재 너비 294px' && item.enabled === false))
  // radio 그룹은 선택이 없으면 Electron이 첫 항목을 고른다.
  assert.ok(flat.filter((item) => /\d+px$/.test(item.label ?? '')).every((i) => i.type !== 'radio'))
})

test('각 항목이 해당 상태만 바꾼다', () => {
  const { click } = open({ locked: true, lightColor: 'warm', alwaysOnTop: false })
  assert.deepEqual(click('전체 점멸'), { lightMode: 'blink_all' })
  assert.deepEqual(click('꺼짐'), { lightMode: 'off' })
  assert.deepEqual(click('멀티컬러'), { lightColor: 'multicolor' })
  assert.deepEqual(click('벡터'), { theme: 'vector' })
  assert.deepEqual(click('보통'), { width: 280 })
  assert.deepEqual(click('항상 위'), { alwaysOnTop: true })
  assert.deepEqual(click('위치 잠금'), { locked: false })
  assert.equal(click('트리 꾸미기'), 'editor')
  assert.equal(click('사용법'), 'onboarding')
  assert.equal(click('종료'), 'quit')
})

test('눈 효과는 각각 켜고 끄며 모두 켜기·끄기는 바꿀 것이 있을 때만 쓸 수 있다', () => {
  const enabled = (state: Partial<WidgetState>) => {
    const { flat } = open(state)
    const find = (label: string) => flat.find((item) => item.label === label)!.enabled !== false
    return [find('모두 켜기'), find('모두 끄기')]
  }
  assert.deepEqual(enabled({}), [true, false])
  assert.deepEqual(enabled({ snowfall: true }), [true, true])
  assert.deepEqual(enabled({ treeSnow: true }), [true, true])
  assert.deepEqual(enabled({ snowfall: true, treeSnow: true }), [false, true])

  assert.deepEqual(open({ treeSnow: true }).checked, [
    '점등',
    '멀티컬러',
    '픽셀',
    '트리에 눈 덮기',
    '작게 (SM) 140px',
    '항상 위'
  ])
  const off = open()
  assert.deepEqual(off.click('눈 내리기'), { snowfall: true })
  assert.deepEqual(off.click('트리에 눈 덮기'), { treeSnow: true })
  assert.deepEqual(off.click('모두 켜기'), { snowfall: true, treeSnow: true })
  const on = open({ snowfall: true, treeSnow: true })
  assert.deepEqual(on.click('눈 내리기'), { snowfall: false })
  assert.deepEqual(on.click('트리에 눈 덮기'), { treeSnow: false })
  assert.deepEqual(on.click('모두 끄기'), { snowfall: false, treeSnow: false })
})
