-- Clientes locais: o William escolhe cidade e ramo, o Claude procura no Google Maps (pelo Chrome)
-- as empresas com telefone e grava cada uma com o diagnóstico, a mensagem de abordagem e a proposta.
create table if not exists prospeccao_busca (
  id bigserial primary key,
  cidade text not null,
  ramo text not null,
  quantidade int not null default 10 check (quantidade between 1 and 30),
  observacao text,
  resumo text,
  criada_em timestamptz not null default now(),
  concluida_em timestamptz
);

create table if not exists prospeccao_empresa (
  id bigserial primary key,
  busca_id bigint not null references prospeccao_busca (id) on delete cascade,
  nome text not null,
  ramo text,
  bairro text,
  endereco text,
  telefone text not null,
  -- só os dígitos, com DDD (sem o 55): evita a mesma empresa em duas buscas
  telefone_digitos text not null unique,
  celular boolean not null default false,
  nota numeric,
  avaliacoes int,
  site text,
  link_maps text,
  prioridade int not null default 3 check (prioridade between 1 and 5),
  diagnostico text not null,
  solucao text not null,
  mensagem text not null,
  proposta text not null,
  status text not null default 'nova' check (status in ('nova', 'enviada', 'respondeu', 'reuniao', 'fechou', 'descartada')),
  criada_em timestamptz not null default now(),
  mudou_em timestamptz not null default now()
);

create index if not exists prospeccao_empresa_busca on prospeccao_empresa (busca_id);
