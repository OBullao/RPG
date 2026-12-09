import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/grenze-gotisch/500.css'
import '@fontsource/grenze-gotisch/700.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import '@fontsource/courier-prime/400.css'
import '@fontsource/courier-prime/700.css'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// só no modo de desenvolvimento: deixa testes automáticos lerem o estado
if (import.meta.env.DEV) {
  import('./core/store').then((m) => Object.assign(window, { __mesa: m }))
  import('konva').then((k) => Object.assign(window, { Konva: k.default }))
}
