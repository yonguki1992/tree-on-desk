import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MenuItemConstructorOptions } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { DEFAULT_WIDGET_STATE } from '../shared/widgetState.ts'
import { type AutoLaunchItem, menuTemplate } from './menuTemplate.ts'

function open(
  state: Partial<WidgetState> = {},
  autoLaunch: AutoLaunchItem = { supported: true, enabled: false }
) {
  const calls: unknown[] = []
  const items = menuTemplate(
    { ...DEFAULT_WIDGET_STATE, ...state },
    {
      update: (patch) => calls.push(patch),
      openEditor: () => calls.push('editor'),
      openOnboarding: () => calls.push('onboarding'),
      setAutoLaunch: (enabled) => calls.push({ autoLaunch: enabled }),
      quit: () => calls.push('quit')
    },
    autoLaunch
  )
  const flat = items.flatMap((item) =>
    Array.isArray(item.submenu) ? (item.submenu as MenuItemConstructorOptions[]) : [item]
  )
  const click = (label: string): unknown => {
    const item = flat.find((candidate) => candidate.label?.startsWith(label))
    ;(item!.click as () => void)()
    return calls.at(-1)
  }
  return {
    flat,
    click,
    calls,
    checked: flat.filter((item) => item.checked).map((item) => item.label)
  }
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

test('시작 시 자동 실행은 위치 잠금 아래에서 OS 상태를 보여 주고 반대로 바꾼다', () => {
  const off = open()
  const labels = off.flat.map((item) => item.label)
  assert.equal(labels.indexOf('시작 시 자동 실행'), labels.indexOf('위치 잠금') + 1)
  assert.ok(!off.checked.includes('시작 시 자동 실행'))
  assert.deepEqual(off.click('시작 시 자동 실행'), { autoLaunch: true })
  const on = open({}, { supported: true, enabled: true })
  assert.ok(on.checked.includes('시작 시 자동 실행'))
  assert.deepEqual(on.click('시작 시 자동 실행'), { autoLaunch: false })
})

test('자동 실행을 쓸 수 없으면 항목을 비활성화하고 눌러도 바꾸지 않는다', () => {
  const { flat, click, calls, checked } = open({}, { supported: false, enabled: true })
  const item = flat.find((candidate) => candidate.label === '시작 시 자동 실행')!
  assert.equal(item.enabled, false)
  assert.ok(!checked.includes('시작 시 자동 실행'))
  click('시작 시 자동 실행')
  assert.deepEqual(calls, [])
})

test('자동 실행 상태를 읽지 못하면 체크하지 않고 확인 불가로 표시하며, 누르면 켜기를 요청해 다시 확인하게 한다', () => {
  const { flat, click, checked } = open({}, { supported: true, enabled: null })
  const item = flat.find((candidate) => candidate.label === '시작 시 자동 실행 (상태 확인 불가)')!
  assert.equal(item.enabled, true)
  assert.ok(!checked.includes(item.label))
  assert.deepEqual(click('시작 시 자동 실행 (상태 확인 불가)'), { autoLaunch: true })
})
