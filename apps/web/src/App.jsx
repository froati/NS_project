// 화면 전환: 주소 끝이 #admin 이면 관리자 화면(S3), 아니면 찾기 화면(S1·S2)
import { useEffect, useState } from 'react'
import SearchPage from './SearchPage.jsx'
import AdminPage from './AdminPage.jsx'
import StatusBar from './StatusBar.jsx'

const isAdminHash = () => location.hash === '#admin'

export default function App() {
  const [admin, setAdmin] = useState(isAdminHash())
  useEffect(() => {
    const onHash = () => setAdmin(isAdminHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return (
    <>
      <main className="app">{admin ? <AdminPage /> : <SearchPage />}</main>
      <StatusBar />
    </>
  )
}
