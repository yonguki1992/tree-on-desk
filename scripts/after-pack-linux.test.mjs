import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { launcherScript } from './after-pack-linux.mjs'

/** 받은 인자를 한 줄에 하나씩 출력하는 가짜 실행 파일 뒤에 런처를 둔다. 경로에 공백을 넣어 인용도 확인한다. */
function run(...args) {
  const dir = mkdtempSync(join(tmpdir(), 'launcher dir-'))
  try {
    writeFileSync(join(dir, 'app.bin'), '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done\n')
    writeFileSync(join(dir, 'app'), launcherScript('app.bin'))
    chmodSync(join(dir, 'app.bin'), 0o755)
    chmodSync(join(dir, 'app'), 0o755)
    const result = spawnSync(join(dir, 'app'), args, { encoding: 'utf8' })
    const out = result.stdout === '' ? [] : result.stdout.slice(0, -1).split('\n')
    return { status: result.status, args: out, error: result.stderr }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const argsOf = (...args) => {
  const result = run(...args)
  assert.equal(result.status, 0, result.error)
  return result.args
}

const shell = process.platform === 'win32' ? test.skip : test

shell('인자가 없으면 X11로 실행한다', () => {
  assert.deepEqual(argsOf(), ['--ozone-platform=x11'])
})

shell('다른 인자는 순서와 공백, 특수 문자를 지켜 뒤에 붙인다', () => {
  assert.deepEqual(argsOf('--no-sandbox', 'a b', '', '--x=1', '$HOME', '*'), [
    '--ozone-platform=x11',
    '--no-sandbox',
    'a b',
    '',
    '--x=1',
    '$HOME',
    '*'
  ])
})

shell('사용자가 등호로 화면 방식을 정하면 덧붙이지 않는다', () => {
  assert.deepEqual(argsOf('--ozone-platform=wayland'), ['--ozone-platform=wayland'])
  assert.deepEqual(argsOf('-ozone-platform=x11', '--a'), ['-ozone-platform=x11', '--a'])
})

shell('공백으로 나눈 화면 방식은 Chromium이 읽는 등호 형태로 바꾼다', () => {
  assert.deepEqual(argsOf('--a', '--ozone-platform', 'wayland', '--b'), [
    '--a',
    '--ozone-platform=wayland',
    '--b'
  ])
  assert.deepEqual(argsOf('-ozone-platform', 'x11'), ['--ozone-platform=x11'])
})

shell('화면 방식 값이 없으면 실행하지 않고 알린다', () => {
  for (const args of [
    ['--ozone-platform'],
    ['--ozone-platform', ''],
    ['--ozone-platform='],
    ['--a', '-ozone-platform'],
    ['--ozone-platform', '--disable-gpu'],
    ['-ozone-platform', '-v'],
    ['--ozone-platform', '--'],
    ['--ozone-platform', '--', 'x11']
  ]) {
    const result = run(...args)
    assert.equal(result.status, 2, JSON.stringify(args))
    assert.deepEqual(result.args, [])
    assert.match(result.error, /--ozone-platform=x11/)
  }
})

shell('비슷한 이름의 다른 스위치와 -- 뒤의 앱 인자는 화면 방식으로 보지 않는다', () => {
  assert.deepEqual(argsOf('--ozone-platform-hint=auto'), [
    '--ozone-platform=x11',
    '--ozone-platform-hint=auto'
  ])
  assert.deepEqual(argsOf('--', '--ozone-platform', 'wayland'), [
    '--ozone-platform=x11',
    '--',
    '--ozone-platform',
    'wayland'
  ])
})
