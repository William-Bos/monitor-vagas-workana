-- Proposta pronta (texto + mockups em HTML) que o Claude prepara para as vagas em "Interessa".

create table if not exists vaga_proposta (
  vaga_id bigint primary key references vaga(id) on delete cascade,
  texto text not null,
  -- [{ titulo, formato: 'desktop' | 'celular', html }]
  mockups jsonb not null default '[]',
  valor_reais numeric,
  prazo_dias int,
  horas numeric,
  observacao text,
  -- O William pediu outra versão (com o que mudar): a próxima rodada refaz.
  refazer boolean not null default false,
  pedido text,
  criada_em timestamptz not null default now()
);
