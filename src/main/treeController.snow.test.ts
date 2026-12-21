import assert from 'node:assert/strict'
import { test } from 'node:test'
import { logFailure } from './store.ts'
import { setup } from './treeController.fixture.ts'

// Linux 눈 내리기 창(위젯 창 위에 겹친 투명 창)의 수명주기와 동기화

test('Windows·macOS는 눈 내리기를 켜도 따로 창을 만들지 않는다', () => {
  for (const platform of ['win32', 'darwin']) {
    const { tree, snows } = setup({ snowfall: true }, platform)
    tree.update({ snowfall: false })
    tree.update({ snowfall: true })
    assert.equal(snows.length, 0)
  }
})

test('Linux는 눈 내리기를 켠 동안만 위젯 창 위에 같은 자리·크기의 눈 창을 둔다', () => {
  const { tree, win, snows, snow, bounds } = setup({}, 'linux')
  assert.equal(snows.length, 0)
  tree.update({ snowfall: true })
  assert.equal(snow().length, 1)
  assert.equal(snow()[0]!.parent, win)
  assert.deepEqual(snow()[0]!.getBounds(), bounds())
  // 다른 상태가 바뀌어도 새로 만들지 않는다.
  tree.update({ theme: 'vector', treeSnow: true })
  assert.equal(snows.length, 1)
  tree.update({ snowfall: false })
  assert.equal(snow().length, 0)
  tree.update({ snowfall: true })
  assert.deepEqual([snows.length, snow().length], [2, 1])
})

test('Linux 눈 창은 저장된 눈 내리기로 열리고 위젯 창이 닫히면 함께 닫힌다', () => {
  const { tree, snows, snow, close } = setup({ snowfall: true }, 'linux')
  assert.equal(snow().length, 1)
  close()
  assert.equal(snow().length, 0)
  // 위젯 없이 바뀐 상태는 창을 만들지 않는다.
  tree.update({ snowfall: false })
  tree.update({ snowfall: true })
  assert.equal(snows.length, 1)
  tree.open()
  assert.equal(snow().length, 1)
})

test('Linux 눈 창은 드래그 동안 숨고 요청을 받지 않다가 놓으면 새 자리에서 포커스 없이 다시 보인다', () => {
  const { tree, cursor, snow, bounds, moveByWm, onTop } = setup(
    { snowfall: true, alwaysOnTop: true },
    'linux'
  )
  const [overlay] = snow()
  overlay!.appear()
  overlay!.calls.length = 0
  tree.dragStart()
  cursor.x = 5
  tree.dragMove()
  assert.deepEqual(overlay!.calls, ['hide'])
  for (const [x, y] of [[40, -20], [120, 60]] as const) {
    Object.assign(cursor, { x, y })
    tree.dragMove()
  }
  // 드래그 중 창 관리자가 알린 이동에도 눈 창에 요청을 보내지 않는다.
  moveByWm({ ...bounds() })
  assert.deepEqual(overlay!.calls, ['hide'])
  assert.equal(overlay!.visible, false)
  tree.dragEnd()
  assert.deepEqual(overlay!.getBounds(), bounds())
  assert.deepEqual([overlay!.visible, overlay!.onTop, onTop()], [true, true, true])
  assert.equal(overlay!.calls.filter((call) => call === 'showInactive').length, 1)
  // 놓은 뒤에는 다시 따라간다.
  tree.stepWidth(5, false)
  assert.deepEqual(overlay!.getBounds(), { ...bounds(), width: 350, height: 450 })
})

test('Linux 눈 창은 움직이지 않은 클릭에 깜박이지 않는다', () => {
  const { tree, snow } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  overlay!.appear()
  overlay!.calls.length = 0
  tree.dragStart()
  tree.dragMove()
  // 누른 채 다른 설정이 바뀌어도 창을 옮기기 전이면 숨기지 않는다.
  tree.update({ lightColor: 'warm', theme: 'vector' })
  tree.dragEnd()
  assert.equal(overlay!.visible, true)
  assert.ok(!overlay!.calls.includes('hide'))
  assert.ok(!overlay!.calls.includes('showInactive'))
})

test('Linux 눈 창은 저장 실패 복구·잠금·제자리로 돌아온 드래그 뒤에도 확정된 자리에 다시 보인다', (t) => {
  t.mock.method(console, 'error', () => {})
  const { tree, cursor, snow, bounds, failSaving } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  overlay!.appear()
  const before = bounds()
  failSaving(true)
  tree.dragStart()
  cursor.x += 30
  tree.dragMove()
  assert.equal(overlay!.visible, false)
  logFailure(tree.dragEnd)
  assert.deepEqual([bounds(), overlay!.getBounds(), overlay!.visible], [before, before, true])
  failSaving(false)

  tree.dragStart()
  cursor.x += 30
  tree.dragMove()
  tree.update({ locked: true })
  assert.deepEqual([overlay!.getBounds(), overlay!.visible], [bounds(), true])
  assert.equal(bounds().x, before.x + 30)
  tree.update({ locked: false })

  tree.dragStart()
  cursor.x += 40
  tree.dragMove()
  cursor.x -= 40
  tree.dragMove()
  tree.dragEnd()
  assert.deepEqual([overlay!.getBounds(), overlay!.visible], [bounds(), true])
  // 바뀐 것이 없으면 다시 옮기거나 보이지 않는다.
  const count = overlay!.calls.length
  tree.update({ lightMode: 'off' })
  assert.ok(!overlay!.calls.slice(count).some((call) => call === 'setBounds' || call === 'showInactive'))
})

test('Linux 드래그 중에 눈을 끄거나 위젯이 닫히면 눈 창을 없애고, 켜면 놓은 뒤에 만든다', () => {
  const { tree, cursor, snows, snow, bounds, close } = setup({ snowfall: true }, 'linux')
  tree.dragStart()
  cursor.x = 20
  tree.dragMove()
  tree.update({ snowfall: false })
  assert.equal(snow().length, 0)
  tree.update({ snowfall: true })
  assert.equal(snows.length, 1)
  tree.dragEnd()
  assert.equal(snow().length, 1)
  assert.deepEqual(snow()[0]!.getBounds(), bounds())

  tree.dragStart()
  cursor.x = 60
  tree.dragMove()
  close()
  assert.equal(snow().length, 0)
})

test('Linux 눈 창은 창 관리자가 표시하며 옮긴 자리를 위젯 창에 다시 맞춘다', () => {
  const { snow, bounds } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  overlay!.bounds = { x: 0, y: 0, width: 280, height: 360 }
  overlay!.emit('show')
  assert.deepEqual(overlay!.getBounds(), bounds())
})

test('Linux 눈 창의 항상 위는 위젯 창과 같이 바뀌고 편집 창이 열린 동안 함께 풀린다', () => {
  const { tree, snow, onTop } = setup({ snowfall: true, alwaysOnTop: true }, 'linux')
  const [overlay] = snow()
  assert.deepEqual([onTop(), overlay!.onTop], [true, true])
  tree.setEditorOpen(true)
  assert.deepEqual([onTop(), overlay!.onTop], [false, false])
  tree.setEditorOpen(false)
  assert.deepEqual([onTop(), overlay!.onTop], [true, true])
  tree.update({ alwaysOnTop: false })
  assert.deepEqual([onTop(), overlay!.onTop], [false, false])
})

test('Linux 눈 창이 따로 닫혀도 다음 상태 반영 때 다시 만든다', () => {
  const { tree, snows, snow } = setup({ snowfall: true }, 'linux')
  snows[0]!.destroy()
  assert.equal(snow().length, 0)
  tree.update({ lightMode: 'off' })
  assert.deepEqual([snows.length, snow().length], [2, 1])
})

test('Linux 눈 창은 창 관리자가 위젯 창을 옮기거나 크기를 바꿔도 따라간다', () => {
  const { snow, moveByWm, bounds, changes } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  moveByWm({ x: 410, y: 310, width: 280, height: 360 })
  assert.deepEqual(overlay!.getBounds(), { x: 410, y: 310, width: 280, height: 360 })
  moveByWm({ ...bounds(), width: 352, height: 456 })
  assert.deepEqual(overlay!.getBounds(), bounds())
  // 창 관리자의 이동은 저장하지 않는다(드래그 끝에서만 저장).
  assert.equal(changes.length, 0)
})

test('Windows·macOS와 눈을 끈 Linux는 창 관리자의 이동에 눈 창을 만들지 않는다', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const { snows, moveByWm } = setup({}, platform)
    moveByWm({ x: 1, y: 2, width: 280, height: 360 })
    assert.equal(snows.length, 0)
  }
})

test('Linux 눈 창은 위젯 창이 표시된 뒤에 만든다', () => {
  const { tree, snows, snow, show, bounds } = setup({ snowfall: true }, 'linux', false)
  tree.update({ theme: 'vector' })
  assert.equal(snows.length, 0)
  show()
  assert.equal(snow().length, 1)
  assert.deepEqual(snow()[0]!.getBounds(), bounds())
})

test('Linux 눈 창이 포커스를 받으면 위젯 창에 돌려준다', () => {
  const { tree, snows, snow, focused, close } = setup({ snowfall: true }, 'linux')
  snow()[0]!.emit('focus')
  assert.equal(focused(), 1)
  // 이미 없앤 눈 창의 늦은 포커스나 위젯이 닫힌 뒤에는 아무 창도 앞으로 가져오지 않는다.
  tree.update({ snowfall: false })
  snows[0]!.emit('focus')
  tree.update({ snowfall: true })
  const [next] = snow()
  close()
  next!.emit('focus')
  assert.equal(focused(), 1)
})

test('Linux 눈 창의 첫 표시가 드래그 중에 늦게 도착하면 다시 숨기고, 놓으면 보인다', () => {
  const { tree, cursor, snow, bounds } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  tree.dragStart()
  cursor.x = 30
  tree.dragMove()
  // 아직 표시 전인 창에는 hide를 보내지 않는다.
  assert.ok(!overlay!.calls.includes('hide'))
  overlay!.appear()
  assert.equal(overlay!.visible, false)
  cursor.x = 60
  tree.dragMove()
  tree.dragEnd()
  assert.deepEqual([overlay!.visible, overlay!.getBounds()], [true, bounds()])
})

test('Linux 눈 창이 표시 전이면 드래그가 끝나도 앞당겨 보이지 않고 첫 표시를 기다린다', () => {
  const { tree, cursor, snow } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  tree.dragStart()
  cursor.x = 30
  tree.dragMove()
  tree.dragEnd()
  assert.ok(!overlay!.calls.includes('showInactive'))
  assert.equal(overlay!.visible, false)
  overlay!.appear()
  assert.equal(overlay!.visible, true)
})

test('Linux 드래그 동안 숨긴 눈 창이 따로 닫히면 숨김 기록도 버리고, 놓으면 새 창은 첫 표시를 기다린다', () => {
  const { tree, cursor, snows, snow } = setup({ snowfall: true }, 'linux')
  snows[0]!.appear()
  tree.dragStart()
  cursor.x = 30
  tree.dragMove()
  assert.equal(snows[0]!.visible, false)
  snows[0]!.destroy()
  tree.dragEnd()
  const [next] = snow()
  assert.equal(snows.length, 2)
  assert.ok(!next!.calls.includes('showInactive'))
  next!.appear()
  assert.equal(next!.visible, true)
})
