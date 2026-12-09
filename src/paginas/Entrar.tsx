import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'

export default function Entrar() {
  const [senha, setSenha] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const navegar = useNavigate()
  const [params] = useSearchParams()

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    try {
      await api.entrar(senha)
      const volta = params.get('volta')
      navegar(volta?.startsWith('/') && !volta.startsWith('//') ? volta : '/', { replace: true })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={entrar} className="mx-auto flex min-h-[80dvh] max-w-sm flex-col justify-center gap-4">
      <img src="/icone.svg" alt="" className="mx-auto size-16" />
      <h1 className="text-center text-2xl font-semibold">Vagas Workana</h1>
      <p className="text-center text-sm text-slate-400">Ferramenta pessoal. Digite sua senha.</p>
      <div className="relative">
        <input
          type={mostrar ? 'text' : 'password'}
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoComplete="current-password"
          autoFocus
          placeholder="Senha"
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 pr-20 outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={() => setMostrar(!mostrar)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs text-slate-400"
        >
          {mostrar ? 'Esconder' : 'Mostrar'}
        </button>
      </div>
      {erro && <p className="text-sm text-rose-400">{erro}</p>}
      <button
        disabled={!senha || enviando}
        className="rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950 disabled:opacity-50"
      >
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
