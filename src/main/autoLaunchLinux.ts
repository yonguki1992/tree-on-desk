import {
  accessSync,
  closeSync,
  constants,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { basename, delimiter, dirname, isAbsolute, join } from 'node:path'
import type { AutoLaunch } from './autoLaunch.ts'

const DESKTOP_FILE = 'tree-on-desk.desktop'
const LAUNCHER_FILE = 'autostart-launcher.sh'
/** FUSE 없이 실행했을 때 로그인 시에도 같은 방식으로 실행하도록 붙이는 고정 인자 */
export const EXTRACT_AND_RUN = '--appimage-extract-and-run'

/**
 * 내용이 늘 같은 런처. 첫 인자에 AppImage 경로의 바이트를 세 자리 8진수로 이어 받아 복원하고, 나머지 인자를 넘겨 실행한다.
 * desktop 파일의 Exec에는 이 런처 경로와 숫자만 들어가므로 GLib·systemd·KDE의 서로 다른 escape 해석을 받지 않는다.
 */
export const LAUNCHER = [
  '#!/bin/sh',
  '# Tree on Desk가 만든 시작 시 자동 실행 런처입니다. 메뉴에서 자동 실행을 끄면 지워집니다.',
  '# 첫 인자는 AppImage 경로의 바이트를 세 자리 8진수로 이어 쓴 값이고, 나머지 인자는 AppImage에 넘깁니다.',
  'octal=$1',
  "case $octal in '' | *[!0-7]*) exit 2 ;; esac",
  '[ $((${#octal} % 3)) -eq 0 ] || exit 2',
  'shift',
  'format=',
  'while [ -n "$octal" ]; do',
  '  rest=${octal#???}',
  '  format=$format\\\\${octal%"$rest"}',
  '  octal=$rest',
  'done',
  'exec "$(printf "$format")" "$@"',
  ''
].join('\n')

/** Exec 큰따옴표 인자 안에서 파서마다 해석이 갈리는 문자. 런처 경로에 있으면 지원하지 않는다. */
const UNSAFE_EXEC_CHARS = /["`$\\%\u0000-\u001f\u007f]/

export const toOctal = (value: string): string =>
  [...Buffer.from(value, 'utf8')].map((byte) => byte.toString(8).padStart(3, '0')).join('')

export function execLine(launcher: string, appImage: string, extractAndRun: boolean): string {
  return `/bin/sh "${launcher}" ${toOctal(appImage)}${extractAndRun ? ` ${EXTRACT_AND_RUN}` : ''}`
}

export function desktopEntry(exec: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Tree on Desk',
    `Exec=${exec}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n')
}

/** [Desktop Entry] 그룹의 키와 값. 같은 키가 여러 번 나오면 처음 값을 쓴다. */
export function parseDesktopEntry(text: string): Map<string, string> {
  const entries = new Map<string, string>()
  let inEntry = false
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    if (line.startsWith('[')) {
      inEntry = line === '[Desktop Entry]'
      continue
    }
    const equals = line.indexOf('=')
    if (!inEntry || equals < 0) continue
    const key = line.slice(0, equals).trim()
    if (!entries.has(key)) entries.set(key, line.slice(equals + 1).trim())
  }
  return entries
}

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

/** 실행 권한이 있는 일반 파일인지(심볼릭 링크는 대상을 본다). 디렉터리는 X_OK를 통과하므로 따로 거른다. */
function isExecutable(path: string): boolean {
  try {
    if (!statSync(path).isFile()) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

const list = (value: string | undefined, separator: string): string[] =>
  (value ?? '').split(separator).filter(Boolean)

/**
 * 세션이 이 항목을 실제로 시작하는지. 숨김·비활성 키(GNOME·Cinnamon 등 X-*-Autostart-enabled),
 * 현재 데스크톱을 제외하는 OnlyShowIn/NotShowIn, 찾을 수 없는 TryExec, 평가할 수 없는 AutostartCondition이 있으면 꺼진 것으로 본다.
 */
export function entryStarts(entry: Map<string, string>, env: Record<string, string | undefined>): boolean {
  if (entry.get('Type') !== 'Application' || entry.get('Hidden') === 'true') return false
  if (entry.has('AutostartCondition')) return false
  for (const [key, value] of entry) {
    if (/^X-[\w-]+-Autostart-enabled$/i.test(key) && value === 'false') return false
  }
  const desktops = list(env['XDG_CURRENT_DESKTOP'], ':')
  const only = list(entry.get('OnlyShowIn'), ';')
  if (only.length > 0 && !only.some((name) => desktops.includes(name))) return false
  if (list(entry.get('NotShowIn'), ';').some((name) => desktops.includes(name))) return false
  const tryExec = entry.get('TryExec')
  if (tryExec !== undefined) {
    const found = isAbsolute(tryExec)
      ? isExecutable(tryExec)
      : list(env['PATH'], delimiter).some((dir) => isExecutable(join(dir, tryExec)))
    if (!found) return false
  }
  return true
}

/**
 * 같은 폴더에 새로 만든 무작위 이름의 임시 폴더 안에 쓴 뒤 rename으로 바꿔 넣는다.
 * 미리 놓인 심볼릭 링크를 따라 다른 파일을 덮어쓰지 않고, 반쯤 쓴 파일을 남기지 않는다.
 */
export function writeAtomically(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const staging = mkdtempSync(join(dirname(file), '.tree-on-desk-'))
  try {
    const staged = join(staging, basename(file))
    writeFileSync(staged, content, { mode: 0o644, flag: 'wx' })
    renameSync(staged, file)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

function removeIfPresent(file: string): void {
  try {
    unlinkSync(file)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
}

/**
 * 일반 파일이면 내용을, 없으면 null을 돌려준다. FIFO는 쓰는 쪽이 없으면 읽기가 끝나지 않아 Main 전체가 멈추므로
 * 막지 않는 모드로 열어 일반 파일인지 먼저 확인하고, 아니면(FIFO·디렉터리·장치) 예외로 확인 불가가 되게 한다.
 */
function readIfPresent(file: string): string | null {
  let fd: number
  try {
    fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
  try {
    if (!fstatSync(fd).isFile()) throw new Error(`일반 파일이 아닙니다: ${file}`)
    return readFileSync(fd, 'utf8')
  } finally {
    closeSync(fd)
  }
}

interface LinuxOptions {
  env: Record<string, string | undefined>
  homedir: string
  userData: string
}

/**
 * Linux AppImage: XDG autostart 폴더의 desktop 파일과 userData의 고정 런처로 켜고 끈다.
 * AppImage나 런처 경로를 Exec에 안전하게 담을 수 없으면 null(지원하지 않음)을 돌려준다.
 */
export function linuxAutoLaunch({ env, homedir, userData }: LinuxOptions): AutoLaunch | null {
  const appImage = env['APPIMAGE']
  const launcher = join(userData, LAUNCHER_FILE)
  if (!appImage || !isAbsolute(appImage) || /[\r\n]/.test(appImage)) return null
  if (!isAbsolute(launcher) || UNSAFE_EXEC_CHARS.test(launcher)) return null
  // XDG 규격은 상대 경로인 XDG_CONFIG_HOME을 무시한다.
  const configHome = env['XDG_CONFIG_HOME']
  const desktopFile = join(configHome && isAbsolute(configHome) ? configHome : join(homedir, '.config'), 'autostart', DESKTOP_FILE)
  // 런타임은 --appimage-extract-and-run을 앱 인자에서 지우고 풀어 둔 폴더(appimage_extracted_*)를 APPDIR로 넘긴다.
  const extractAndRun =
    env['APPIMAGE_EXTRACT_AND_RUN'] !== undefined || basename(env['APPDIR'] ?? '').startsWith('appimage_extracted_')
  // 등록 뒤 FUSE 사용 여부가 바뀌어도 같은 AppImage를 가리키면 켜진 것으로 본다.
  const accepted = [execLine(launcher, appImage, extractAndRun), execLine(launcher, appImage, !extractAndRun)]

  const isEnabled = (): boolean => {
    const text = readIfPresent(desktopFile)
    if (text === null) return false
    const entry = parseDesktopEntry(text)
    if (!accepted.includes(entry.get('Exec') ?? '') || !entryStarts(entry, env)) return false
    return readIfPresent(launcher) === LAUNCHER && isExecutable(appImage)
  }
  return {
    supported: true,
    isEnabled,
    setEnabled(enabled) {
      if (enabled) {
        if (!isExecutable(appImage)) throw new Error(`AppImage를 실행할 수 없습니다: ${appImage}`)
        // 런처는 모든 등록이 함께 쓰므로, desktop 파일을 쓰지 못하면 런처를 원래대로 돌려
        // 런처가 없어 꺼져 있던 이전 등록(예: 이전 버전 AppImage)이 되살아나지 않게 한다.
        const previousLauncher = readIfPresent(launcher)
        writeAtomically(launcher, LAUNCHER)
        try {
          writeAtomically(desktopFile, desktopEntry(accepted[0]!))
        } catch (error) {
          try {
            if (previousLauncher === null) removeIfPresent(launcher)
            else if (previousLauncher !== LAUNCHER) writeAtomically(launcher, previousLauncher)
          } catch (restore) {
            console.error('자동 실행 런처를 되돌리지 못했습니다.', restore)
          }
          throw error
        }
      } else {
        removeIfPresent(desktopFile)
        removeIfPresent(launcher)
      }
      return { enabled: isEnabled(), needsApproval: false }
    }
  }
}
