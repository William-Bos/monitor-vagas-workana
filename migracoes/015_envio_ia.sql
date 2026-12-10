-- Envio com IA: propostas prontas que o William mandou para o Claude no Chrome preencher na Workana.
-- envio_ia_em = entrou na fila de envio; preenchida_em = o Claude já preencheu o formulário (falta ele clicar Enviar).
alter table vaga_proposta add column if not exists envio_ia_em timestamptz;
alter table vaga_proposta add column if not exists preenchida_em timestamptz;
