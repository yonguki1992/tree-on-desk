import type { ThemeType } from '../../../shared/types'

const urls = import.meta.glob<string>('../assets/{pixel/*.png,vector/*.svg}', {
  eager: true,
  query: '?url',
  import: 'default'
})

/** 테마별 에셋 주소. 이름은 확장자를 뺀 파일명이다(예: 'tree', 'star_gold'). */
export function assetUrl(theme: ThemeType, name: string): string | undefined {
  return urls[`../assets/${theme}/${name}.${theme === 'pixel' ? 'png' : 'svg'}`]
}
