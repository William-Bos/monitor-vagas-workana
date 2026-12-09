-- Tradução para o português das vagas de emprego em inglês/espanhol (botão Traduzir).
alter table emprego add column if not exists titulo_pt text;
alter table emprego add column if not exists descricao_pt text;
