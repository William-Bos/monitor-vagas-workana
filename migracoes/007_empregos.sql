-- Vagas de emprego (LinkedIn), candidaturas enviadas pelo Gmail e as respostas que chegam.

create table if not exists emprego (
  id bigserial primary key,
  fonte text not null default 'linkedin',
  codigo text not null unique,              -- "linkedin:4012345678"
  titulo text not null,
  empresa text,
  local text,
  modalidade text check (modalidade in ('remoto', 'hibrido', 'presencial')),
  contrato text check (contrato in ('pj', 'clt', 'freela', 'estagio', 'pj_ou_clt')),
  nivel text,
  salario_texto text,
  descricao text not null default '',
  descricao_completa boolean not null default false,
  url text not null,
  candidatura_url text,                     -- site da empresa (quando não é Candidatura simplificada)
  candidatura_simplificada boolean not null default false,
  email_contato text,
  publicada_em timestamptz,
  encontrada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  status text not null default 'nova' check (status in ('nova', 'quero', 'enviada', 'descartada')),
  detalhe_pedido_em timestamptz,
  detalhe_tentativas integer not null default 0
);
create index if not exists emprego_encontrada_em on emprego (encontrada_em desc);

create table if not exists emprego_analise (
  emprego_id bigint primary key references emprego(id) on delete cascade,
  nota int not null check (nota between 0 and 10),
  resumo text not null,
  pontos_bons text[] not null default '{}',
  pontos_ruins text[] not null default '{}',
  etiquetas text[] not null default '{}',
  contrato text,
  email_contato text,
  email_assunto text,
  email_corpo text,
  curriculo_md text,
  criada_em timestamptz not null default now()
);

create table if not exists candidatura (
  id bigserial primary key,
  emprego_id bigint not null unique references emprego(id) on delete cascade,
  -- preparando: esperando o Claude escrever e-mail e currículo
  -- na_fila: o script do Gmail manda depois de enviar_apos
  -- pelo_site: sem e-mail; você se candidata no LinkedIn/site
  -- enviada / cancelada / erro
  situacao text not null check (situacao in ('preparando', 'na_fila', 'pelo_site', 'enviada', 'cancelada', 'erro')),
  para text,
  assunto text,
  corpo text,
  curriculo_md text,
  enviar_apos timestamptz,
  enviada_em timestamptz,
  gmail_thread text,
  erro text,
  criada_em timestamptz not null default now()
);

create table if not exists resposta_email (
  id bigserial primary key,
  candidatura_id bigint references candidatura(id) on delete cascade,
  gmail_msg text not null unique,
  de text not null,
  assunto text not null default '',
  trecho text not null default '',
  recebida_em timestamptz not null,
  -- null = ainda não classificada pelo Claude (tipo_previsto vem das regras)
  tipo text check (tipo in ('entrevista', 'teste', 'pedido_info', 'recusa', 'visualizada', 'recebida', 'outro')),
  tipo_previsto text not null default 'outro',
  resumo text,
  vista boolean not null default false,
  criada_em timestamptz not null default now()
);
create index if not exists resposta_email_recebida on resposta_email (recebida_em desc);

create table if not exists execucao_linkedin (
  id bigserial primary key,
  em timestamptz not null default now(),
  busca text,
  encontradas integer not null default 0,
  novas integer not null default 0,
  erro text
);
