import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PwaUpdate } from './PwaUpdate'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <PwaUpdate />
  </StrictMode>,
)
