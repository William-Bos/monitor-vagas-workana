import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NaoAutorizado } from './api'
import App from './App'
import './estilo.css'

function irParaLogin(e: unknown) {
  if (e instanceof NaoAutorizado && location.pathname !== '/entrar') {
    location.href = `/entrar?volta=${encodeURIComponent(location.pathname)}`
  }
}

const cliente = new QueryClient({
  queryCache: new QueryCache({ onError: irParaLogin }),
  mutationCache: new MutationCache({ onError: irParaLogin }),
  defaultOptions: { queries: { retry: (n, e) => !(e instanceof NaoAutorizado) && n < 2, staleTime: 15_000 } },
})

// Tira a tela de abertura depois de 1 segundo desde que o app começou a abrir.
const abertura = document.getElementById('abertura')
if (abertura) {
  setTimeout(() => {
    abertura.style.opacity = '0'
    setTimeout(() => abertura.remove(), 260)
  }, Math.max(0, 1000 - performance.now()))
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
