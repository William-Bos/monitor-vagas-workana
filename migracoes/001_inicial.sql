create table vaga (
  id bigserial primary key,
  slug text not null unique,
  titulo text not null,
  descricao text not null default '',
  url text not null,
  orcamento_texto text,
  orcamento_min numeric,
  orcamento_max numeric,
  moeda text,
  por_hora boolean not null default false,
  habilidades text[] not null default '{}',
  pais text,
  cliente text,
  propostas integer,
  publicada_texto text,
  urgente boolean not null default false,
  pagamento_verificado boolean,
  status text not null default 'nova'
    check (status in ('nova', 'interessa', 'proposta_enviada', 'descartada')),
  notificada boolean not null default false,
  encontrada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create index vaga_encontrada_em on vaga (encontrada_em desc);

-- filtros, chaves do push e segredo da sessão (gerados sozinhos na primeira vez)
create table configuracao (
  chave text primary key,
  valor jsonb not null
);

create table inscricao_push (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  criada_em timestamptz not null default now()
);

create table tentativa_login (
  id bigserial primary key,
  ip text not null,
  sucesso boolean not null,
  em timestamptz not null default now()
);
create index tentativa_login_em on tentativa_login (em);

create table execucao_robo (
  id bigserial primary key,
  inicio timestamptz not null default now(),
  fim timestamptz,
  encontradas integer not null default 0,
  novas integer not null default 0,
  notificadas integer not null default 0,
  erro text
);
