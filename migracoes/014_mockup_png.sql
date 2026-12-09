-- Imagem PNG de cada mockup, gerada uma vez no navegador e guardada: depois abre na hora, em qualquer aparelho.
create table if not exists vaga_mockup_png (
  vaga_id integer not null references vaga(id) on delete cascade,
  indice integer not null,
  hash text not null,
  png bytea not null,
  criada_em timestamptz not null default now(),
  primary key (vaga_id, indice)
);
