import type { MenuItemConstructorOptions } from 'electron'
import type { RendererStatePatch, WidgetSize, WidgetState } from '../shared/types.ts'
import { WIDGET_SIZE_PRESETS } from '../shared/widgetState.ts'

export interface MenuActions {
  update: (patch: RendererStatePatch) => void
  openEditor: () => void
  openOnboarding: () => void
  /** 시작 시 자동 실행을 켜거나 끈다. */
  setAutoLaunch: (enabled: boolean) => void
  quit: () => void
}

/** 메뉴를 만들 때 OS에서 읽은 시작 시 자동 실행 상태. enabled가 null이면 읽지 못했다. */
export interface AutoLaunchItem {
  supported: boolean
  enabled: boolean | null
}

const LIGHT_MODES = [
  ['on', '점등'],
  ['blink_all', '전체 점멸'],
  ['blink_random', '무작위 점멸'],
  ['off', '꺼짐']
] as const
const LIGHT_COLORS = [
  ['warm', '웜'],
  ['multicolor', '멀티컬러']
] as const
const THEMES = [
  ['pixel', '픽셀'],
  ['vector', '벡터']
] as const
const SIZES: [WidgetSize, string][] = [
  ['sm', '작게 (SM)'],
  ['md', '보통 (MD)'],
  ['lg', '크게 (LG)']
]

/** 트리 우클릭과 트레이가 함께 쓰는 메뉴 */
export function menuTemplate(
  state: WidgetState,
  actions: MenuActions,
  autoLaunch: AutoLaunchItem
): MenuItemConstructorOptions[] {
  const choices = <Key extends 'lightMode' | 'lightColor' | 'theme'>(
    key: Key,
    options: readonly (readonly [WidgetState[Key], string])[]
  ): MenuItemConstructorOptions[] =>
    options.map(([value, label]) => ({
      label,
      type: 'radio',
      checked: state[key] === value,
      click: () => actions.update({ [key]: value })
    }))

  return [
    { label: '조명', submenu: choices('lightMode', LIGHT_MODES) },
    { label: '조명 색상', submenu: choices('lightColor', LIGHT_COLORS) },
    { label: '테마', submenu: choices('theme', THEMES) },
    {
      label: '눈 효과',
      submenu: [
        {
          label: '눈 내리기',
          type: 'checkbox',
          checked: state.snowfall,
          click: () => actions.update({ snowfall: !state.snowfall })
        },
        {
          label: '트리에 눈 덮기',
          type: 'checkbox',
          checked: state.treeSnow,
          click: () => actions.update({ treeSnow: !state.treeSnow })
        },
        { type: 'separator' },
        {
          label: '모두 켜기',
          enabled: !(state.snowfall && state.treeSnow),
          click: () => actions.update({ snowfall: true, treeSnow: true })
        },
        {
          label: '모두 끄기',
          enabled: state.snowfall || state.treeSnow,
          click: () => actions.update({ snowfall: false, treeSnow: false })
        }
      ]
    },
    {
      label: '크기',
      submenu: [
        { label: `현재 너비 ${state.width}px`, enabled: false },
        // radio는 고른 항목이 없으면 첫 항목을 자동으로 선택해 중간 너비에서 표시가 틀린다.
        ...SIZES.map(([size, label]): MenuItemConstructorOptions => {
          const width = WIDGET_SIZE_PRESETS[size]
          return {
            label: `${label} ${width}px`,
            type: 'checkbox',
            checked: state.width === width,
            click: () => actions.update({ width })
          }
        })
      ]
    },
    { type: 'separator' },
    {
      label: '항상 위',
      type: 'checkbox',
      checked: state.alwaysOnTop,
      click: () => actions.update({ alwaysOnTop: !state.alwaysOnTop })
    },
    {
      label: '위치 잠금',
      type: 'checkbox',
      checked: state.locked,
      click: () => actions.update({ locked: !state.locked })
    },
    {
      // 상태를 읽지 못하면 체크하지 않고 그렇다고 표시한다. 누르면 다시 읽어 보고 이유를 안내한다.
      label: autoLaunch.enabled === null ? '시작 시 자동 실행 (상태 확인 불가)' : '시작 시 자동 실행',
      type: 'checkbox',
      // 개발 중이거나 실행 경로를 알 수 없는 실행 형태에서는 쓸 수 없다.
      enabled: autoLaunch.supported,
      checked: autoLaunch.supported && autoLaunch.enabled === true,
      click: () => {
        if (autoLaunch.supported) actions.setAutoLaunch(autoLaunch.enabled !== true)
      }
    },
    { type: 'separator' },
    { label: '트리 꾸미기', click: actions.openEditor },
    { label: '사용법 다시 보기', click: actions.openOnboarding },
    { type: 'separator' },
    { label: '종료', click: actions.quit }
  ]
}
