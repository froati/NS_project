// 서버 입력 규칙 테스트 (DB 없이 실행). 실행: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_PHOTO_BYTES, MESSAGES, normalizeStop, normalizeBus, validateSearch,
  detectImageType, parsePhoto, validatePlatformText, checkAdminPassword,
} from '../rules.js'

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const JPG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0])

test('F-01: 정류장 이름은 공백을 무시한다', () => {
  assert.equal(normalizeStop(' 서울역 버스환승센터 '), '서울역버스환승센터')
  assert.equal(normalizeStop(undefined), '')
})

test('F-01: 버스 번호 앞뒤 공백은 무시된다 (" 9707 " = "9707")', () => {
  assert.equal(normalizeBus(' 9707 '), '9707')
  assert.equal(normalizeBus('n16'), 'N16')
})

test('F-01: 둘 중 하나라도 비면 입력 안내', () => {
  assert.equal(validateSearch('', '9707').error, MESSAGES.missingInput)
  assert.equal(validateSearch('서울역', '   ').error, MESSAGES.missingInput)
  assert.deepEqual(validateSearch('서울역', ' 9707 '), { stop: '서울역', bus: '9707' })
})

test('F-03: 사진 형식은 파일 첫 바이트로 판단한다', () => {
  assert.equal(detectImageType(PNG_HEAD), 'image/png')
  assert.equal(detectImageType(JPG_HEAD), 'image/jpeg')
  assert.equal(detectImageType(Buffer.from('GIF89a')), null)
})

test('F-03: jpg/png가 아니면 415, 1MB를 넘으면 413', () => {
  assert.equal(parsePhoto(Buffer.from('hello').toString('base64')).status, 415)
  const big = Buffer.concat([PNG_HEAD, Buffer.alloc(MAX_PHOTO_BYTES)])
  assert.equal(parsePhoto(big.toString('base64')).status, 413)
  const ok = parsePhoto('data:image/png;base64,' + PNG_HEAD.toString('base64'))
  assert.equal(ok.type, 'image/png')
  // 경계: 정확히 1MB는 통과
  const edge = Buffer.concat([JPG_HEAD, Buffer.alloc(MAX_PHOTO_BYTES - JPG_HEAD.length)])
  assert.equal(parsePhoto(edge.toString('base64')).type, 'image/jpeg')
})

test('F-03: 승차 위치 이름과 찾는 방법은 비면 안 된다', () => {
  assert.ok(validatePlatformText({ label: ' ', guide: '편의점 옆' }).error)
  assert.ok(validatePlatformText({ label: '역 쪽', guide: '' }).error)
  assert.deepEqual(validatePlatformText({ label: ' 역 쪽 ', guide: '편의점 옆' }), { label: '역 쪽', guide: '편의점 옆' })
  assert.deepEqual(validatePlatformText({ guide: '출구 앞' }, { partial: true }), { guide: '출구 앞' })
})

test('F-03: 관리자 비밀번호가 틀리면 401, 서버에 설정이 없으면 503', () => {
  assert.equal(checkAdminPassword('secret', 'secret').ok, true)
  assert.equal(checkAdminPassword('wrong', 'secret').status, 401)
  assert.equal(checkAdminPassword(undefined, 'secret').status, 401)
  assert.equal(checkAdminPassword('anything', '').status, 503)
})
