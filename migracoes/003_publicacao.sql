-- Quando a vaga foi publicada na Workana (estimado a partir de "há 2 horas", "Ontem"...).
-- A cada leitura a estimativa só pode ficar mais antiga, então vai se aproximando do horário real.
alter table vaga add column if not exists publicada_em timestamptz;
create index if not exists vaga_publicada_em on vaga (publicada_em desc);
