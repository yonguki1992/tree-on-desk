// 기획서 §4.4의 상태 계약. Main·preload·renderer가 함께 쓴다.
export type ThemeType = 'pixel' | 'vector'
/** on 점등, blink_all 전체 점멸, blink_random 무작위 점멸, off 꺼짐 */
export type LightMode = 'on' | 'blink_all' | 'blink_random' | 'off'
export type LightColor = 'warm' | 'multicolor'
/** 빠른 크기 선택 이름. 상태에는 너비(px)로 저장한다. */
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
  lightColor: LightColor
  /** 창 너비(px). 280~560, 14px 간격. 높이는 7:9 비율로 정한다. */
  width: number
  alwaysOnTop: boolean
  locked: boolean
  hasSeenOnboarding: boolean
  position: { x: number; y: number } | null
  ornaments: PlacedOrnament[]
  customPresets: TreePreset[]
}

export interface Point {
  x: number
  y: number
}

/** Renderer가 바꿀 수 있는 필드. 창 위치와 사용법을 봤다는 기록은 실제 창을 다루는 Main만 바꾼다. */
export type RendererStatePatch = Partial<Omit<WidgetState, 'position' | 'hasSeenOnboarding'>>

export interface ViewSize {
  width: number
  height: number
}
