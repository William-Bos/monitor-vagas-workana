import { db } from './db.js'
import { avaliar, orcamentoEmReais } from './filtros.js'
import type { Filtros, Metricas, VagaExtraida } from './tipos.js'

const FUSO = 'America/Sao_Paulo'
const DIAS = 14

export async function calcularMetricas(filtros: Filtros): Promise<Metricas> {
  const sql = db()
  const vagas = await sql`select titulo, descricao, habilidades, por_hora, propostas, orcamento_min, orcamento_max, moeda, status from vaga`
  let combinam = 0
  const porStatus: Record<string, number> = {}
  const valoresEnviadas: number[] = []
  for (const l of vagas) {
    const v = {
      titulo: l.titulo, descricao: l.descricao, habilidades: l.habilidades, porHora: l.por_hora, propostas: l.propostas,
      orcamentoMin: l.orcamento_min == null ? null : Number(l.orcamento_min),
      orcamentoMax: l.orcamento_max == null ? null : Number(l.orcamento_max),
      moeda: l.moeda,
    } as VagaExtraida
    if (avaliar(v, filtros).combina) combinam++
    porStatus[l.status] = (porStatus[l.status] ?? 0) + 1
    if ((l.status === 'proposta_enviada' || l.status === 'aprovada') && !v.porHora) {
      const r = orcamentoEmReais(v, filtros.cotacaoDolar)
      if (r != null) valoresEnviadas.push(r)
    }
  }

  const [periodos] = await sql`
    select
      count(*) filter (where (em at time zone ${FUSO})::date = (now() at time zone ${FUSO})::date)::int as hoje,
      count(*) filter (where em > now() - interval '7 days')::int as d7,
      count(*) filter (where em > now() - interval '30 days')::int as d30
    from evento_status where status = 'proposta_enviada'`

  const [tempo] = await sql`
    select percentile_cont(0.5) within group (order by extract(epoch from (e.em - v.encontrada_em)) / 60) as mediana
    from (select vaga_id, min(em) as em from evento_status where status = 'proposta_enviada' group by vaga_id) e
    join vaga v on v.id = e.vaga_id`

  const [ganhos] = await sql`
    select coalesce(sum(v.valor_ganho), 0)::float as total,
      coalesce(sum(v.valor_ganho) filter (where e.em > now() - interval '30 days'), 0)::float as d30
    from vaga v left join lateral (
      select max(em) as em from evento_status where vaga_id = v.id and status = 'aprovada') e on true
    where v.status = 'aprovada'`

  const dias = await sql`
    with dias as (
      select generate_series((now() at time zone ${FUSO})::date - ${DIAS - 1}::int, (now() at time zone ${FUSO})::date, '1 day')::date as dia
    )
    select to_char(d.dia, 'YYYY-MM-DD') as dia,
      (select count(*) from vaga where (encontrada_em at time zone ${FUSO})::date = d.dia)::int as lidas,
      (select count(*) from evento_status where status = 'proposta_enviada' and (em at time zone ${FUSO})::date = d.dia)::int as enviadas,
      (select count(*) from evento_status where status = 'descartada' and (em at time zone ${FUSO})::date = d.dia)::int as descartadas
    from dias d order by d.dia`

  return {
    lidas: vagas.length,
    combinam,
    interessa: porStatus.interessa ?? 0,
    enviadas: (porStatus.proposta_enviada ?? 0) + (porStatus.aprovada ?? 0),
    aprovadas: porStatus.aprovada ?? 0,
    ganhoTotal: Math.round(ganhos.total),
    ganho30d: Math.round(ganhos.d30),
    taxaAprovacao: (porStatus.proposta_enviada ?? 0) + (porStatus.aprovada ?? 0)
      ? Math.round(((porStatus.aprovada ?? 0) / ((porStatus.proposta_enviada ?? 0) + (porStatus.aprovada ?? 0))) * 100)
      : null,
    descartadas: porStatus.descartada ?? 0,
    enviadasHoje: periodos.hoje,
    enviadas7d: periodos.d7,
    enviadas30d: periodos.d30,
    minutosAteEnviar: tempo?.mediana == null ? null : Math.round(Number(tempo.mediana)),
    ticketMedio: valoresEnviadas.length ? Math.round(valoresEnviadas.reduce((a, b) => a + b, 0) / valoresEnviadas.length) : null,
    porDia: dias.map((d) => ({ dia: d.dia, lidas: d.lidas, enviadas: d.enviadas, descartadas: d.descartadas })),
  }
}
