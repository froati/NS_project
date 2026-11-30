// API 점검: 02_spec.md 완료 조건 중 서버로 확인할 수 있는 것을 실제 요청으로 확인한다.
// 사용:
//   로컬:  npm run check:api                       (임시 데이터가 들어 있어야 한다: npm run seed:sample)
//   배포:  API_BASE=https://○○.onrender.com ADMIN_PASSWORD=... npm run check:api -- --no-sample
// 관리자 점검은 "(점검용)" 승차 위치를 하나 만들었다가 끝에 지운다.
const BASE = (process.env.API_BASE || 'http://localhost:3000').replace(/\/+$/, '')
const ADMIN = process.env.ADMIN_PASSWORD || ''
const useSample = !process.argv.includes('--no-sample')

let pass = 0, fail = 0
function check(name, ok, detail = '') {
  ok ? pass++ : fail++
  console.log(`${ok ? '통과' : '실패'}  ${name}${!ok && detail ? `  → ${detail}` : ''}`)
}
async function call(path, { method = 'GET', body, admin } = {}) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (admin !== undefined) headers['X-Admin-Password'] = admin
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, type: res.headers.get('content-type') || '' }
}
const search = (stop, bus) => call('/api/search?' + new URLSearchParams({ stop, bus }))

console.log(`점검 대상: ${BASE}\n`)

// F-04
const health = await call('/health')
check('F-04 /health 응답', health.status === 200 && health.json?.ok === true, health.status)
const db = await call('/db-check')
check('F-04 /db-check: DB 연결, 표 준비', db.json?.ok === true && db.json?.schemaReady === true, JSON.stringify(db.json))
console.log(`      DB 위치: ${db.json?.location}`)

// F-01 예외 (데이터와 상관없음)
let r = await search('', '101')
check('F-01 빈 입력 → 400 안내', r.status === 400 && r.json?.code === 'MISSING_INPUT')
r = await search('강남역', '101')
check('F-01 없는 정류장 → 404 안내', r.status === 404 && r.json?.code === 'STOP_NOT_FOUND')
r = await search('서울역', 'ZZZ999')
check('F-01 없는 버스 → 404 안내', r.status === 404 && r.json?.code === 'BUS_NOT_FOUND')

if (useSample) {
  // 임시 데이터 기준 (scripts/seed-sample.js)
  const a = await search('서울역', '101')
  const b = await search('서울역버스환승센터', '101')
  check('F-01 "서울역", "서울역버스환승센터" 둘 다 같은 정류장', a.status === 200 && b.status === 200 && a.json.stop.id === b.json.stop.id)
  r = await search(' 서울역 ', ' 101 ')
  check('F-01 앞뒤 공백 무시', r.status === 200 && r.json.bus === '101')
  check('F-02 다른 승차 위치 이름도 함께 온다', a.json?.others?.length >= 1)
  r = await search('서울역', '102')
  check('F-01 한 버스가 두 승차 위치에 서면 둘 다 온다', r.status === 200 && r.json.matches.length === 2)
  const photo = a.json?.matches?.[0]?.photoUrl
  const p = photo ? await call(photo) : { status: 0, type: '' }
  check('F-02 사진 주소가 이미지로 응답', p.status === 200 && p.type.startsWith('image/'), `${p.status} ${p.type}`)
}

// F-03
r = await call('/api/admin/platforms')
check('F-03 비밀번호 없이 관리자 API → 401', r.status === 401, r.status)
r = await call('/api/admin/platforms', { admin: 'wrong-password' })
check('F-03 틀린 비밀번호 → 401', r.status === 401, r.status)

if (!ADMIN) {
  console.log('\nADMIN_PASSWORD가 없어 관리자 등록 점검은 건너뜁니다')
} else {
  const list = await call('/api/admin/platforms', { admin: ADMIN })
  check('F-03 맞는 비밀번호 → 목록', list.status === 200, list.status)
  const stopId = list.json?.stops?.[0]?.id
  // 1x1 PNG
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
  const created = await call('/api/admin/platforms', { method: 'POST', admin: ADMIN, body: { stopId, label: '점검용 승차대 (점검용)', guide: '점검 스크립트가 만들고 지웁니다', photo: png } })
  check('F-03 승차 위치 등록 → 201', created.status === 201, `${created.status} ${created.json?.error}`)
  const id = created.json?.id
  if (id) {
    const route = await call('/api/admin/routes', { method: 'POST', admin: ADMIN, body: { platformId: id, busNumber: 'TEST1', direction: '점검' } })
    check('F-03 버스 연결 → 201', route.status === 201, route.status)
    const dup = await call('/api/admin/routes', { method: 'POST', admin: ADMIN, body: { platformId: id, busNumber: 'test1' } })
    check('F-03 같은 버스 두 번 연결 → 409', dup.status === 409, dup.status)
    r = await search('서울역', 'TEST1')
    check('F-03 등록한 내용이 찾기에 바로 반영', r.status === 200 && r.json.matches[0].id === id)
    const bad = await call(`/api/admin/platforms/${id}`, { method: 'PUT', admin: ADMIN, body: { photo: Buffer.from('not an image').toString('base64') } })
    check('F-03 jpg/png가 아닌 사진 → 415', bad.status === 415, bad.status)
    const big = Buffer.concat([Buffer.from(png, 'base64'), Buffer.alloc(1024 * 1024)]).toString('base64')
    const tooBig = await call(`/api/admin/platforms/${id}`, { method: 'PUT', admin: ADMIN, body: { photo: big } })
    check('F-03 1MB 넘는 사진 → 413', tooBig.status === 413, tooBig.status)
    const del = await call(`/api/admin/platforms/${id}`, { method: 'DELETE', admin: ADMIN })
    check('F-03 승차 위치 삭제 (점검용 정리)', del.status === 200, del.status)
    r = await search('서울역', 'TEST1')
    check('F-03 삭제하면 찾기에서도 사라짐', r.status === 404)
  }
}

console.log(`\n결과: 통과 ${pass} / 실패 ${fail}`)
process.exitCode = fail ? 1 : 0
