-- Etapa "Aprovada": proposta enviada que o cliente aceitou; valor_ganho é o que o William recebeu de fato.
alter table vaga drop constraint if exists vaga_status_check;
alter table vaga add constraint vaga_status_check check (status in ('nova', 'interessa', 'proposta_enviada', 'aprovada', 'descartada'));
alter table vaga add column if not exists valor_ganho numeric;
