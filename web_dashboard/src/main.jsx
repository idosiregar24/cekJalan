import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import PublicReportPage from './components/PublicReportPage.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {window.location.pathname.replace(/\/+$/, '') === '/admin' ||
    window.location.hostname === 'admin.cekjalan.idosiregar.my.id' ? <App /> : <PublicReportPage />}
  </StrictMode>,
)
