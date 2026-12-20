import type { ThemeType } from '../../../shared/types'

// 배포본의 file:// 이미지를 캔버스에 그리면 픽셀을 읽을 수 없다. 클릭 판정에도 쓰도록 data: URL로 넣는다.
const urls = import.meta.glob<string>('../assets/{pixel/*.png,vector/*.svg}', {
  eager: true,
  query: '?inline',
  import: 'default'
})

/** 테마별 에셋 주소. 이름은 확장자를 뺀 파일명이다(예: 'tree', 'star_gold'). */
export function assetUrl(theme: ThemeType, name: string): string | undefined {
  return urls[`../assets/${theme}/${name}.${theme === 'pixel' ? 'png' : 'svg'}`]
}
