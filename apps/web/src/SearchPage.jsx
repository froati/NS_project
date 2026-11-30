// S1 찾기 → S2 결과 (02_spec.md F-01, F-02)
import { useState } from 'react'
import { request, photoSrc } from './api.js'

const MISSING = '정류장 이름과 버스 번호를 모두 입력해 주세요'

export default function SearchPage() {
  const [stop, setStop] = useState('서울역')
  const [bus, setBus] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const ready = stop.trim() !== '' && bus.trim() !== ''

  async function search(e) {
    e.preventDefault()
    if (!ready) { setError(MISSING); return }
    setBusy(true); setError('')
    try {
      const q = new URLSearchParams({ stop: stop.trim(), bus: bus.trim() })
      setResult(await request(`/api/search?${q}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (result) return <ResultView result={result} onBack={() => setResult(null)} />

  return (
    <section>
      <p className="eyebrow">서울역 환승 정류장</p>
      <h1>내 버스, 어느 쪽에서 타요?</h1>
      <p className="lead">정류장 이름과 버스 번호를 넣으면 타는 쪽 사진을 보여 드려요.</p>
      <form onSubmit={search} className="search">
        <label>
          정류장 이름
          <input value={stop} onChange={e => setStop(e.target.value)} placeholder="예: 서울역" />
        </label>
        <label>
          버스 번호
          <input value={bus} onChange={e => setBus(e.target.value)} placeholder="예: 9707" inputMode="text" />
        </label>
        <button type="submit" disabled={!ready || busy}>{busy ? '찾는 중…' : '타는 쪽 찾기'}</button>
        {!ready && <p className="hint">{MISSING}</p>}
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      <p className="admin-link"><a href="#admin">관리자</a></p>
    </section>
  )
}

function ResultView({ result, onBack }) {
  return (
    <section>
      <p className="eyebrow">{result.stop.name}</p>
      <h1>{result.bus}번 버스는 여기서 타요</h1>
      {result.matches.length > 1 && (
        <p className="lead">이 버스는 승차 위치 {result.matches.length}곳에 서요. 가는 방향을 확인해 주세요.</p>
      )}
      {result.matches.map(m => <PlatformCard key={m.id} platform={m} />)}
      {result.others.length > 0 && (
        <p className="others">
          이쪽이 아니에요: {result.others.map(o => o.label).join(', ')}
        </p>
      )}
      <button type="button" className="secondary" onClick={onBack}>다시 찾기</button>
    </section>
  )
}

function PlatformCard({ platform }) {
  const [broken, setBroken] = useState(false)
  const src = photoSrc(platform.photoUrl)
  return (
    <article className="card">
      {src && !broken
        ? <img src={src} alt={`${platform.label} 사진`} onError={() => setBroken(true)} />
        : <div className="photo-missing">사진을 불러오지 못했어요</div>}
      <h2>{platform.label}</h2>
      {platform.direction && <p className="direction">가는 방향: {platform.direction}</p>}
      <p className="guide">{platform.guide}</p>
    </article>
  )
}
