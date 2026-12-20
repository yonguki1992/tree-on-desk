import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { launcherScript } from './after-pack-linux.mjs'

/** 받은 인자를 한 줄에 하나씩 출력하는 가짜 실행 파일 뒤에 런처를 둔다. */
function run(...args) {
  const dir = mkdtempSync(join(tmpdir(), 'launcher-'))
  try {
    writeFileSync(join(dir, 'app.bin'), '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done\n')
    writeFileSync(join(dir, 'app'), launcherScript('app.bin'))
    chmodSync(join(dir, 'app.bin'), 0o755)
    chmodSync(join(dir, 'app'), 0o755)
    const out = execFileSync(join(dir, 'app'), args, { encoding: 'utf8' })
    return out === '' ? [] : out.slice(0, -1).split('\n')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const shell = process.platform === 'win32' ? test.skip : test

shell('인자가 없으면 X11로 실행한다', () => {
  assert.deepEqual(run(), ['--ozone-platform=x11'])
})

shell('다른 인자는 순서와 공백을 지켜 뒤에 붙인다', () => {
  assert.deepEqual(run('--no-sandbox', 'a b', '', '--x=1'), [
    '--ozone-platform=x11',
    '--no-sandbox',
    'a b',
    '',
    '--x=1'
  ])
})

shell('사용자가 화면 방식을 정하면 덧붙이지 않는다', () => {
  assert.deepEqual(run('--ozone-platform=wayland'), ['--ozone-platform=wayland'])
  assert.deepEqual(run('--a', '--ozone-platform', 'wayland'), ['--a', '--ozone-platform', 'wayland'])
  assert.deepEqual(run('--ozone-platform-hint=auto'), ['--ozone-platform=x11', '--ozone-platform-hint=auto'])
})
