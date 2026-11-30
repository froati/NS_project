// 서버 주소는 여기서만 정한다.
//   내 컴퓨터: .env.development 의 VITE_API_URL (http://localhost:3000)
//   Vercel:    Vercel 환경변수 VITE_API_URL (https://○○.onrender.com) → 넣은 뒤 다시 배포해야 반영된다
// VITE_로 시작하는 값은 브라우저에 공개된다. 관리자 비밀번호 같은 비밀값을 두지 않는다.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

// StatusBar.jsx 가 쓰는 함수 (deploy-lab과 같음)
export async function getJson(path, { signal } = {}) {
  const t0 = performance.now()
  const res = await fetch(API_URL + path, { signal })
  const body = await res.json().catch(() => null)
  return { ok: res.ok, status: res.status, body, ms: Math.round(performance.now() - t0) }
}

// 서버에 요청하고, 실패하면 서버가 보낸 안내 문구로 Error를 던진다
export async function request(path, { method = 'GET', body, adminPassword } = {}) {
  if (!API_URL) throw Object.assign(Error('서버 주소가 없어요. VITE_API_URL을 설정해 주세요'), { status: 0 })
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (adminPassword) headers['X-Admin-Password'] = adminPassword
  let res
  try {
    res = await fetch(API_URL + path, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(90000), // 무료 서버가 깨어나는 데 1분쯤 걸릴 수 있다
    })
  } catch {
    throw Object.assign(Error('잠시 후 다시 시도해 주세요'), { status: 0 })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(Error(data?.error || '잠시 후 다시 시도해 주세요'), { status: res.status, code: data?.code })
  return data
}

// 사진 주소는 서버 기준 경로(/api/...)로 오므로 서버 주소를 붙인다
export const photoSrc = (path) => (path ? API_URL + path : null)
