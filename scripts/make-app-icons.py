"""배포용 앱 아이콘(build/icon.png·icon.ico·icon.icns)을 만든다.

픽셀 테마의 트리, 켜진 전구, 첫 번째 추천 프리셋 장식을 앱과 같은 좌표로 겹친 뒤
도트가 번지지 않게 정수 배로 키운다. 저장소 루트에서 실행한다(Pillow 필요).

    python3 scripts/make-app-icons.py
"""

import json
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'src/renderer/src/assets/pixel'
OUT = ROOT / 'build'
SIZE = 1024
SCALE = 5  # 140×180 캔버스를 700×900으로 키워 1024 정사각형 가운데에 둔다.

# 장식 위치는 앱의 ornamentBox로 계산해 화면과 같게 둔다.
BOXES = r"""
import { RECOMMENDED_PRESETS } from './src/shared/presets.ts'
import { ornamentBox } from './src/shared/ornaments.ts'
const boxes = RECOMMENDED_PRESETS[0].ornaments.map((placed) => ({
  id: placed.ornamentId,
  ...ornamentBox(placed, 'pixel')
}))
console.log(JSON.stringify(boxes))
"""


def ornament_boxes():
    result = subprocess.run(
        ['node', '--experimental-strip-types', '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
         '--input-type=module', '-e', BOXES],
        cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def compose():
    canvas = Image.new('RGBA', (140, 180))
    for layer in ('tree', 'lights_off', 'lights_warm_a', 'lights_warm_b'):
        canvas.alpha_composite(Image.open(ASSETS / f'{layer}.png').convert('RGBA'))
    for box in ornament_boxes():
        image = Image.open(ASSETS / f"{box['id']}.png").convert('RGBA')
        image = image.resize((box['width'], box['height']), Image.NEAREST)
        canvas.alpha_composite(image, (box['x'], box['y']))
    large = canvas.resize((140 * SCALE, 180 * SCALE), Image.NEAREST)
    icon = Image.new('RGBA', (SIZE, SIZE))
    icon.alpha_composite(large, ((SIZE - large.width) // 2, (SIZE - large.height) // 2))
    return icon


def main():
    OUT.mkdir(exist_ok=True)
    icon = compose()
    icon.save(OUT / 'icon.png')
    icon.save(OUT / 'icon.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
    icon.save(OUT / 'icon.icns')


if __name__ == '__main__':
    main()
