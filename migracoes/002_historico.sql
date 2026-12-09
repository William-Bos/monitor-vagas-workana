-- Cada mudança de status fica registrada, para as métricas.
create table evento_status (
  id bigserial primary key,
  vaga_id bigint not null references vaga(id) on delete cascade,
  status text not null,
  em timestamptz not null default now()
);
create index evento_status_em on evento_status (em);

insert into evento_status (vaga_id, status, em)
select id, status, atualizada_em from vaga where status <> 'nova';
