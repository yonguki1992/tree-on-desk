import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { LaunchItems, LoginItemSettings, Settings } from 'electron'
import {
  AUTO_LAUNCH_NAME,
  type AutoLaunchNotice,
  createAutoLaunch,
  desktopEntry,
  type LoginItems,
  readAutoLaunch,
  toggleAutoLaunch
} from './autoLaunch.ts'

const EXE = 'C:\\Users\\용욱\\Downloads\\tree-on-desk-0.2.1-win-x64.exe'

/** Windows 레지스트리 Run 항목과 작업 관리자 사용 여부를 흉내 낸다. */
function fakeWindows() {
  const items: LaunchItems[] = []
  const app = {
    getLoginItemSettings: () => ({ launchItems: items.map((item) => ({ ...item })) }) as LoginItemSettings,
    setLoginItemSettings: ({ openAtLogin, path, name }: Settings) => {
      const index = items.findIndex((item) => item.name === name)
      if (index >= 0) items.splice(index, 1)
      if (openAtLogin) items.push({ name: name!, path: path!, args: [], scope: 'user', enabled: true })
    }
  }
  return { app: app as unknown as LoginItems, items }
}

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

test('개발 중이거나 실행 경로를 알 수 없으면 지원하지 않고 OS 설정을 건드리지 않는다', (t) => {
  t.mock.method(console, 'error', () => {})
  const cases = [
    { platform: 'win32', isPackaged: false, env: { PORTABLE_EXECUTABLE_FILE: EXE } },
    { platform: 'darwin', isPackaged: false, env: {} },
    { platform: 'linux', isPackaged: false, env: { APPIMAGE: '/a/b.AppImage' } },
    { platform: 'win32', isPackaged: true, env: {} },
    { platform: 'linux', isPackaged: true, env: {} },
    { platform: 'linux', isPackaged: true, env: { APPIMAGE: '/a/줄\n바꿈.AppImage' } },
    { platform: 'freebsd', isPackaged: true, env: {} }
  ]
  for (const options of cases) {
    const autoLaunch = createAutoLaunch({ ...options, homedir: '/nonexistent', app: noLoginItems })
    assert.equal(autoLaunch.supported, false, JSON.stringify(options))
    assert.equal(autoLaunch.isEnabled(), false)
    assert.throws(() => autoLaunch.setEnabled(true))
    assert.deepEqual(readAutoLaunch(autoLaunch), { supported: false, enabled: false })
    const { seen, notify } = notices()
    toggleAutoLaunch(autoLaunch, true, notify)
    assert.deepEqual(seen, [])
  }
})

test('Windows 포터블은 받은 exe 경로를 정해진 이름으로 등록하고 해제한다', () => {
  const { app, items } = fakeWindows()
  const env = { PORTABLE_EXECUTABLE_FILE: EXE }
  const autoLaunch = createAutoLaunch({ platform: 'win32', isPackaged: true, env, homedir: '', app })
  assert.equal(autoLaunch.supported, true)
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.deepEqual(
    items.map(({ name, path, args }) => ({ name, path, args })),
    [{ name: AUTO_LAUNCH_NAME, path: EXE, args: [] }]
  )
  // 레지스트리는 경로의 대소문자·구분자를 다르게 돌려줄 수 있다.
  items[0]!.path = EXE.toUpperCase().replaceAll('\\', '/')
  assert.equal(autoLaunch.isEnabled(), true)
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  assert.deepEqual(items, [])
})

test('Windows 작업 관리자에서 끈 항목이나 다른 위치의 exe 항목은 켜진 것으로 보지 않고, 켜지 못하면 알린다', () => {
  const { app, items } = fakeWindows()
  const env = { PORTABLE_EXECUTABLE_FILE: EXE }
  const autoLaunch = createAutoLaunch({ platform: 'win32', isPackaged: true, env, homedir: '', app })
  items.push({ name: AUTO_LAUNCH_NAME, path: EXE, args: [], scope: 'user', enabled: false })
  assert.equal(autoLaunch.isEnabled(), false)
  // 작업 관리자의 사용 안 함은 앱이 다시 등록해도 풀리지 않는다.
  const app2 = {
    ...app,
    setLoginItemSettings: () => {}
  } as unknown as LoginItems
  const disabled = createAutoLaunch({ platform: 'win32', isPackaged: true, env, homedir: '', app: app2 })
  const { seen, notify } = notices()
  toggleAutoLaunch(disabled, true, notify)
  assert.deepEqual(seen, ['failed'])

  items.splice(0, 1, { name: AUTO_LAUNCH_NAME, path: 'D:\\old\\tree.exe', args: [], scope: 'user', enabled: true })
  assert.equal(autoLaunch.isEnabled(), false)
  items.splice(0, 1, { name: 'Other App', path: EXE, args: [], scope: 'user', enabled: true })
  assert.equal(autoLaunch.isEnabled(), false)
})

test('macOS는 앱을 로그인 항목으로 켜고 끄며, 승인이 필요하면 알린다', () => {
  const mac = fakeMac()
  const autoLaunch = createAutoLaunch({ platform: 'darwin', isPackaged: true, env: {}, homedir: '', app: mac.app })
  assert.equal(autoLaunch.supported, true)
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  // status가 없는 이전 macOS
  autoLaunch.setEnabled(true)
  mac.dropStatus()
  assert.equal(autoLaunch.isEnabled(), true)

  const waiting = fakeMac(true)
  const pending = createAutoLaunch({ platform: 'darwin', isPackaged: true, env: {}, homedir: '', app: waiting.app })
  assert.deepEqual(pending.setEnabled(true), { enabled: false, needsApproval: true })
  const { seen, notify } = notices()
  toggleAutoLaunch(pending, true, notify)
  assert.deepEqual(seen, ['needsApproval'])
  toggleAutoLaunch(pending, false, notify)
  assert.deepEqual(seen, ['needsApproval'])
})

/**
 * Desktop Entry 규격대로 Exec 값을 인자 목록으로 바꾼다.
 * 문자열 값의 escape(\\s \\n \\t \\r \\\\)를 먼저 풀고, 큰따옴표 인자 안의 \\" \\` \\$ \\\\를 푼 뒤 %%를 %로 바꾼다.
 */
function parseExec(value: string): string[] {
  const unescaped = value.replace(/\\([sntr\\])/g, (_, c: string) =>
    ({ s: ' ', n: '\n', t: '\t', r: '\r', '\\': '\\' })[c]!
  )
  const args: string[] = []
  let index = 0
  while (index < unescaped.length) {
    if (unescaped[index] === ' ') {
      index += 1
      continue
    }
    let arg = ''
    if (unescaped[index] === '"') {
      index += 1
      while (unescaped[index] !== '"') {
        if (index >= unescaped.length) throw new Error('닫히지 않은 따옴표')
        if (unescaped[index] === '\\') {
          const next = unescaped[index + 1]!
          assert.ok('"`$\\'.includes(next), `따옴표 안의 잘못된 escape: \\${next}`)
          arg += next
          index += 2
        } else {
          arg += unescaped[index]
          index += 1
        }
      }
      index += 1
    } else {
      while (index < unescaped.length && unescaped[index] !== ' ') arg += unescaped[index++]
    }
    assert.ok(!/%[^%]/.test(arg.replaceAll('%%', '')), `남은 필드 코드: ${arg}`)
    args.push(arg.replaceAll('%%', '%'))
  }
  return args
}

const execOf = (entry: string): string =>
  entry.split('\n').find((line) => line.startsWith('Exec='))!.slice('Exec='.length)

test('Linux 자동 실행 항목은 공백·한글·%·=·따옴표·백슬래시·$·`가 든 경로도 셸 래퍼에 그대로 넘긴다', () => {
  for (const path of [
    '/home/user/Applications/tree-on-desk-0.2.1-linux-x86_64.AppImage',
    '/home/사용자/내 앱/Tree on Desk %f=1 "q" \'s\' back\\slash $HOME `id`.AppImage',
    '/tmp/100% done/a=b/%%u.AppImage'
  ]) {
    assert.deepEqual(parseExec(execOf(desktopEntry(path))), [
      '/bin/sh',
      '-c',
      'exec "$@"',
      'tree-on-desk',
      path
    ])
  }
})

function linuxSetup(appImage = '/opt/apps/Tree on Desk 100%.AppImage') {
  const root = mkdtempSync(join(tmpdir(), 'tod-autostart-'))
  const configHome = join(root, 'config')
  const env = { APPIMAGE: appImage, XDG_CONFIG_HOME: configHome }
  const autoLaunch = createAutoLaunch({ platform: 'linux', isPackaged: true, env, homedir: root, app: noLoginItems })
  const dir = join(configHome, 'autostart')
  const file = join(dir, 'tree-on-desk.desktop')
  return { root, dir, file, env, autoLaunch, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('Linux AppImage는 XDG autostart에 항목을 만들고 지우며, 이미 없어도 지우기는 성공한다', (t) => {
  const { dir, file, autoLaunch, cleanup } = linuxSetup()
  t.after(cleanup)
  assert.equal(autoLaunch.supported, true)
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.equal(readFileSync(file, 'utf8'), desktopEntry('/opt/apps/Tree on Desk 100%.AppImage'))
  assert.deepEqual(readdirSync(dir), ['tree-on-desk.desktop'])
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  assert.deepEqual(readdirSync(dir), [])
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
})

test('Linux는 XDG_CONFIG_HOME이 없으면 홈의 .config를 쓴다', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tod-autostart-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const autoLaunch = createAutoLaunch({
    platform: 'linux',
    isPackaged: true,
    env: { APPIMAGE: '/a.AppImage', XDG_CONFIG_HOME: '' },
    homedir: root,
    app: noLoginItems
  })
  autoLaunch.setEnabled(true)
  assert.deepEqual(readdirSync(join(root, '.config', 'autostart')), ['tree-on-desk.desktop'])
})

test('Linux는 Hidden=true이거나 다른 AppImage를 가리키는 항목을 켜진 것으로 보지 않고, 켜면 지금 경로로 바꾼다', (t) => {
  const { dir, file, autoLaunch, cleanup } = linuxSetup()
  t.after(cleanup)
  autoLaunch.setEnabled(true)
  writeFileSync(file, `${readFileSync(file, 'utf8')}Hidden=true\n`)
  assert.equal(autoLaunch.isEnabled(), false)
  // 이전 버전·위치의 AppImage
  writeFileSync(file, desktopEntry('/opt/apps/tree-on-desk-0.2.0.AppImage'))
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.equal(readFileSync(file, 'utf8'), desktopEntry('/opt/apps/Tree on Desk 100%.AppImage'))
  assert.deepEqual(readdirSync(dir), ['tree-on-desk.desktop'])
})

test('Linux 쓰기에 실패하면 반쯤 쓴 파일을 남기지 않고 실패를 알리며 메뉴는 실제 상태를 읽는다', (t) => {
  const log = t.mock.method(console, 'error', () => {})
  // autostart 자리에 파일이 있어 폴더를 만들 수 없다.
  const blocked = linuxSetup()
  t.after(blocked.cleanup)
  mkdirSync(join(blocked.dir, '..'), { recursive: true })
  writeFileSync(blocked.dir, '')
  const first = notices()
  toggleAutoLaunch(blocked.autoLaunch, true, first.notify)
  assert.deepEqual(first.seen, ['failed'])

  // 항목 자리에 폴더가 있어 바꿔 넣을 수 없다. 임시 파일은 지운다.
  const occupied = linuxSetup()
  t.after(occupied.cleanup)
  mkdirSync(occupied.file, { recursive: true })
  const second = notices()
  toggleAutoLaunch(occupied.autoLaunch, true, second.notify)
  assert.deepEqual(second.seen, ['failed'])
  assert.deepEqual(readdirSync(occupied.dir), ['tree-on-desk.desktop'])
  // 읽을 수 없는 항목은 꺼진 것으로 보여 준다.
  assert.deepEqual(readAutoLaunch(occupied.autoLaunch), { supported: true, enabled: false })
  assert.ok(log.mock.callCount() >= 3)
})
