import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LaunchItems, LoginItemSettings, Settings } from 'electron'
import {
  AUTO_LAUNCH_NAME,
  type AutoLaunch,
  type AutoLaunchNotice,
  autoLaunchNotice,
  createAutoLaunch,
  type LoginItems,
  readAutoLaunch,
  toggleAutoLaunch,
  watchAutoLaunch
} from './autoLaunch.ts'

const EXE = 'C:\\Users\\용욱\\Downloads\\tree-on-desk-0.2.1-win-x64.exe'
const base = { homedir: '/nonexistent', userData: '/nonexistent/tree-on-desk' }

/**
 * Electron 45의 Windows 로그인 항목: 켜면 HKCU Run 값을 쓰고 작업 관리자의 사용 안 함 표시(StartupApproved)를 지운다.
 * blocked면 그룹 정책 등으로 바뀌지 않는다.
 */
function fakeWindows(blocked = false) {
  const items: LaunchItems[] = []
  let writes = 0
  const app = {
    getLoginItemSettings: () => ({ launchItems: items.map((item) => ({ ...item })) }) as LoginItemSettings,
    setLoginItemSettings: ({ openAtLogin, path, name }: Settings) => {
      writes += 1
      if (blocked) return
      const index = items.findIndex((item) => item.name === name && item.scope === 'user')
      if (index >= 0) items.splice(index, 1)
      if (openAtLogin) items.push({ name: name!, path: path!, args: [], scope: 'user', enabled: true })
    }
  }
  return { app: app as unknown as LoginItems, items, writes: () => writes }
}

const windowsAutoLaunch = (app: LoginItems): AutoLaunch =>
  createAutoLaunch({ ...base, platform: 'win32', isPackaged: true, env: { PORTABLE_EXECUTABLE_FILE: EXE }, app })

/** macOS 로그인 항목. approval이면 켤 때 사용자 승인을 기다린다. */
function fakeMac(approval = false) {
  let status: LoginItemSettings['status'] | undefined = 'not-registered'
  let openAtLogin = false
  const app = {
    getLoginItemSettings: () => ({ status, openAtLogin }) as LoginItemSettings,
    setLoginItemSettings: (settings: Settings) => {
      openAtLogin = settings.openAtLogin === true
      status = openAtLogin ? (approval ? 'requires-approval' : 'enabled') : 'not-registered'
    }
  }
  return {
    app: app as unknown as LoginItems,
    /** 사용자가 시스템 설정에서 허용했다. */
    approve: () => (status = 'enabled'),
    /** status가 없는 이전 macOS */
    dropStatus: () => (status = undefined)
  }
}

const noLoginItems = {
  getLoginItemSettings: () => assert.fail('로그인 항목을 읽지 않아야 한다'),
  setLoginItemSettings: () => assert.fail('로그인 항목을 바꾸지 않아야 한다')
} as unknown as LoginItems

function notices() {
  const seen: AutoLaunchNotice[] = []
  return { seen, notify: (notice: AutoLaunchNotice) => seen.push(notice) }
}

test('개발 중이거나 실행 경로를 알 수 없으면 지원하지 않고 OS 설정을 건드리지 않는다', () => {
  const cases: { platform: string; isPackaged: boolean; env: Record<string, string> }[] = [
    { platform: 'win32', isPackaged: false, env: { PORTABLE_EXECUTABLE_FILE: EXE } },
    { platform: 'darwin', isPackaged: false, env: {} },
    { platform: 'linux', isPackaged: false, env: { APPIMAGE: '/a/b.AppImage' } },
    { platform: 'win32', isPackaged: true, env: {} },
    { platform: 'linux', isPackaged: true, env: {} },
    { platform: 'freebsd', isPackaged: true, env: {} }
  ]
  for (const options of cases) {
    const autoLaunch = createAutoLaunch({ ...options, ...base, app: noLoginItems })
    assert.equal(autoLaunch.supported, false, JSON.stringify(options))
    assert.throws(() => autoLaunch.setEnabled(true))
    assert.deepEqual(readAutoLaunch(autoLaunch), { supported: false, enabled: false })
    const { seen, notify } = notices()
    toggleAutoLaunch(autoLaunch, true, notify)
    assert.deepEqual(seen, [])
    assert.equal(watchAutoLaunch(autoLaunch, () => false, () => assert.fail('감시하지 않아야 한다'))(), undefined)
  }
})

test('Windows 포터블은 받은 exe 경로를 정해진 이름으로 현재 사용자에 등록하고 해제한다', () => {
  const { app, items } = fakeWindows()
  const autoLaunch = windowsAutoLaunch(app)
  assert.equal(autoLaunch.supported, true)
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.deepEqual(items, [{ name: AUTO_LAUNCH_NAME, path: EXE, args: [], scope: 'user', enabled: true }])
  // 레지스트리는 경로의 대소문자·구분자를 다르게 돌려줄 수 있다.
  items[0]!.path = EXE.toUpperCase().replaceAll('\\', '/')
  assert.equal(autoLaunch.isEnabled(), true)
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  assert.deepEqual(items, [])
})

test('Windows 작업 관리자에서 끈 항목은 꺼짐으로 보이고, 메뉴에서 켜면 다시 켜지며, 정책이 막으면 실패를 알린다', () => {
  const { app, items } = fakeWindows()
  const autoLaunch = windowsAutoLaunch(app)
  autoLaunch.setEnabled(true)
  items[0]!.enabled = false
  assert.deepEqual(readAutoLaunch(autoLaunch), { supported: true, enabled: false })
  const reenabled = notices()
  toggleAutoLaunch(autoLaunch, true, reenabled.notify)
  assert.deepEqual(reenabled.seen, [])
  assert.equal(autoLaunch.isEnabled(), true)

  const blocked = fakeWindows(true)
  const policy = notices()
  toggleAutoLaunch(windowsAutoLaunch(blocked.app), true, policy.notify)
  assert.deepEqual(policy.seen, ['failed'])
  assert.equal(blocked.writes(), 1)
})

test('Windows는 다른 이름·경로·인자나 시스템 범위 항목을 이 앱의 등록으로 보지 않는다', () => {
  const { app, items } = fakeWindows()
  const autoLaunch = windowsAutoLaunch(app)
  const mine: LaunchItems = { name: AUTO_LAUNCH_NAME, path: EXE, args: [], scope: 'user', enabled: true }
  for (const other of [
    { ...mine, name: 'Other App' },
    { ...mine, path: 'D:\\old\\tree.exe' },
    { ...mine, args: ['--hidden'] },
    { ...mine, scope: 'machine' as const }
  ]) {
    items.splice(0, items.length, other)
    assert.equal(autoLaunch.isEnabled(), false, JSON.stringify(other))
  }
})

test('macOS는 앱을 로그인 항목으로 켜고 끄며, 승인이 필요하면 알리고 허용 뒤에는 켜짐으로 읽는다', () => {
  const mac = fakeMac()
  const autoLaunch = createAutoLaunch({ ...base, platform: 'darwin', isPackaged: true, env: {}, app: mac.app })
  assert.equal(autoLaunch.supported, true)
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  autoLaunch.setEnabled(true)
  mac.dropStatus()
  assert.equal(autoLaunch.isEnabled(), true)

  const waiting = fakeMac(true)
  const pending = createAutoLaunch({ ...base, platform: 'darwin', isPackaged: true, env: {}, app: waiting.app })
  const { seen, notify } = notices()
  toggleAutoLaunch(pending, true, notify)
  assert.deepEqual(seen, ['needsApproval'])
  assert.equal(pending.isEnabled(), false)
  waiting.approve()
  assert.equal(pending.isEnabled(), true)
})

/** 상태를 직접 정하는 대역. 켜기 쓰기는 늘 실패한다. */
function fakeAutoLaunch(initial: boolean | Error) {
  let state = initial
  const writes: boolean[] = []
  const autoLaunch: AutoLaunch = {
    supported: true,
    isEnabled: () => {
      if (state instanceof Error) throw state
      return state
    },
    setEnabled: (enabled) => {
      writes.push(enabled)
      if (enabled) throw new Error('쓰기 실패')
      state = enabled
      return { enabled, needsApproval: false }
    }
  }
  return { autoLaunch, writes, set: (next: boolean | Error) => (state = next) }
}

test('메뉴 토글은 바꾸기 전에 다시 읽어, 이미 원하는 상태면 쓰지 않고 읽지 못하면 바꾸지 않는다', (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const stale = fakeAutoLaunch(false)
  const quiet = notices()
  // 체크가 남은 오래된 메뉴에서 끄기를 눌렀지만 이미 꺼져 있다.
  toggleAutoLaunch(stale.autoLaunch, false, quiet.notify)
  assert.deepEqual(stale.writes, [])
  assert.deepEqual(quiet.seen, [])

  const unreadable = fakeAutoLaunch(new Error('EACCES'))
  assert.deepEqual(readAutoLaunch(unreadable.autoLaunch), { supported: true, enabled: null })
  const blocked = notices()
  toggleAutoLaunch(unreadable.autoLaunch, true, blocked.notify)
  assert.deepEqual(unreadable.writes, [])
  assert.deepEqual(blocked.seen, ['unreadable'])

  const failing = fakeAutoLaunch(false)
  const failed = notices()
  toggleAutoLaunch(failing.autoLaunch, true, failed.notify)
  assert.deepEqual(failing.writes, [true])
  assert.deepEqual(failed.seen, ['failed'])
  assert.ok(log.mock.callCount() >= 2)
})

test('실패 안내는 OS마다 확인할 곳을 알려 주고 다른 OS의 안내를 섞지 않는다', () => {
  assert.match(autoLaunchNotice('failed', 'win32').detail, /작업 관리자/)
  assert.match(autoLaunchNotice('failed', 'darwin').detail, /로그인 항목/)
  const linux = autoLaunchNotice('failed', 'linux').detail
  assert.match(linux, /AppImage/)
  assert.doesNotMatch(linux, /작업 관리자|로그인 항목/)
  assert.match(autoLaunchNotice('unreadable', 'linux').message, /확인할 수 없어/)
  assert.match(autoLaunchNotice('needsApproval', 'darwin').detail, /로그인 항목에서 Tree on Desk를 허용/)
})

test('주기 확인은 트레이에 표시된 값과 비교해, 조회 사이에 앱과 OS에서 번갈아 바뀌어도 어긋난 채 남지 않는다', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  t.mock.method(console, 'error', () => {})
  const fake = fakeAutoLaunch(false)
  let shown = readAutoLaunch(fake.autoLaunch).enabled
  let refreshes = 0
  const refresh = () => {
    refreshes += 1
    shown = readAutoLaunch(fake.autoLaunch).enabled
  }
  const stop = watchAutoLaunch(fake.autoLaunch, () => shown, refresh, 1000)
  t.mock.timers.tick(1000)
  assert.equal(refreshes, 0)
  // 앱에서 켜 트레이를 다시 만든 뒤, 다음 확인 전에 OS에서 다시 끈다.
  fake.set(true)
  refresh()
  fake.set(false)
  t.mock.timers.tick(1000)
  assert.equal(refreshes, 2)
  assert.equal(shown, false)
  t.mock.timers.tick(1000)
  assert.equal(refreshes, 2)
  fake.set(new Error('EIO'))
  t.mock.timers.tick(1000)
  assert.equal(shown, null)
  assert.equal(refreshes, 3)
  stop()
  fake.set(true)
  t.mock.timers.tick(5000)
  assert.equal(refreshes, 3)
})
