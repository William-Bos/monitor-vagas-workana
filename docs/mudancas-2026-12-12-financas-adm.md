# 12/12/2026 — Vigia lê Finanças e Administração além de TI

Pedido do William: ampliar o raio de propostas. Na Workana a reputação (avaliações, nível) é uma só para todas as áreas, então trabalho de planilha/administrativo bem avaliado ajuda a ganhar vagas de TI depois.

## O que mudou
- `Filtros.areas` (novo, padrão `['it-programming', 'finance-management']`; `admin-support` opcional). Filtros salvos antes sem o campo ganham o padrão (`completarFiltros`).
- `lib/workana.ts` `urlLista(idiomas, pagina, areas)`: a Workana aceita várias categorias na mesma URL (`category=it-programming,finance-management`), conferido na página real em 12/12. Continua UMA página por olhada (o ritmo anti-bloqueio não muda).
- `api/receber` manda a URL com as áreas. **Extensão não precisa de versão nova** (ela usa a URL que o app manda).
- Ajustes: botões "Áreas da Workana".
- Critérios: `OUTRAS_AREAS` em `lib/prompt.ts` vai em `ler_criterios` (`outras_areas`, `areas_lidas`), valendo mesmo com critérios antigos salvos no app. Padrão de `criterios` e palavras de `incluir` (power bi, google sheets, vba, macro, relatório, financeiro, fluxo de caixa, processos) atualizados; a migração `016_palavras_financas.sql` junta essas palavras às que já estavam salvas.
- Novidade `2026-12-12-financas-adm` em `lib/novidades.ts`.

## Cuidado
- Com mais áreas, a página 1 (≈20 vagas, ordem por relevância) divide espaço entre TI e Finanças. Se TI começar a escapar, desligar Suporte Adm./Finanças em Ajustes.
- Análises automáticas continuam DESLIGADAS (pedido de 10/12): nada foi religado.
