// 화면 점검: 02_spec.md의 화면 완료 조건을 실제 브라우저(Chromium)로 조작해 확인한다.
// Playwright는 이 저장소에 설치하지 않고, 수업 phaser-lab에 설치된 것을 빌려 쓴다.
// 실행 전: 로컬 DB·서버·화면이 켜져 있고 임시 데이터가 들어 있어야 한다 (npm run seed:sample)
// 실행: node apps/web/scripts/ui-check.mjs docs/logs/screenshots
import { createRequire } from 'node:module'
const require = createRequire('C:/NS/phaser-lab/package.json')
const { chromium } = require('playwright')

const OUT = process.argv[2]
const WEB = 'http://localhost:5173'
const results = []
const log = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? '통과' : '실패'}  ${name}${detail ? '  → ' + detail : ''}`) }

const browser = await chromium.launch()
const consoleErrors = []

async function newPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text() + ' @' + (m.location().url || '').replace('http://localhost:', '')) })
  page.on('pageerror', e => consoleErrors.push(String(e)))
  return page
}
async function noHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
}
async function search(page, stop, bus) {
  await page.getByLabel('정류장 이름').fill(stop)
  await page.getByLabel('버스 번호').fill(bus)
  await page.getByRole('button', { name: '타는 쪽 찾기' }).click()
}

// ── 휴대폰 폭 360px ──
const m = await newPage(360, 740)
await m.goto(WEB)
await m.waitForSelector('h1')
await m.getByLabel('버스 번호').fill('')
const disabled = await m.getByRole('button', { name: '타는 쪽 찾기' }).isDisabled()
const hint = await m.getByText('정류장 이름과 버스 번호를 모두 입력해 주세요').isVisible()
log('F-01 빈칸이면 찾기 버튼이 눌리지 않고 안내가 보임', disabled && hint)
await m.screenshot({ path: `${OUT}/1-S1-360.png`, fullPage: true })

// 상태 줄: 서버·DB 연결
await m.waitForFunction(() => document.querySelectorAll('.status .dot.ok').length >= 2, null, { timeout: 15000 }).catch(() => {})
log('상태 줄: 서버와 DB 모두 연결됨', await m.locator('.status .dot.ok').count() >= 2)

await search(m, '서울역', '101')
await m.waitForSelector('text=101번 버스는 여기서 타요')
log('F-01 등록된 버스 → S2로 이동', true)
const img = m.locator('.card img').first()
await img.waitFor()
const loaded = await img.evaluate(el => el.complete && el.naturalWidth > 0)
log('F-02 사진이 보임', loaded)
log('F-02 승차 위치 이름·방향·찾는 방법이 보임',
  await m.getByRole('heading', { name: '역 쪽 승차대 (임시)' }).isVisible() &&
  await m.getByText('가는 방향: 임시 · 직진').isVisible() &&
  await m.locator('.guide').first().isVisible())
log('F-02 다른 승차 위치 이름이 보임', await m.getByText('이쪽이 아니에요: 건너편 승차대 (임시)').isVisible())
log('F-02 360px에서 가로 스크롤 없음', await noHorizontalScroll(m))
const imgBox = await img.boundingBox()
log('F-02 360px에서 사진이 화면 폭 안에 들어감', imgBox && imgBox.x >= 0 && imgBox.x + imgBox.width <= 360, JSON.stringify(imgBox))
await m.screenshot({ path: `${OUT}/2-S2-101-360.png`, fullPage: true })

await m.getByRole('button', { name: '다시 찾기' }).click()
await search(m, '서울역', '102')
await m.waitForSelector('text=102번 버스는 여기서 타요')
log('F-01 두 곳에 서는 버스 → 두 곳 모두와 방향 안내', await m.locator('.card').count() === 2 && await m.getByText('가는 방향을 확인해 주세요').isVisible())
await m.screenshot({ path: `${OUT}/3-S2-102-360.png`, fullPage: true })

await m.getByRole('button', { name: '다시 찾기' }).click()
await search(m, '서울역', '999')
const busErr = m.getByText('서울역버스환승센터에서 999번 버스 정보를 찾지 못했어요. 번호를 확인해 주세요')
await busErr.waitFor({ timeout: 5000 }).catch(() => {})
log('F-01 없는 버스 → 안내 문구', await busErr.isVisible())
await search(m, '강남역', '101')
const stopErr = m.getByText('아직 안내하지 않는 정류장이에요. 지금은 서울역 환승 정류장만 안내해요')
await stopErr.waitFor({ timeout: 5000 }).catch(() => {})
log('F-01 없는 정류장 → 안내 문구', await stopErr.isVisible())
await m.screenshot({ path: `${OUT}/4-S1-error-360.png`, fullPage: true })

// 사진을 못 불러오는 경우: 사진 요청만 막는다
const broken = await newPage(360, 740)
await broken.route('**/api/platforms/*/photo*', r => r.abort())
await broken.goto(WEB)
await search(broken, '서울역', '201')
await broken.waitForSelector('text=201번 버스는 여기서 타요')
const missing = broken.getByText('사진을 불러오지 못했어요')
await missing.waitFor({ timeout: 5000 }).catch(() => {})
log('F-02 사진을 못 불러와도 안내와 찾는 방법이 보임', await missing.isVisible() && await broken.locator('.guide').isVisible())
await broken.screenshot({ path: `${OUT}/5-S2-photo-broken-360.png`, fullPage: true })

// 서버 오류: 찾기 요청을 503으로 바꾼다
const down = await newPage(360, 740)
await down.route('**/api/search*', r => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '잠시 후 다시 시도해 주세요' }) }))
await down.goto(WEB)
await search(down, '서울역', '101')
const downErr = down.getByText('잠시 후 다시 시도해 주세요')
await downErr.waitFor({ timeout: 5000 }).catch(() => {})
log('F-01 서버 오류 → "잠시 후 다시 시도해 주세요"', await downErr.isVisible())

// ── 관리자 화면 ──
const a = await newPage(360, 740)
await a.goto(WEB + '/#admin')
await a.getByLabel('관리자 비밀번호').fill('wrong')
await a.getByRole('button', { name: '확인', exact: true }).click()
const wrong = a.getByText('관리자 비밀번호가 맞지 않아요')
await wrong.waitFor({ timeout: 5000 }).catch(() => {})
log('F-03 틀린 비밀번호 → 안내, 관리 화면 안 열림', await wrong.isVisible() && !(await a.getByText('승차 위치 관리').isVisible()))
await a.getByLabel('관리자 비밀번호').fill('local-admin')
await a.getByRole('button', { name: '확인', exact: true }).click()
await a.waitForSelector('text=승차 위치 관리')
await a.waitForSelector('text=역 쪽 승차대 (임시)').catch(() => {})
log('F-03 맞는 비밀번호 → 승차 위치 목록', await a.locator('article.card').count() >= 2)
log('F-03 관리자 화면 360px 가로 스크롤 없음', await noHorizontalScroll(a))
await a.screenshot({ path: `${OUT}/6-S3-admin-360.png`, fullPage: true })

// 버스 연결 추가 → 찾기 반영 → 삭제 (화면으로)
const first = a.locator('article.card').first()
await first.getByLabel('버스 번호').fill('ui77')
await first.getByLabel('가는 방향').fill('화면 점검')
await first.getByRole('button', { name: '연결' }).click()
await a.waitForSelector('text=버스를 연결했어요')
const s = await newPage(360, 740)
await s.goto(WEB)
await search(s, '서울역', 'UI77')
const reflected = await s.waitForSelector('text=UI77번 버스는 여기서 타요', { timeout: 5000 }).then(() => true).catch(() => false)
log('F-03 화면에서 연결한 버스가 찾기에 바로 반영', reflected)
await first.locator('li', { hasText: 'UI77' }).getByRole('button', { name: '삭제' }).click()
await a.waitForSelector('text=UI77번 연결을 지웠어요')
log('F-03 화면에서 버스 연결 삭제', true)

// 새로 고침해도 같은 탭이면 비밀번호 유지 (sessionStorage)
await a.reload()
const kept = await a.waitForSelector('text=승차 위치 관리', { timeout: 5000 }).then(() => true).catch(() => false)
log('F-03 같은 탭에서 새로 고침하면 다시 묻지 않음', kept)

// ── 데스크톱 폭 ──
const d = await newPage(1280, 800)
await d.goto(WEB)
await search(d, '서울역', '101')
await d.waitForSelector('text=101번 버스는 여기서 타요')
await d.screenshot({ path: `${OUT}/7-S2-desktop.png`, fullPage: true })

log('브라우저 콘솔 오류 없음', consoleErrors.length === 0, consoleErrors.join(' | '))
await browser.close()
const failed = results.filter(r => !r.ok).length
console.log(`\n결과: 통과 ${results.length - failed} / 실패 ${failed}`)
process.exitCode = failed ? 1 : 0
