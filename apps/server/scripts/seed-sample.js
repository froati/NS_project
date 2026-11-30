// 개발용 임시 데이터. 실제 서울역 정보가 아니다.
// 현장 확인 전(2026-12-02 이전)에 F-01~F-03을 만들고 시험하려고 넣는다.
// 실제 데이터는 관리자 화면(S3)으로 넣고, 그 전에 이 임시 데이터는 관리자 화면에서 지운다.
// 로컬 Docker DB에서만 실행된다. (Neon에 임시 데이터가 들어가지 않게)
import { deflateSync } from 'node:zlib'
import { makePool, dbInfo } from '../db.js'

const info = dbInfo()
if (!info.local) {
  console.error(`임시 데이터는 로컬 DB에서만 넣습니다. 지금 DB: ${info.location}`)
  process.exit(1)
}

// 단색 PNG를 만든다 (사진 자리 확인용). 외부 라이브러리 없이 PNG 형식을 직접 쓴다.
function crc32(buf) {
  let c, crc = 0xffffffff
  for (const b of buf) {
    c = (crc ^ b) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function solidPng(width, height, [r, g, b]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 2 // 8비트, RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(width).fill([r, g, b]).flat())])
  const raw = Buffer.concat(Array(height).fill(row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

const SAMPLE = [
  {
    label: '역 쪽 승차대 (임시)',
    guide: '임시 데이터입니다. 실제 위치는 현장 확인 후 입력합니다',
    color: [120, 160, 220],
    routes: [['101', '임시 · 직진'], ['102', '임시 · 직진']],
  },
  {
    label: '건너편 승차대 (임시)',
    guide: '임시 데이터입니다. 실제 위치는 현장 확인 후 입력합니다',
    color: [220, 170, 120],
    routes: [['201', '임시 · 우회'], ['102', '임시 · 반대 방향']],
  },
]

const pool = makePool()
const client = await pool.connect()
try {
  await client.query('BEGIN')
  const stop = await client.query("SELECT id FROM stops WHERE name = '서울역버스환승센터'")
  if (!stop.rowCount) throw Error('정류장이 없습니다. 먼저 npm run migrate 를 실행하세요')
  await client.query("DELETE FROM platforms WHERE label LIKE '%(임시)'")
  for (const p of SAMPLE) {
    const r = await client.query(
      `INSERT INTO platforms (stop_id, label, guide, photo, photo_type)
       VALUES ($1, $2, $3, $4, 'image/png') RETURNING id`,
      [stop.rows[0].id, p.label, p.guide, solidPng(320, 200, p.color)])
    for (const [bus, direction] of p.routes) {
      await client.query('INSERT INTO routes (platform_id, bus_number, direction) VALUES ($1, $2, $3)',
        [r.rows[0].id, bus, direction])
    }
  }
  await client.query('COMMIT')
  console.log('임시 데이터를 넣었습니다: 승차 위치 2곳, 버스 101 · 102 · 201 (102는 두 곳에 연결)')
} catch (e) {
  await client.query('ROLLBACK')
  console.error(e.message); process.exitCode = 1
} finally {
  client.release(); await pool.end()
}
