import { type AlphaMask, visibleRects } from '../../../shared/hitTest'
import { type Box, CANVAS, ornamentBox } from '../../../shared/ornaments'
import type { PlacedOrnament, ThemeType, ViewSize } from '../../../shared/types'
import { assetUrl } from './assetUrl'

const images = new Map<string, Promise<HTMLImageElement>>()

function loadImage(url: string): Promise<HTMLImageElement> {
  let image = images.get(url)
  if (!image) {
    const element = new Image()
    element.src = url
    image = element.decode().then(() => element)
    images.set(url, image)
    // 실패를 기억하지 않아야 다음 갱신에서 다시 읽는다.
    image.catch(() => images.delete(url))
  }
  return image
}

interface Layer {
  url: string | undefined
  box: Box | null
}

const WHOLE: Box = { x: 0, y: 0, ...CANVAS }

async function drawLayers(
  theme: ThemeType,
  layers: Layer[],
  size: ViewSize
): Promise<AlphaMask> {
  const loaded = await Promise.all(
    layers.map(async ({ url, box }) => (url && box ? { image: await loadImage(url), box } : null))
  )

  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingEnabled = theme === 'vector'
  // 트리는 화면 너비를 채우고 높이는 7:9 비율로 정해진다(global.css의 .tree-canvas).
  const scale = size.width / CANVAS.width
  context.scale(scale, scale)
  for (const layer of loaded) {
    if (layer) {
      const { x, y, width, height } = layer.box
      context.drawImage(layer.image, x, y, width, height)
    }
  }
  return context.getImageData(0, 0, size.width, size.height)
}

const bodyLayers = (theme: ThemeType, ornaments: PlacedOrnament[]): Layer[] => [
  { url: assetUrl(theme, 'tree'), box: WHOLE },
  ...ornaments.map((placed) => ({
    url: assetUrl(theme, placed.ornamentId),
    box: ornamentBox(placed, theme)
  }))
]

/**
 * 포인터가 트리 위인지 판정할 그림(Windows·macOS).
 * 깜빡일 때마다 판정이 바뀌지 않도록 조명은 빼고 본체와 배치된 장식만 그린다.
 */
export const createHitMask = (theme: ThemeType, ornaments: PlacedOrnament[]): Promise<AlphaMask> =>
  drawLayers(theme, bodyLayers(theme, ornaments), CANVAS)

/**
 * 창을 잘라낼 모양(Linux). 모양 밖은 그려지지도 않으므로 본체 밖으로 조금 나온 전구 후광도 넣는다.
 * view는 저장된 너비가 아니라 창이 실제로 그리는 영역이다.
 * 조명 모드·색상과 관계없이 모두 켜진 모양을 써서 깜빡여도 클릭 영역이 바뀌지 않는다.
 */
export async function createShape(
  theme: ThemeType,
  ornaments: PlacedOrnament[],
  view: ViewSize
): Promise<Box[]> {
  const lights = ['lights_off', 'lights_warm_a', 'lights_warm_b'].map((name) => ({
    url: assetUrl(theme, name),
    box: WHOLE
  }))
  return visibleRects(
    await drawLayers(theme, [...bodyLayers(theme, ornaments), ...lights], view)
  )
}
