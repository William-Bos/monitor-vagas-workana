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
