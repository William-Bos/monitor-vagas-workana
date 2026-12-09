-- Descrição completa: a lista da Workana só traz o começo; a extensão abre a página da vaga para pegar o resto.
alter table vaga add column if not exists descricao_completa boolean not null default false;
alter table vaga add column if not exists detalhe_pedido_em timestamptz;
alter table vaga add column if not exists detalhe_tentativas integer not null default 0;
