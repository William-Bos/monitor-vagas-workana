// Telas e rotas OAuth que o Claude usa ao adicionar o conector.
import { clienteAceita, criarCodigo, registrarCliente, renovar, trocarCodigo } from '../lib/oauth.js'
import { bloqueado, ipDe, registrarTentativa, senhaConfere } from '../lib/sessao.js'
import { json } from '../lib/http.js'

export const origem = (req: Request) => new URL(req.url).origin

export function metadadosRecurso(req: Request): Response {
  return json({
    resource: `${origem(req)}/mcp`,
    authorization_servers: [origem(req)],
    bearer_methods_supported: ['header'],
    resource_name: 'Monitor de vagas Workana',
  })
}

export function metadadosAutorizacao(req: Request): Response {
  const o = origem(req)
  return json({
    issuer: o,
    authorization_endpoint: `${o}/oauth/authorize`,
    token_endpoint: `${o}/oauth/token`,
    registration_endpoint: `${o}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['vagas'],
  })
}

const erroOAuth = (codigo: string, descricao: string, status = 400) => json({ error: codigo, error_description: descricao }, status)

export async function registrar(req: Request): Promise<Response> {
  let corpo: { client_name?: string; redirect_uris?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return erroOAuth('invalid_client_metadata', 'JSON inválido')
  }
  const uris = Array.isArray(corpo.redirect_uris) ? corpo.redirect_uris.filter((u): u is string => typeof u === 'string') : []
  const id = await registrarCliente(typeof corpo.client_name === 'string' ? corpo.client_name : null, uris)
  if (!id) return erroOAuth('invalid_redirect_uri', 'Só é aceito voltar para o Claude')
  return json(
    {
      client_id: id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      redirect_uris: uris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    201,
  )
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function pagina(campos: Record<string, string>, mensagem = ''): Response {
  const ocultos = Object.entries(campos)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join('')
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar o Claude</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#020617;color:#e2e8f0;font-family:system-ui,sans-serif}
main{width:min(92vw,380px);padding:28px;border:1px solid #1e293b;border-radius:24px;background:#0f172a}
h1{font-size:20px;margin:0 0 8px}p{color:#94a3b8;font-size:14px;line-height:1.5}
input[type=password]{width:100%;box-sizing:border-box;margin:12px 0;padding:12px 14px;border-radius:12px;border:1px solid #334155;background:#020617;color:#e2e8f0;font-size:16px}
button{width:100%;padding:12px;border:0;border-radius:12px;background:#10b981;color:#020617;font-weight:600;font-size:15px}
.erro{color:#fda4af}</style></head><body><main>
<h1>Conectar o Claude ao Monitor de vagas</h1>
<p>O Claude vai poder ler as vagas, gravar notas, análises e relatórios. Digite a senha do app para liberar.</p>
${mensagem ? `<p class="erro">${esc(mensagem)}</p>` : ''}
<form method="post" action="/oauth/authorize">${ocultos}
<input type="password" name="senha" placeholder="Senha do app" autocomplete="current-password" required autofocus>
<button type="submit">Permitir</button></form>
<p>Voltará para: ${esc(new URL(campos.redirect_uri).host)}</p></main></body></html>`
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://claude.ai https://claude.com http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'" },
  })
}

const CAMPOS = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource'] as const

async function lerCampos(fonte: URLSearchParams) {
  const campos: Record<string, string> = {}
  for (const c of CAMPOS) {
    const v = fonte.get(c)
    if (v != null) campos[c] = v
  }
  if (campos.response_type !== 'code') return { erro: 'response_type precisa ser code' }
  if (!campos.code_challenge || campos.code_challenge_method !== 'S256') return { erro: 'PKCE S256 é obrigatório' }
  if (!campos.client_id || !campos.redirect_uri || !(await clienteAceita(campos.client_id, campos.redirect_uri))) {
    return { erro: 'Cliente ou endereço de retorno desconhecido' }
  }
  return { campos }
}

export async function autorizar(req: Request): Promise<Response> {
  if (req.method === 'GET') {
    const r = await lerCampos(new URL(req.url).searchParams)
    if ('erro' in r) return new Response(r.erro, { status: 400 })
    return pagina(r.campos!)
  }
  const form = new URLSearchParams(await req.text())
  const r = await lerCampos(form)
  if ('erro' in r) return new Response(r.erro, { status: 400 })
  const campos = r.campos!
  const ip = ipDe(req)
  if (await bloqueado(ip)) return pagina(campos, 'Muitas tentativas. Espere 15 minutos.')
  const ok = senhaConfere(form.get('senha') ?? '')
  await registrarTentativa(ip, ok)
  if (!ok) return pagina(campos, 'Senha errada')
  const codigo = await criarCodigo(campos.client_id, campos.redirect_uri, campos.code_challenge)
  const volta = new URL(campos.redirect_uri)
  volta.searchParams.set('code', codigo)
  if (campos.state) volta.searchParams.set('state', campos.state)
  volta.searchParams.set('iss', origem(req))
  return new Response(null, { status: 302, headers: { Location: volta.toString(), 'Cache-Control': 'no-store' } })
}

export async function token(req: Request): Promise<Response> {
  const tipo = req.headers.get('content-type') ?? ''
  const form = tipo.includes('application/json')
    ? new URLSearchParams(Object.entries((await req.json().catch(() => ({}))) as Record<string, string>))
    : new URLSearchParams(await req.text())
  const grant = form.get('grant_type')
  if (grant === 'authorization_code') {
    const t = await trocarCodigo(form.get('code') ?? '', form.get('client_id') ?? '', form.get('redirect_uri') ?? '', form.get('code_verifier') ?? '')
    return t ? json(t) : erroOAuth('invalid_grant', 'Código inválido ou vencido')
  }
  if (grant === 'refresh_token') {
    const t = await renovar(form.get('refresh_token') ?? '', form.get('client_id'))
    return t ? json(t) : erroOAuth('invalid_grant', 'Renovação inválida ou vencida')
  }
  return erroOAuth('unsupported_grant_type', 'Use authorization_code ou refresh_token')
}
