import type { HitMask } from '../../../shared/hitTest'
import { CANVAS, ornamentBox } from '../../../shared/ornaments'
import type { PlacedOrnament, ThemeType } from '../../../shared/types'
import { assetUrl } from './assetUrl'

const images = new Map<string, Promise<HTMLImageElement>>()

function loadImage(url: string): Promise<HTMLImageElement> {
  let image = images.get(url)
  if (!image) {
    const element = new Image()
    element.src = url
    image = element.decode().then(() => element)
    images.set(url, image)
  }
  return image
}

/**
 * 클릭을 받을 영역을 화면 밖 캔버스에 그린다.
 * 깜빡일 때마다 판정이 바뀌지 않도록 조명은 빼고 본체와 배치된 장식만 그린다.
 */
export async function createHitMask(
  theme: ThemeType,
  ornaments: PlacedOrnament[]
): Promise<HitMask> {
  const layers = [
    { url: assetUrl(theme, 'tree'), box: { x: 0, y: 0, ...CANVAS } },
    ...ornaments.map((placed) => ({
      url: assetUrl(theme, placed.ornamentId),
      box: ornamentBox(placed, theme)
    }))
  ]
  const loaded = await Promise.all(
    layers.map(async ({ url, box }) => (url && box ? { image: await loadImage(url), box } : null))
  )

  const canvas = document.createElement('canvas')
  canvas.width = CANVAS.width
  canvas.height = CANVAS.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingEnabled = theme === 'vector'
  for (const layer of loaded) {
    if (layer) {
      const { x, y, width, height } = layer.box
      context.drawImage(layer.image, x, y, width, height)
    }
  }
  return context.getImageData(0, 0, CANVAS.width, CANVAS.height).data
}
