// S3 관리자: 승차 위치(사진·설명)와 버스 번호를 등록·수정·삭제 (02_spec.md F-03)
// 비밀번호는 sessionStorage에 둔다 → 브라우저 탭을 닫으면 사라져서 다시 입력해야 한다
import { useEffect, useState } from 'react'
import { request, photoSrc } from './api.js'

const KEY = 'admin-password'
const MAX_PHOTO_BYTES = 1024 * 1024
const PHOTO_ERROR = '1MB 이하의 jpg 또는 png만 올릴 수 있어요'

function readSaved() { try { return sessionStorage.getItem(KEY) || '' } catch { return '' } }
function save(value) { try { value ? sessionStorage.setItem(KEY, value) : sessionStorage.removeItem(KEY) } catch { /* 저장 못 해도 이번 화면에서는 쓴다 */ } }

// 파일을 base64 data URL로 읽는다. 크기와 형식은 서버에서도 다시 검사한다
function readPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > MAX_PHOTO_BYTES) return reject(Error(PHOTO_ERROR))
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('사진을 읽지 못했어요'))
    reader.readAsDataURL(file)
  })
}

export default function AdminPage() {
  const [password, setPassword] = useState(readSaved())
  const [authed, setAuthed] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const call = (path, options = {}) => request(path, { ...options, adminPassword: password })

  async function load() {
    try { setData(await call('/api/admin/platforms')); setError('') }
    catch (e) { handleError(e) }
  }
  function handleError(e) {
    if (e.status === 401 || e.status === 503 && e.message.includes('관리자')) { setAuthed(false); save('') }
    setError(e.message)
  }
  async function login(e) {
    e?.preventDefault()
    try {
      await call('/api/admin/check')
      save(password); setAuthed(true); setError('')
    } catch (err) { handleError(err) }
  }
  // 저장된 비밀번호가 있으면 바로 확인
  useEffect(() => { if (password) login() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (authed) load() }, [authed]) // eslint-disable-line react-hooks/exhaustive-deps

  // 작업 하나를 실행하고 목록을 다시 불러온다
  async function run(action, doneText) {
    setNotice(''); setError('')
    try { await action(); setNotice(doneText); await load() }
    catch (e) { handleError(e) }
  }

  if (!authed) {
    return (
      <section>
        <p className="eyebrow">관리자</p>
        <h1>관리자 확인</h1>
        <form onSubmit={login} className="search">
          <label>
            관리자 비밀번호
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button type="submit" disabled={!password}>확인</button>
        </form>
        {error && <p role="alert" className="error">{error}</p>}
        <p className="admin-link"><a href="#">찾기 화면으로</a></p>
      </section>
    )
  }

  return (
    <section>
      <p className="eyebrow">관리자</p>
      <h1>승차 위치 관리</h1>
      <p className="lead">사진에 알아볼 수 있는 얼굴이 있으면 가린 뒤 올려 주세요.</p>
      {notice && <p className="notice">{notice}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {data && (
        <>
          <NewPlatform stops={data.stops} onSubmit={body => run(() => call('/api/admin/platforms', { method: 'POST', body }), '승차 위치를 등록했어요')} />
          {data.platforms.length === 0 && <p className="hint">아직 등록한 승차 위치가 없어요.</p>}
          {data.platforms.map(p => (
            <PlatformAdmin
              key={p.id}
              platform={p}
              onUpdate={body => run(() => call(`/api/admin/platforms/${p.id}`, { method: 'PUT', body }), '수정했어요')}
              onDelete={() => confirm(`"${p.label}"과 연결된 버스를 모두 지울까요?`) &&
                run(() => call(`/api/admin/platforms/${p.id}`, { method: 'DELETE' }), '승차 위치를 지웠어요')}
              onAddRoute={body => run(() => call('/api/admin/routes', { method: 'POST', body: { ...body, platformId: p.id } }), '버스를 연결했어요')}
              onDeleteRoute={r => run(() => call(`/api/admin/routes/${r.id}`, { method: 'DELETE' }), `${r.busNumber}번 연결을 지웠어요`)}
            />
          ))}
        </>
      )}
      <p className="admin-link">
        <a href="#">찾기 화면으로</a> · <button type="button" className="link" onClick={() => { save(''); setPassword(''); setAuthed(false) }}>나가기</button>
      </p>
    </section>
  )
}

function NewPlatform({ stops, onSubmit }) {
  const [stopId, setStopId] = useState(stops[0]?.id ?? '')
  const [label, setLabel] = useState('')
  const [guide, setGuide] = useState('')
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); setError('')
    try {
      const photo = file ? await readPhoto(file) : undefined
      await onSubmit({ stopId: Number(stopId), label, guide, photo })
      setLabel(''); setGuide(''); setFile(null); e.target.reset()
    } catch (err) { setError(err.message) }
  }
  return (
    <form onSubmit={submit} className="card admin-form">
      <h2>새 승차 위치</h2>
      <label>정류장
        <select value={stopId} onChange={e => setStopId(e.target.value)}>
          {stops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label>승차 위치 이름 <input value={label} onChange={e => setLabel(e.target.value)} placeholder="예: 역 쪽 승차대" /></label>
      <label>찾는 방법 <textarea value={guide} onChange={e => setGuide(e.target.value)} placeholder="예: 지하철 1번 출구로 나와 바로 앞, 편의점 옆" /></label>
      <label>사진 (jpg/png, 1MB 이하) <input type="file" accept="image/jpeg,image/png" onChange={e => setFile(e.target.files[0] || null)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" disabled={!label.trim() || !guide.trim()}>등록</button>
    </form>
  )
}

function PlatformAdmin({ platform, onUpdate, onDelete, onAddRoute, onDeleteRoute }) {
  const [label, setLabel] = useState(platform.label)
  const [guide, setGuide] = useState(platform.guide)
  const [bus, setBus] = useState('')
  const [direction, setDirection] = useState('')
  const [error, setError] = useState('')
  const src = photoSrc(platform.photoUrl)

  async function changePhoto(e) {
    setError('')
    const file = e.target.files[0]
    if (!file) return
    try { await onUpdate({ photo: await readPhoto(file) }) } catch (err) { setError(err.message) }
    e.target.value = ''
  }
  function addRoute(e) {
    e.preventDefault()
    onAddRoute({ busNumber: bus, direction }); setBus(''); setDirection('')
  }

  return (
    <article className="card admin-form">
      <h2>{platform.label}</h2>
      {src ? <img src={src} alt={`${platform.label} 사진`} /> : <div className="photo-missing">사진 없음</div>}
      <label>사진 바꾸기 <input type="file" accept="image/jpeg,image/png" onChange={changePhoto} /></label>
      <label>승차 위치 이름 <input value={label} onChange={e => setLabel(e.target.value)} /></label>
      <label>찾는 방법 <textarea value={guide} onChange={e => setGuide(e.target.value)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row">
        <button type="button" onClick={() => onUpdate({ label, guide })} disabled={label === platform.label && guide === platform.guide}>글 저장</button>
        <button type="button" className="danger" onClick={onDelete}>승차 위치 삭제</button>
      </div>

      <h3>연결된 버스</h3>
      {platform.routes.length === 0 && <p className="hint">연결된 버스가 없어요.</p>}
      <ul className="routes">
        {platform.routes.map(r => (
          <li key={r.id}>
            <strong>{r.busNumber}</strong> {r.direction && <span>· {r.direction}</span>}
            <button type="button" className="link danger" onClick={() => onDeleteRoute(r)}>삭제</button>
          </li>
        ))}
      </ul>
      <form onSubmit={addRoute} className="row">
        <input value={bus} onChange={e => setBus(e.target.value)} placeholder="버스 번호" aria-label="버스 번호" />
        <input value={direction} onChange={e => setDirection(e.target.value)} placeholder="가는 방향" aria-label="가는 방향" />
        <button type="submit" disabled={!bus.trim()}>연결</button>
      </form>
    </article>
  )
}
