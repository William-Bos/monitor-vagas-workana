-- Relatórios do Claude separados por app: Workana ou Empregos.
alter table relatorio add column if not exists area text not null default 'workana' check (area in ('workana', 'empregos'));
create index if not exists relatorio_area_fim on relatorio (area, fim desc);
