// 기획서 §4.4의 상태 계약. Main·preload·renderer가 함께 쓴다.
export type ThemeType = 'pixel' | 'vector'
export type LightMode = 'on' | 'blinking' | 'off'
export type WidgetSize = 'sm' | 'md' | 'lg'

export interface PlacedOrnament {
  /** 배치된 개별 아이템 UUID */
  instanceId: string
  /** 에셋 매핑 ID (예: 'star_gold') */
  ornamentId: string
  /** 트리 너비 대비 상대 좌표 0.0 ~ 1.0 */
  x: number
  /** 트리 높이 대비 상대 좌표 0.0 ~ 1.0 */
  y: number
  /** 기본 1.0 */
  scale?: number
}

export interface TreePreset {
  id: string
  name: string
  ornaments: PlacedOrnament[]
}

export interface WidgetState {
  theme: ThemeType
  lightMode: LightMode
  size: WidgetSize
  alwaysOnTop: boolean
  locked: boolean
  hasSeenOnboarding: boolean
  position: { x: number; y: number } | null
  ornaments: PlacedOrnament[]
  customPresets: TreePreset[]
}

/** Renderer가 바꿀 수 있는 필드. 창 위치는 실제 창을 옮기는 Main만 기록한다. */
export type RendererStatePatch = Partial<Omit<WidgetState, 'position'>>
