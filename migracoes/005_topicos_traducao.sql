-- Análise em tópicos e tradução para o português (feita pelo Claude).
alter table vaga_analise add column if not exists pontos_bons text[] not null default '{}';
alter table vaga_analise add column if not exists pontos_ruins text[] not null default '{}';
alter table vaga_analise add column if not exists perguntas text[] not null default '{}';
alter table vaga_analise add column if not exists solucao text;

create table if not exists vaga_traducao (
  vaga_id bigint primary key references vaga(id) on delete cascade,
  idioma_original text,
  titulo text not null,
  descricao text not null,
  criada_em timestamptz not null default now()
);
