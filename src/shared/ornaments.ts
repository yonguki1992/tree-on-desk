import type { PlacedOrnament, ThemeType } from './types.ts'

// 좌표와 크기 규격: docs/design/asset-list.md
export const CANVAS = { width: 140, height: 180 }
/** 상대 좌표 (0,0)~(1,1)이 가리키는 트리 기준 사각형 */
export const TREE_RECT = { x: 16, y: 18, width: 108, height: 144 }

export interface Ornament {
  /** 에셋 파일명이자 PlacedOrnament.ornamentId */
  id: string
  name: string
  /** 트리 기준 사각형 너비 대비 비율 */
  widthRatio: number
  /** 픽셀 PNG 제작 크기. 두 테마가 같은 종횡비를 쓴다. */
  width: number
  height: number
}

export const ORNAMENTS: readonly Ornament[] = [
  { id: 'star_gold', name: '금색 별', widthRatio: 0.18, width: 19, height: 18 },
  { id: 'ball_red', name: '빨간 볼', widthRatio: 0.1, width: 11, height: 14 },
  { id: 'ball_gold', name: '금색 볼', widthRatio: 0.1, width: 11, height: 14 },
  { id: 'ball_blue', name: '파란 볼', widthRatio: 0.1, width: 11, height: 14 },
  { id: 'bell', name: '종', widthRatio: 0.12, width: 13, height: 14 },
  { id: 'sock', name: '양말', widthRatio: 0.12, width: 13, height: 16 },
  { id: 'candy_cane', name: '지팡이 사탕', widthRatio: 0.1, width: 11, height: 17 },
  { id: 'gift', name: '선물 상자', widthRatio: 0.14, width: 15, height: 15 },
  { id: 'ribbon_red', name: '빨간 리본', widthRatio: 0.14, width: 15, height: 13 },
  { id: 'snowflake', name: '눈꽃', widthRatio: 0.12, width: 13, height: 13 },
  { id: 'pinecone', name: '솔방울', widthRatio: 0.11, width: 12, height: 15 },
  // 위 장식의 색만 바꾼 변형이다. 모양과 크기가 원본과 같다.
  { id: 'gift_red', name: '빨간 선물 상자', widthRatio: 0.14, width: 15, height: 15 },
  { id: 'gift_mint', name: '민트 선물 상자', widthRatio: 0.14, width: 15, height: 15 },
  { id: 'ribbon_gold', name: '금색 리본', widthRatio: 0.14, width: 15, height: 13 },
  { id: 'sock_green', name: '초록 양말', widthRatio: 0.12, width: 13, height: 16 },
  { id: 'ball_white', name: '하얀 볼', widthRatio: 0.1, width: 11, height: 14 }
]

export const isRegisteredOrnament = (ornamentId: string): boolean =>
  ORNAMENTS.some(({ id }) => id === ornamentId)

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * 장식 이미지가 차지할 140×180 캔버스 좌표. 이미지 중심을 상대 좌표에 놓는다.
 * 픽셀은 도트가 어긋나지 않게 정수로 맞추므로 중심이 최대 0.5 어긋난다.
 * 목록에 없는 ID나 배율이 지나치게 커 좌표가 유한수가 아닌 장식은 그릴 수 없으므로 null을 돌려준다.
 */
export function ornamentBox(placed: PlacedOrnament, theme: ThemeType): Box | null {
  const ornament = ORNAMENTS.find(({ id }) => id === placed.ornamentId)
  if (!ornament) return null
  const box = computeBox(ornament, placed, theme)
  return Object.values(box).every(Number.isFinite) ? box : null
}

function computeBox(ornament: Ornament, placed: PlacedOrnament, theme: ThemeType): Box {
  const scale = placed.scale ?? 1
  const cx = TREE_RECT.x + placed.x * TREE_RECT.width
  const cy = TREE_RECT.y + placed.y * TREE_RECT.height
  if (theme === 'pixel') {
    const width = Math.max(1, Math.round(ornament.width * scale))
    const height = Math.max(1, Math.round(ornament.height * scale))
    return { x: Math.round(cx - width / 2), y: Math.round(cy - height / 2), width, height }
  }
  const width = TREE_RECT.width * ornament.widthRatio * scale
  const height = (width * ornament.height) / ornament.width
  return { x: cx - width / 2, y: cy - height / 2, width, height }
}
