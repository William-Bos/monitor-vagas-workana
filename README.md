# Monitor de vagas Workana

Ferramenta pessoal. Um robô lê a lista **pública** de vagas de TI e Programação da Workana a cada 10 minutos (sem login, sem usar a conta de ninguém), filtra pelas palavras e orçamento que você escolher e avisa no celular. O app (PWA) mostra a vaga e tem um botão que copia um prompt pronto para pedir ao Claude o mockup e a proposta.

| Lista | Vaga | Ajustes |
|---|---|---|
| ![Lista](docs/prints/2-lista.png) | ![Vaga](docs/prints/3-detalhe.png) | ![Ajustes](docs/prints/4-ajustes.png) |

## Como funciona

```
GitHub Actions (a cada 10 min)          Vercel                      Celular
  robo/rodar.ts ── lê workana.com/jobs     api/*.ts  ◄──────────────  PWA (React)
        │          filtra (lib/filtros)       │                       copia o prompt
        ▼                                     ▼                       muda status
   Supabase Postgres (schema monitor_vagas) ◄─┘
        │
        └── Web Push ─────────────────────────────────────────────►  notificação
```

- **Leitura**: `lib/workana.ts` entende três formatos (JSON puro, JSON embutido no componente da página e cartões HTML). Se a Workana mudar a página ou barrar o robô, a execução falha, fica registrada e o app mostra "última checagem falhou".
- **Primeira execução** só guarda as vagas que já existem, sem avisar. Depois, até 3 vagas novas viram avisos separados; mais que isso vira um aviso só.
- **Filtros** ficam no banco e são editados no app. Mudar um filtro reclassifica as vagas na hora.
- **Segurança**: senha única (`APP_SENHA`, mínimo 12 caracteres), comparada em tempo constante; cookie HttpOnly, Secure e SameSite=Strict assinado com HMAC; bloqueio depois de 5 erros por IP (20 no total) em 15 minutos. Trocar a senha derruba todas as sessões.
- **Chaves do push** e o segredo da sessão são gerados sozinhos na primeira vez e guardados no banco.

## Rodar no computador

```bash
npm install
cp .env.exemplo .env   # ajuste DATABASE_URL e APP_SENHA
npm run migrar
npm run dev:api        # API em :3001
npm run dev            # app em :5173
npm run robo           # uma checagem de verdade
npm test               # precisa de um Postgres local
```

Para configurar na nuvem, veja [docs/configurar.md](docs/configurar.md).
