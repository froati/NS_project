// API 서버. 경로와 동작은 docs/02_spec.md "API 목록"을 따른다.
import express from 'express'
import { makePool, dbInfo, dbError } from './db.js'
import { MESSAGES, validateSearch, parsePhoto, validatePlatformText, checkAdminPassword, normalizeBus } from './rules.js'

const app = express()
const pool = makePool()
const info = dbInfo()
const PORT = Number(process.env.PORT || 3000)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || ''
const origins = (process.env.ALLOWED_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim().replace(/\/+$/, ''))
const startedAt = new Date().toISOString()

app.disable('x-powered-by')

// CORS: 허락한 화면 주소(ALLOWED_ORIGIN)에서 온 요청만 브라우저가 읽을 수 있게 한다
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (['/health', '/db-check'].includes(req.path)) res.set('Access-Control-Allow-Origin', '*')
  else if (origins.includes(req.get('Origin'))) {
    res.set('Access-Control-Allow-Origin', req.get('Origin'))
    res.set('Vary', 'Origin')
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.set('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Password')
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})

// 사진은 base64로 오므로 관리자 경로만 크게 받는다 (1MB 사진 → base64 약 1.4MB)
app.use('/api/admin', express.json({ limit: '2mb' }))
app.use(express.json({ limit: '8kb' }))

function needDb() {
  if (!pool) throw Object.assign(Error('DATABASE_URL 없음'), { code: 'NO_DB' })
}
function fail(res, e) {
  console.error('[오류]', e.code || '', e.message)
  res.status(503).json({ error: MESSAGES.serverError, reason: dbError(e) })
}
const photoUrl = (id, updatedAt) => `/api/platforms/${id}/photo?v=${new Date(updatedAt).getTime()}`

// ── F-04 점검 ──
app.get('/health', (req, res) => res.json({
  ok: true,
  commit: process.env.RENDER_GIT_COMMIT || null,
  adminConfigured: Boolean(ADMIN_PASSWORD),
  startedAt,
}))

app.get('/db-check', async (req, res) => {
  try {
    needDb()
    await pool.query('SELECT 1')
    const r = await pool.query("SELECT to_regclass('public.routes') IS NOT NULL AS ready")
    res.json({ ok: true, location: info.location, host: info.host, schemaReady: r.rows[0].ready })
  } catch (e) { res.status(503).json({ ok: false, location: info.location, reason: dbError(e) }) }
})

// ── F-01, F-02 찾기 ──
app.get('/api/search', async (req, res) => {
  const v = validateSearch(req.query.stop, req.query.bus)
  if (v.error) return res.status(400).json({ error: v.error, code: 'MISSING_INPUT' })
  try {
    needDb()
    const stop = await pool.query(
      `SELECT id, name FROM stops
       WHERE regexp_replace(name, '\\s', '', 'g') = $1 OR $1 = ANY(aliases)
       LIMIT 1`, [v.stop])
    if (!stop.rowCount) return res.status(404).json({ error: MESSAGES.stopNotFound, code: 'STOP_NOT_FOUND' })
    const s = stop.rows[0]

    const platforms = await pool.query(
      `SELECT p.id, p.label, p.guide, p.photo IS NOT NULL AS has_photo, p.updated_at,
              r.bus_number, r.direction
       FROM platforms p
       LEFT JOIN routes r ON r.platform_id = p.id AND upper(r.bus_number) = $2
       WHERE p.stop_id = $1
       ORDER BY p.id`, [s.id, v.bus])

    const matches = platforms.rows.filter(p => p.bus_number)
    if (!matches.length) {
      return res.status(404).json({ error: MESSAGES.busNotFound(s.name, v.bus), code: 'BUS_NOT_FOUND' })
    }
    // 같은 버스가 두 승차 위치에 서는 경우도 있어서 matches는 배열이다 (02_spec.md F-01)
    res.json({
      stop: { id: s.id, name: s.name },
      bus: v.bus,
      matches: matches.map(p => ({
        id: p.id, label: p.label, guide: p.guide, direction: p.direction,
        photoUrl: p.has_photo ? photoUrl(p.id, p.updated_at) : null,
      })),
      // 같은 정류장의 다른 승차 위치: "이쪽이 아니라 저쪽"을 구분하게 한다 (F-02 동작 2)
      others: platforms.rows.filter(p => !p.bus_number).map(p => ({ id: p.id, label: p.label })),
    })
  } catch (e) { fail(res, e) }
})

app.get('/api/platforms/:id/photo', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 번호' })
  try {
    needDb()
    const r = await pool.query('SELECT photo, photo_type FROM platforms WHERE id = $1', [id])
    if (!r.rowCount || !r.rows[0].photo) return res.status(404).json({ error: '사진이 없어요' })
    // 주소에 ?v=수정시각이 붙어 있어서 사진이 바뀌면 주소도 바뀐다. 그래서 캐시해도 된다
    res.set('Cache-Control', 'public, max-age=86400')
    res.type(r.rows[0].photo_type).send(r.rows[0].photo)
  } catch (e) { fail(res, e) }
})

// ── F-03 관리자 ──
// X-Admin-Password 헤더가 ADMIN_PASSWORD와 같을 때만 다음으로 넘긴다
app.use('/api/admin', (req, res, next) => {
  const check = checkAdminPassword(req.get('X-Admin-Password'), ADMIN_PASSWORD)
  if (!check.ok) return res.status(check.status).json({ error: check.error })
  next()
})

app.get('/api/admin/check', (req, res) => res.json({ ok: true }))

app.get('/api/admin/platforms', async (req, res) => {
  try {
    needDb()
    const stops = await pool.query('SELECT id, name FROM stops ORDER BY id')
    const platforms = await pool.query(
      `SELECT id, stop_id, label, guide, photo IS NOT NULL AS has_photo, updated_at FROM platforms ORDER BY id`)
    const routes = await pool.query('SELECT id, platform_id, bus_number, direction FROM routes ORDER BY bus_number')
    res.json({
      stops: stops.rows,
      platforms: platforms.rows.map(p => ({
        id: p.id, stopId: p.stop_id, label: p.label, guide: p.guide,
        photoUrl: p.has_photo ? photoUrl(p.id, p.updated_at) : null,
        routes: routes.rows.filter(r => r.platform_id === p.id)
          .map(r => ({ id: r.id, busNumber: r.bus_number, direction: r.direction })),
      })),
    })
  } catch (e) { fail(res, e) }
})

app.post('/api/admin/platforms', async (req, res) => {
  const text = validatePlatformText(req.body ?? {})
  if (text.error) return res.status(400).json({ error: text.error })
  const stopId = Number(req.body.stopId)
  if (!Number.isInteger(stopId)) return res.status(400).json({ error: '정류장을 선택해 주세요' })
  let photo = { buf: null, type: null }
  if (req.body.photo) {
    photo = parsePhoto(req.body.photo)
    if (photo.error) return res.status(photo.status).json({ error: photo.error })
  }
  try {
    needDb()
    const r = await pool.query(
      `INSERT INTO platforms (stop_id, label, guide, photo, photo_type)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [stopId, text.label, text.guide, photo.buf, photo.type])
    res.status(201).json({ id: r.rows[0].id })
  } catch (e) {
    if (e.code === '23503') return res.status(400).json({ error: '없는 정류장이에요' })
    fail(res, e)
  }
})

app.put('/api/admin/platforms/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 번호' })
  const text = validatePlatformText(req.body ?? {}, { partial: true })
  if (text.error) return res.status(400).json({ error: text.error })
  const sets = [], values = []
  if (text.label) { values.push(text.label); sets.push(`label = $${values.length}`) }
  if (text.guide) { values.push(text.guide); sets.push(`guide = $${values.length}`) }
  if (req.body?.photo) {
    const photo = parsePhoto(req.body.photo)
    if (photo.error) return res.status(photo.status).json({ error: photo.error })
    values.push(photo.buf); sets.push(`photo = $${values.length}`)
    values.push(photo.type); sets.push(`photo_type = $${values.length}`)
  }
  if (req.body?.removePhoto === true && !req.body?.photo) sets.push('photo = NULL', 'photo_type = NULL')
  if (!sets.length) return res.status(400).json({ error: '바꿀 내용이 없어요' })
  try {
    needDb()
    values.push(id)
    const r = await pool.query(
      `UPDATE platforms SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values)
    if (!r.rowCount) return res.status(404).json({ error: '없는 승차 위치예요' })
    res.json({ ok: true })
  } catch (e) { fail(res, e) }
})

app.delete('/api/admin/platforms/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 번호' })
  try {
    needDb()
    const r = await pool.query('DELETE FROM platforms WHERE id = $1', [id])
    if (!r.rowCount) return res.status(404).json({ error: '없는 승차 위치예요' })
    res.json({ ok: true })
  } catch (e) { fail(res, e) }
})

app.post('/api/admin/routes', async (req, res) => {
  const platformId = Number(req.body?.platformId)
  const bus = normalizeBus(req.body?.busNumber)
  const direction = typeof req.body?.direction === 'string' ? req.body.direction.trim().slice(0, 60) : ''
  if (!Number.isInteger(platformId)) return res.status(400).json({ error: '승차 위치를 선택해 주세요' })
  if (!bus || bus.length > 10) return res.status(400).json({ error: '버스 번호를 10자 이하로 입력해 주세요' })
  try {
    needDb()
    const r = await pool.query(
      'INSERT INTO routes (platform_id, bus_number, direction) VALUES ($1, $2, $3) RETURNING id',
      [platformId, bus, direction])
    res.status(201).json({ id: r.rows[0].id })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: MESSAGES.duplicateRoute })
    if (e.code === '23503') return res.status(400).json({ error: '없는 승차 위치예요' })
    fail(res, e)
  }
})

app.delete('/api/admin/routes/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 번호' })
  try {
    needDb()
    const r = await pool.query('DELETE FROM routes WHERE id = $1', [id])
    if (!r.rowCount) return res.status(404).json({ error: '없는 버스 연결이에요' })
    res.json({ ok: true })
  } catch (e) { fail(res, e) }
})

app.use((req, res) => res.status(404).json({ error: '없는 경로예요' }))
// express.json이 보낸 오류: 크기 초과(413) 또는 JSON 형식 오류(400)
app.use((e, req, res, next) => {
  if (e.type === 'entity.too.large') return res.status(413).json({ error: MESSAGES.badPhoto })
  res.status(400).json({ error: 'JSON 형식을 확인해 주세요' })
})

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[서버] ${PORT} / DB: ${info.location} / 관리자 비밀번호: ${ADMIN_PASSWORD ? '설정됨' : '없음'}`)
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(async () => { await pool?.end(); process.exit(0) }))
