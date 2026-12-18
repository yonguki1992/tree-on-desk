import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampToWorkArea } from './position.ts'

const size = { width: 280, height: 360 }
const primary = { x: 0, y: 25, width: 1920, height: 1055 }
const left = { x: -1440, y: -100, width: 1440, height: 900 }

test('작업 영역 안의 위치는 그대로 둔다', () => {
  assert.deepEqual(clampToWorkArea({ x: 100, y: 200, ...size }, primary), { x: 100, y: 200 })
  assert.deepEqual(clampToWorkArea({ x: -1000, y: -50, ...size }, left), { x: -1000, y: -50 })
})

test('가장자리에 걸치거나 벗어난 위치는 창 전체가 보이게 옮긴다', () => {
  assert.deepEqual(clampToWorkArea({ x: 1919, y: 1079, ...size }, primary), { x: 1640, y: 720 })
  assert.deepEqual(clampToWorkArea({ x: -279, y: -300, ...size }, primary), { x: 0, y: 25 })
})

test('음수 좌표 보조 모니터에서도 그 모니터 안으로 옮긴다', () => {
  assert.deepEqual(clampToWorkArea({ x: -1700, y: -400, ...size }, left), { x: -1440, y: -100 })
  assert.deepEqual(clampToWorkArea({ x: -10, y: 790, ...size }, left), { x: -280, y: 440 })
})

test('작업 영역이 창보다 작으면 왼쪽 위를 맞춘다', () => {
  const tiny = { x: 10, y: 20, width: 200, height: 200 }
  assert.deepEqual(clampToWorkArea({ x: 500, y: 500, ...size }, tiny), { x: 10, y: 20 })
})
