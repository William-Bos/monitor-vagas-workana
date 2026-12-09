-- Grupo de vagas que o William separa para o Claude fazer as propostas na hora ("faça o grupo 3").
create table if not exists proposta_grupo (
  id bigserial primary key,
  vaga_ids bigint[] not null,
  criado_em timestamptz not null default now()
);
