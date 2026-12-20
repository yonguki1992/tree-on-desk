/** 사용법 카드 수 */
export const SLIDE_COUNT = 3

/** 카드 너비의 이 비율보다 많이 끌면 다음 카드로 넘긴다. */
const SWIPE_RATIO = 0.2
/** 더 넘길 카드가 없는 쪽으로 끌 때 따라오는 비율 */
const EDGE_RESISTANCE = 0.25

export const clampSlide = (index: number): number =>
  Math.min(SLIDE_COUNT - 1, Math.max(0, index))

/** 끄는 동안 카드가 움직일 거리(px). 양 끝에서는 조금만 따라와 끝임을 알린다. */
export const dragOffset = (index: number, dx: number): number =>
  clampSlide(index - Math.sign(dx)) === index ? dx * EDGE_RESISTANCE : dx

/** 끌기를 놓은 뒤 보여 줄 카드. 왼쪽으로 끌면 다음 카드다. */
export const slideAfterSwipe = (index: number, dx: number, width: number): number =>
  Math.abs(dx) > width * SWIPE_RATIO ? clampSlide(index - Math.sign(dx)) : index
