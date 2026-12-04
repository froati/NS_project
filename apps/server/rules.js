// 입력 검사 규칙. DB 없이 테스트할 수 있도록 순수 함수로만 둔다. (tests/rules.test.js)
import { timingSafeEqual } from 'node:crypto'

export const MAX_PHOTO_BYTES = 1024 * 1024 // 1MB (02_spec.md F-03)

export const MESSAGES = Object.freeze({
  missingInput: '정류장 이름과 버스 번호를 모두 입력해 주세요',
  stopNotFound: '아직 안내하지 않는 정류장이에요. 지금은 서현역 서울 방면 정류장만 안내해요',
  busNotFound: (stop, bus) => `${stop}에서 ${bus}번 버스 정보를 찾지 못했어요. 번호를 확인해 주세요`,
  serverError: '잠시 후 다시 시도해 주세요',
  wrongPassword: '관리자 비밀번호가 맞지 않아요',
  noAdminPassword: '서버에 관리자 비밀번호가 설정되지 않았어요',
  badPhoto: '1MB 이하의 jpg 또는 png만 올릴 수 있어요',
  duplicateRoute: '이미 연결된 버스예요',
})

// 정류장 이름: 공백을 모두 뺀다. "서울역 버스환승센터" = "서울역버스환승센터"
export function normalizeStop(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, '') : ''
}

// 버스 번호: 앞뒤 공백과 가운데 공백을 빼고 영문은 대문자로. " n16 " = "N16"
export function normalizeBus(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : ''
}

// F-01 입력 검사. 둘 중 하나라도 비면 error
export function validateSearch(stop, bus) {
  const s = normalizeStop(stop)
  const b = normalizeBus(bus)
  if (!s || !b) return { error: MESSAGES.missingInput }
  return { stop: s, bus: b }
}

// 사진 파일의 실제 형식을 첫 바이트로 확인한다. 화면이 알려 준 형식은 믿지 않는다.
export function detectImageType(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (buf.length >= 8 && png.every((b, i) => buf[i] === b)) return 'image/png'
  return null
}

// F-03 사진 검사. base64 문자열(data URL 머리말이 있어도 됨)을 받아 { buf, type } 또는 { error, status }
export function parsePhoto(base64) {
  if (typeof base64 !== 'string' || !base64) return { error: MESSAGES.badPhoto, status: 415 }
  const data = base64.replace(/^data:[^;]+;base64,/, '')
  const buf = Buffer.from(data, 'base64')
  if (buf.length === 0) return { error: MESSAGES.badPhoto, status: 415 }
  if (buf.length > MAX_PHOTO_BYTES) return { error: MESSAGES.badPhoto, status: 413 }
  const type = detectImageType(buf)
  if (!type) return { error: MESSAGES.badPhoto, status: 415 }
  return { buf, type }
}

// 승차 위치 글자 검사 (label, guide)
export function validatePlatformText({ label, guide }, { partial = false } = {}) {
  const out = {}
  for (const [key, value, max] of [['label', label, 40], ['guide', guide, 200]]) {
    if (value === undefined && partial) continue
    const text = typeof value === 'string' ? value.trim() : ''
    if (!text) return { error: key === 'label' ? '승차 위치 이름을 입력해 주세요' : '찾는 방법을 입력해 주세요' }
    if (text.length > max) return { error: `${key === 'label' ? '승차 위치 이름' : '찾는 방법'}은 ${max}자 이하로 입력해 주세요` }
    out[key] = text
  }
  return out
}

// 관리자 비밀번호 비교. 길이가 달라도 같은 시간이 걸리게 비교한다.
export function checkAdminPassword(given, expected) {
  if (!expected) return { ok: false, status: 503, error: MESSAGES.noAdminPassword }
  const a = Buffer.from(String(given ?? ''))
  const b = Buffer.from(expected)
  const same = a.length === b.length && timingSafeEqual(a, b)
  return same ? { ok: true } : { ok: false, status: 401, error: MESSAGES.wrongPassword }
}
