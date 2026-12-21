import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { LoginItems } from './autoLaunch.ts'
import { type AutoLaunchNotice, createAutoLaunch, readAutoLaunch, toggleAutoLaunch } from './autoLaunch.ts'
import { EXTRACT_AND_RUN, LAUNCHER, parseDesktopEntry } from './autoLaunchLinux.ts'

const noLoginItems = {} as LoginItems
const onPosix = { skip: process.platform === 'win32' ? '/bin/sh가 필요하다' : false }

/** 임시 홈 아래에 $0과 인자를 기록하는 가짜 AppImage를 두고 자동 실행을 만든다. */
function setup(
  t: { after: (fn: () => void) => void },
  appName = 'Tree on Desk.AppImage',
  env: Record<string, string | undefined> = {}
) {
  const root = mkdtempSync(join(tmpdir(), 'tod-autostart-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const record = join(root, 'ran.txt')
  const appImage = join(root, 'apps', appName)
  mkdirSync(join(appImage, '..'), { recursive: true })
  writeFileSync(appImage, `#!/bin/sh\nprintf '%s\\n' "$0" "$@" > '${record}'\n`)
  chmodSync(appImage, 0o755)
  const userData = join(root, 'config', 'tree-on-desk')
  const fullEnv = { APPIMAGE: appImage, XDG_CONFIG_HOME: join(root, 'config'), XDG_CURRENT_DESKTOP: 'X-Cinnamon', ...env }
  const make = (extra: Record<string, string | undefined> = {}) =>
    createAutoLaunch({
      platform: 'linux',
      isPackaged: true,
      env: { ...fullEnv, ...extra },
      homedir: root,
      userData,
      app: noLoginItems
    })
  const dir = join(root, 'config', 'autostart')
  const desktop = join(dir, 'tree-on-desk.desktop')
  const launcher = join(userData, 'autostart-launcher.sh')
  /** 세션처럼 desktop 파일의 Exec를 실행해 기록된 $0과 인자를 돌려준다. */
  const launch = (): string[] => {
    const exec = parseDesktopEntry(readFileSync(desktop, 'utf8')).get('Exec')!
    const match = /^\/bin\/sh "([^"]+)" ([0-7]+)( .+)?$/.exec(exec)
    assert.ok(match, exec)
    execFileSync('/bin/sh', [match[1]!, match[2]!, ...(match[3] ? match[3].trim().split(' ') : [])])
    return readFileSync(record, 'utf8').trimEnd().split('\n')
  }
  return { root, appImage, userData, dir, desktop, launcher, autoLaunch: make(), make, launch }
}

function notices() {
  const seen: AutoLaunchNotice[] = []
  return { seen, notify: (notice: AutoLaunchNotice) => seen.push(notice) }
}

test('Linux Exec에는 런처 경로와 숫자만 들어가고, 런처가 특수문자 AppImage 경로를 그대로 실행한다', onPosix, (t) => {
  for (const name of [
    'tree-on-desk-0.2.1-linux-x86_64.AppImage',
    '내 앱 100% a=b "q" \'s\' back\\slash $HOME `id` %f.AppImage',
    'back \\ space\\s.AppImage'
  ]) {
    const { autoLaunch, desktop, appImage, launch } = setup(t, name)
    assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
    const exec = parseDesktopEntry(readFileSync(desktop, 'utf8')).get('Exec')!
    // systemd·GLib·KDE가 서로 다르게 해석하는 문자가 Exec에 없다.
    assert.doesNotMatch(exec, /[\\$`%']/)
    assert.deepEqual(launch(), [appImage])
  }
})

test('Linux 런처는 고정 내용이고 잘못된 인자는 실행하지 않는다', onPosix, (t) => {
  const { autoLaunch, launcher } = setup(t)
  autoLaunch.setEnabled(true)
  assert.equal(readFileSync(launcher, 'utf8'), LAUNCHER)
  for (const bad of ['', '12', '1a2', '%s%n']) {
    assert.throws(() => execFileSync('/bin/sh', [launcher, bad], { stdio: 'ignore' }), { status: 2 })
  }
})

test('Linux는 desktop 파일과 런처를 만들고 지우며, 이미 없어도 지우기는 성공한다', (t) => {
  const { autoLaunch, dir, desktop, userData } = setup(t)
  assert.equal(autoLaunch.isEnabled(), false)
  autoLaunch.setEnabled(true)
  assert.deepEqual(readdirSync(dir), ['tree-on-desk.desktop'])
  assert.deepEqual(readdirSync(userData), ['autostart-launcher.sh'])
  assert.match(readFileSync(desktop, 'utf8'), /^\[Desktop Entry\]\nType=Application\nName=Tree on Desk\n/)
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
  assert.deepEqual(readdirSync(dir), [])
  assert.deepEqual(readdirSync(userData), [])
  assert.deepEqual(autoLaunch.setEnabled(false), { enabled: false, needsApproval: false })
})

test('Linux는 XDG_CONFIG_HOME이 없거나 비었거나 상대 경로면 홈의 .config를 쓴다', (t) => {
  for (const value of [undefined, '', 'relative-config']) {
    const { root, make } = setup(t)
    const autoLaunch = make(value === undefined ? {} : { XDG_CONFIG_HOME: value })
    if (value === undefined) {
      const env = { APPIMAGE: join(root, 'apps', 'Tree on Desk.AppImage') }
      createAutoLaunch({ platform: 'linux', isPackaged: true, env, homedir: root, userData: join(root, 'd'), app: noLoginItems }).setEnabled(true)
    } else {
      autoLaunch.setEnabled(true)
    }
    assert.deepEqual(readdirSync(join(root, '.config', 'autostart')), ['tree-on-desk.desktop'], String(value))
  }
})

test('Linux는 Exec에 담을 수 없는 경로면 지원하지 않는다', (t) => {
  const { make, root } = setup(t)
  for (const env of [{ APPIMAGE: 'relative.AppImage' }, { APPIMAGE: '/a/줄\n바꿈.AppImage' }, { APPIMAGE: '' }]) {
    assert.equal(make(env).supported, false, JSON.stringify(env))
  }
  for (const userData of [join(root, '$HOME'), join(root, 'back\\slash'), join(root, '100%'), 'relative']) {
    const env = { APPIMAGE: join(root, 'apps', 'Tree on Desk.AppImage') }
    const autoLaunch = createAutoLaunch({ platform: 'linux', isPackaged: true, env, homedir: root, userData, app: noLoginItems })
    assert.equal(autoLaunch.supported, false, userData)
  }
})

test('Linux는 세션이 시작하지 않을 항목을 꺼진 것으로 보고, 다시 켜면 깨끗한 항목으로 바꾼다', (t) => {
  const { autoLaunch, desktop } = setup(t)
  autoLaunch.setEnabled(true)
  const original = readFileSync(desktop, 'utf8')
  const off = [
    'Hidden=true',
    'X-MATE-Autostart-enabled=false',
    'OnlyShowIn=GNOME;KDE;',
    'NotShowIn=X-Cinnamon;',
    'TryExec=/nonexistent/tree-on-desk',
    'TryExec=tree-on-desk-missing-binary',
    'AutostartCondition=GSettings org.example key'
  ]
  for (const line of off) {
    writeFileSync(desktop, `${original}${line}\n`)
    assert.equal(autoLaunch.isEnabled(), false, line)
  }
  // 세션 설정 화면이 덧붙이는 키나 다른 그룹의 키는 영향을 주지 않는다.
  for (const extra of ['OnlyShowIn=GNOME;X-Cinnamon;', 'TryExec=/bin/sh', 'X-GNOME-Autostart-Delay=0\nName[ko]=트리', '[Desktop Action x]\nHidden=true']) {
    writeFileSync(desktop, `${original}${extra}\n`)
    assert.equal(autoLaunch.isEnabled(), true, extra)
  }
  writeFileSync(desktop, original.replace('X-GNOME-Autostart-enabled=true', 'X-GNOME-Autostart-enabled=false'))
  assert.equal(autoLaunch.isEnabled(), false)
  assert.deepEqual(autoLaunch.setEnabled(true), { enabled: true, needsApproval: false })
  assert.equal(readFileSync(desktop, 'utf8'), original)
})

test('Linux는 다른 AppImage를 가리키거나 런처가 없거나 바뀌었거나 AppImage가 없어지면 꺼진 것으로 본다', (t) => {
  const { autoLaunch, desktop, launcher, appImage } = setup(t)
  autoLaunch.setEnabled(true)
  const original = readFileSync(desktop, 'utf8')
  writeFileSync(desktop, original.replace(/ [0-7]+$/m, ' 057141'))
  assert.equal(autoLaunch.isEnabled(), false)
  writeFileSync(desktop, original)
  writeFileSync(launcher, `${LAUNCHER}echo changed\n`)
  assert.equal(autoLaunch.isEnabled(), false)
  unlinkSync(launcher)
  assert.equal(autoLaunch.isEnabled(), false)
  autoLaunch.setEnabled(true)
  assert.equal(autoLaunch.isEnabled(), true)
  unlinkSync(appImage)
  assert.equal(autoLaunch.isEnabled(), false)
})

test('Linux는 AppImage를 실행할 수 없으면 켜지 않고 실패를 알린다', (t) => {
  t.mock.method(console, 'error', () => {})
  const { autoLaunch, appImage, dir } = setup(t)
  chmodSync(appImage, 0o644)
  const { seen, notify } = notices()
  toggleAutoLaunch(autoLaunch, true, notify)
  assert.deepEqual(seen, ['failed'])
  assert.throws(() => readdirSync(dir), { code: 'ENOENT' })
})

test('Linux는 FUSE 없이 실행 중이면 같은 방식으로 로그인 시 실행하고, 방식이 바뀌어도 켜짐으로 본다', onPosix, (t) => {
  for (const env of [{ APPDIR: '/tmp/appimage_extracted_708bf331' }, { APPIMAGE_EXTRACT_AND_RUN: '1' }]) {
    const { make, desktop, appImage, launch } = setup(t, 'Tree on Desk.AppImage', env)
    const extracted = make()
    extracted.setEnabled(true)
    assert.match(parseDesktopEntry(readFileSync(desktop, 'utf8')).get('Exec')!, new RegExp(` ${EXTRACT_AND_RUN}$`))
    assert.deepEqual(launch(), [appImage, EXTRACT_AND_RUN])
    assert.equal(make({ APPDIR: '/tmp/.mount_tree-oE65gSq', APPIMAGE_EXTRACT_AND_RUN: undefined }).isEnabled(), true)
  }
  const { make, desktop } = setup(t, 'Tree on Desk.AppImage', { APPDIR: '/tmp/.mount_tree-oE65gSq' })
  make().setEnabled(true)
  assert.doesNotMatch(readFileSync(desktop, 'utf8'), /appimage-extract/)
})

test('Linux는 미리 놓인 심볼릭 링크를 따라 다른 파일을 덮어쓰지 않고 임시 파일을 남기지 않는다', onPosix, (t) => {
  const { autoLaunch, root, dir, desktop, launcher, userData } = setup(t)
  const sentinel = join(root, 'sentinel.txt')
  writeFileSync(sentinel, 'keep me')
  mkdirSync(dir, { recursive: true })
  mkdirSync(userData, { recursive: true })
  symlinkSync(sentinel, desktop)
  symlinkSync(sentinel, launcher)
  autoLaunch.setEnabled(true)
  assert.equal(readFileSync(sentinel, 'utf8'), 'keep me')
  assert.ok(lstatSync(desktop).isFile() && lstatSync(launcher).isFile())
  assert.deepEqual(readdirSync(dir), ['tree-on-desk.desktop'])
  assert.deepEqual(readdirSync(userData), ['autostart-launcher.sh'])
  // 끌 때도 링크 대상은 지우지 않는다.
  symlinkSync(sentinel, `${desktop}.link`)
  autoLaunch.setEnabled(false)
  assert.equal(readFileSync(sentinel, 'utf8'), 'keep me')
})

test('Linux 쓰기에 실패하면 임시 파일을 남기지 않고 알리며, 읽지 못하면 상태를 단정하지 않고 바꾸지 않는다', (t) => {
  const log = t.mock.method(console, 'error', () => {})
  // autostart 자리에 파일이 있어 폴더를 만들 수 없다.
  const blocked = setup(t)
  mkdirSync(join(blocked.dir, '..'), { recursive: true })
  writeFileSync(blocked.dir, '')
  const first = notices()
  toggleAutoLaunch(blocked.autoLaunch, true, first.notify)
  assert.deepEqual(first.seen, ['unreadable'])

  // 항목 자리에 폴더가 있다: 읽을 수 없어 확인 불가로 보이고 바꾸지 않는다.
  const occupied = setup(t)
  mkdirSync(occupied.desktop, { recursive: true })
  assert.deepEqual(readAutoLaunch(occupied.autoLaunch), { supported: true, enabled: null })
  const second = notices()
  toggleAutoLaunch(occupied.autoLaunch, true, second.notify)
  assert.deepEqual(second.seen, ['unreadable'])
  assert.deepEqual(readdirSync(occupied.dir), ['tree-on-desk.desktop'])

  // 런처 폴더 자리에 파일이 있어 쓰기가 실패한다.
  const noLauncher = setup(t)
  mkdirSync(join(noLauncher.userData, '..'), { recursive: true })
  writeFileSync(noLauncher.userData, '')
  const third = notices()
  toggleAutoLaunch(noLauncher.autoLaunch, true, third.notify)
  assert.deepEqual(third.seen, ['failed'])
  assert.throws(() => readdirSync(noLauncher.dir), { code: 'ENOENT' })
  assert.ok(log.mock.callCount() >= 3)
})
