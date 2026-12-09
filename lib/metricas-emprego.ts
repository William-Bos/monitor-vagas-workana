import { db } from './db.js'
import { avaliarEmprego } from './filtros-emprego.js'
import type { FiltrosEmprego, MetricasEmprego, Modalidade, TipoResposta } from './tipos-emprego.js'

const FUSO = 'America/Sao_Paulo'
const DIAS = 14

export async function calcularMetricasEmprego(filtros: FiltrosEmprego): Promise<MetricasEmprego> {
  const sql = db()
  const linhas = await sql`select titulo, modalidade, status from emprego`
  const porStatus: Record<string, number> = {}
  let combinam = 0
  for (const l of linhas) {
    if (avaliarEmprego({ titulo: l.titulo as string, modalidade: (l.modalidade as Modalidade) ?? null }, filtros).combina) combinam++
    porStatus[l.status as string] = (porStatus[l.status as string] ?? 0) + 1
  }
  const [envio] = await sql`
    select
      count(*) filter (where (enviada_em at time zone ${FUSO})::date = (now() at time zone ${FUSO})::date)::int as hoje,
      count(*) filter (where enviada_em > now() - interval '7 days')::int as d7,
      count(*) filter (where enviada_em > now() - interval '30 days')::int as d30,
      count(*) filter (where gmail_thread is not null)::int as por_email,
      count(*)::int as total,
      count(*) filter (where exists (
        select 1 from resposta_email r where r.candidatura_id = candidatura.id and coalesce(r.tipo, r.tipo_previsto) not in ('recebida', 'visualizada')
      ))::int as com_resposta
    from candidatura where situacao = 'enviada'`
  const tipos = await sql`
    select coalesce(tipo, tipo_previsto) as tipo, count(distinct candidatura_id)::int as n
    from resposta_email where candidatura_id is not null group by 1`
  const [notas] = await sql`select avg(nota)::float as media, count(*) filter (where nota >= 8)::int as boas from emprego_analise`
  const dias = await sql`
    with dias as (
      select generate_series((now() at time zone ${FUSO})::date - ${DIAS - 1}::int, (now() at time zone ${FUSO})::date, '1 day')::date as dia
    )
    select to_char(d.dia, 'YYYY-MM-DD') as dia,
      (select count(*) from emprego where (encontrada_em at time zone ${FUSO})::date = d.dia)::int as lidas,
      (select count(*) from candidatura where situacao = 'enviada' and (enviada_em at time zone ${FUSO})::date = d.dia)::int as enviadas,
      (select count(*) from resposta_email where (recebida_em at time zone ${FUSO})::date = d.dia)::int as respostas
    from dias d order by d.dia`
  const porTipo = Object.fromEntries(tipos.map((t) => [t.tipo, t.n])) as Partial<Record<TipoResposta, number>>
  return {
    lidas: linhas.length,
    combinam,
    boas: notas.boas,
    notaMedia: notas.media == null ? null : Math.round(notas.media * 10) / 10,
    quero: porStatus.quero ?? 0,
    enviadas: envio.total,
    porEmail: envio.por_email,
    descartadas: porStatus.descartada ?? 0,
    enviadasHoje: envio.hoje,
    enviadas7d: envio.d7,
    enviadas30d: envio.d30,
    comResposta: envio.com_resposta,
    respostas: porTipo,
    porDia: dias.map((d) => ({ dia: d.dia, lidas: d.lidas, enviadas: d.enviadas, respostas: d.respostas })),
  }
}
