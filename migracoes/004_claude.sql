-- Conector do Claude (MCP com OAuth) e as análises que ele grava.

create table if not exists oauth_cliente (
  id text primary key,
  nome text,
  redirect_uris text[] not null,
  criado_em timestamptz not null default now()
);

create table if not exists oauth_codigo (
  codigo_hash text primary key,
  cliente_id text not null references oauth_cliente(id) on delete cascade,
  redirect_uri text not null,
  desafio text not null,
  expira_em timestamptz not null
);

create table if not exists oauth_token (
  token_hash text primary key,
  tipo text not null check (tipo in ('acesso', 'renovacao')),
  cliente_id text not null references oauth_cliente(id) on delete cascade,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);

create table if not exists vaga_analise (
  vaga_id bigint primary key references vaga(id) on delete cascade,
  nota int not null check (nota between 0 and 10),
  tipo text,
  esforco_horas numeric,
  preco_sugerido numeric,
  risco text,
  resumo text not null,
  obs text,
  etiquetas text[] not null default '{}',
  rascunho text,
  criada_em timestamptz not null default now()
);

create table if not exists relatorio (
  id bigserial primary key,
  inicio timestamptz,
  fim timestamptz not null default now(),
  resumo text not null,
  destaques bigint[] not null default '{}',
  criado_em timestamptz not null default now()
);

create index if not exists vaga_analise_etiquetas on vaga_analise using gin (etiquetas);
