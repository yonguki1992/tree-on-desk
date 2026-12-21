import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, lstatSync, mkdirSync, readdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { readAutoLaunch, toggleAutoLaunch } from './autoLaunch.ts'
import { notices, onPosix, setup } from './autoLaunchLinux.fixture.ts'

/** 두 파일의 일관성, 비정상 파일(FIFO·디렉터리) 경계 */
const asRoot = process.getuid?.() === 0
const permissionTests = { skip: process.platform === 'win32' || asRoot ? '권한 제한을 걸 수 없는 환경' : false }

test('Linux는 desktop 파일을 쓰지 못하면 런처를 원래대로 돌려 꺼져 있던 이전 등록을 되살리지 않는다', permissionTests, (t) => {
  t.mock.method(console, 'error', () => {})
  // 이전 버전 AppImage의 등록이 남아 있지만 런처가 없어 꺼져 있다.
  const current = setup(t, 'tree-on-desk-0.2.1.AppImage')
  const oldImage = join(current.root, 'apps', 'tree-on-desk-0.2.0.AppImage')
  writeFileSync(oldImage, '#!/bin/sh\n')
  chmodSync(oldImage, 0o755)
  const old = current.make({ APPIMAGE: oldImage })
  old.setEnabled(true)
  unlinkSync(current.launcher)
  assert.equal(old.isEnabled(), false)
  // autostart 폴더에 쓸 수 없다. 정리 전에 권한을 돌려 둔다.
  chmodSync(current.dir, 0o555)
  try {
    const { seen, notify } = notices()
    toggleAutoLaunch(current.autoLaunch, true, notify)
    assert.deepEqual(seen, ['failed'])
    assert.equal(old.isEnabled(), false)
    assert.equal(current.autoLaunch.isEnabled(), false)
    assert.throws(() => lstatSync(current.launcher), { code: 'ENOENT' })

    // 내용이 다른 런처가 있었다면 그 내용으로 돌려 둔다.
    writeFileSync(current.launcher, 'previous\n')
    toggleAutoLaunch(current.autoLaunch, true, notify)
    assert.equal(readFileSync(current.launcher, 'utf8'), 'previous\n')
    assert.deepEqual(readdirSync(current.userData), ['autostart-launcher.sh'])
  } finally {
    chmodSync(current.dir, 0o755)
  }
})

test('Linux는 desktop 파일이나 런처 자리의 FIFO를 읽느라 멈추지 않고 확인 불가로 본다', onPosix, (t) => {
  t.mock.method(console, 'error', () => {})
  const desktopFifo = setup(t)
  mkdirSync(desktopFifo.dir, { recursive: true })
  execFileSync('mkfifo', [desktopFifo.desktop])
  assert.deepEqual(readAutoLaunch(desktopFifo.autoLaunch), { supported: true, enabled: null })

  const launcherFifo = setup(t)
  launcherFifo.autoLaunch.setEnabled(true)
  unlinkSync(launcherFifo.launcher)
  execFileSync('mkfifo', [launcherFifo.launcher])
  assert.deepEqual(readAutoLaunch(launcherFifo.autoLaunch), { supported: true, enabled: null })
})

test('Linux는 디렉터리를 실행할 수 있는 AppImage나 TryExec로 보지 않고, 실행 파일을 가리키는 링크는 받아들인다', onPosix, (t) => {
  t.mock.method(console, 'error', () => {})
  const { root, make, desktop, appImage } = setup(t)
  const folder = join(root, 'apps', 'directory.AppImage')
  mkdirSync(folder)
  const { seen, notify } = notices()
  toggleAutoLaunch(make({ APPIMAGE: folder }), true, notify)
  assert.deepEqual(seen, ['failed'])

  const link = join(root, 'apps', 'link.AppImage')
  symlinkSync(appImage, link)
  const linked = make({ APPIMAGE: link })
  assert.deepEqual(linked.setEnabled(true), { enabled: true, needsApproval: false })
  writeFileSync(desktop, `${readFileSync(desktop, 'utf8')}TryExec=${folder}\n`)
  assert.equal(linked.isEnabled(), false)
})
