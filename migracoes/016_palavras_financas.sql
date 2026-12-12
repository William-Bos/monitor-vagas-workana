-- 12/12/2026: junta as palavras de Finanças e Administração às palavras-chave já salvas nos Ajustes (sem repetir).
update configuracao
set valor = jsonb_set(valor::jsonb, '{incluir}', (
  select jsonb_agg(distinct p) from (
    select jsonb_array_elements_text(coalesce(valor::jsonb -> 'incluir', '[]'::jsonb)) as p
    union
    select unnest(array['power bi', 'google sheets', 'vba', 'macro', 'relatório', 'financeiro', 'fluxo de caixa', 'processos'])
  ) t))
where chave = 'filtros' and jsonb_typeof(valor::jsonb -> 'incluir') = 'array';
