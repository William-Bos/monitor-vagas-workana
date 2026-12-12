# Monitor de vagas Workana

Ferramenta pessoal para ver primeiro as vagas novas da Workana: TI e Programação e, desde 12/12/2026, Finanças e Administração (áreas escolhidas em Ajustes).

- Uma **extensão do Chrome** fica com a lista de vagas aberta numa aba fixada e recarrega a cada 3 a 6 minutos, como alguém apertando F5. Ela roda num perfil do Chrome **sem login** na Workana e só lê o que já está na tela.
- O **app (PWA)** recebe a página, guarda as vagas novas, aplica os seus filtros e manda um **aviso no celular**. Na vaga, um botão copia um prompt pronto (ou selecione várias vagas e copie um prompt só com todas) para pedir ao Claude o mockup e a proposta.

| Lista | Várias vagas | Vaga | Ajustes |
|---|---|---|---|
| ![Lista](docs/prints/2-lista.png) | ![Seleção](docs/prints/5-selecao.png) | ![Vaga](docs/prints/3-detalhe.png) | ![Ajustes](docs/prints/4-ajustes.png) |

## Como funciona

```
Chrome do seu PC (perfil sem login)        Render (servidor/)             Celular
  extensao/ ── recarrega workana.com/jobs     api/receber ── lib/workana   PWA (React)
             └─ manda o HTML  ──────────────►    │  lê as vagas            copia o prompt
                                                 │  lib/filtros            muda status
                                                 ▼
                                Supabase Postgres (schema monitor_vagas)
                                                 │
                                                 └── Web Push ───────────► notificação
```

- **Por que extensão e não um robô na nuvem**: a Workana protege a lista com o Cloudflare e barra leitura automática vinda de servidores e até de scripts no PC. A extensão usa o seu Chrome de verdade. Se aparecer a tela de verificação, ela **para e avisa**, sem tentar passar.
- **Leitura**: `lib/workana.ts` entende JSON puro, JSON embutido no componente da página e cartões HTML.
- **Primeira leitura** só guarda as vagas que já existem, sem avisar. Depois, até 3 vagas novas viram avisos separados; mais que isso vira um aviso só.
- **Filtros** ficam no banco e são editados no app; mudar um filtro reclassifica as vagas na hora.
- **Segurança**: senha única (`APP_SENHA`, mínimo 12 caracteres) comparada em tempo constante; cookie HttpOnly, Secure, SameSite=Strict, assinado com HMAC; bloqueio depois de 5 erros por IP (20 no total) em 15 minutos; trocar a senha derruba as sessões. A extensão usa uma chave própria, que dá para trocar nos Ajustes. Chaves do push, segredo da sessão e chave da extensão são gerados sozinhos e guardados no banco.

## Empregos remotos (LinkedIn)

Aba **Empregos**: vagas de emprego **remotas** (Brasil e mundo todo) do LinkedIn, com nota do Claude e as melhores no topo.

```
Chrome (perfil sem login)            Render                               Sua conta do Google
  extensao/ ── busca pública ──►  api/receber-empregos ── lib/linkedin     gmail/Codigo.gs (Apps Script, 10 em 10 min)
  do LinkedIn, sem cookies          │  nota, e-mail e currículo:            ├─ GET /api/gmail: currículos para enviar
                                    │  Claude pelo conector (MCP)           │  (HTML → PDF anexo, sai do seu Gmail)
  PWA: arrasta → "Quero" ──────────►│  candidatura na fila                  └─ POST /api/gmail: respostas das empresas
                                    └── Web Push: nota 8+ e respostas        e avisos do LinkedIn → aviso no celular
```

- **Leitura**: a extensão (1.2.1) busca **uma** pesquisa pública por rodada (10 a 16 min, rodízio entre as pesquisas dos Ajustes) e 1 página de vaga. Vai com `credentials: 'omit'`: nunca usa conta do LinkedIn. Se o LinkedIn pedir login ou mandar parar (429/999), a leitura do LinkedIn espera (30 min, 1 h, 2 h, até 4 h) e tenta de novo.
- **Nota**: a mesma tarefa de hora em hora do Claude (o `ler_criterios` da Workana manda seguir para `ler_criterios_emprego`). Para nota 7+ ele já escreve e-mail e currículo adaptados, no idioma da vaga e só com fatos do currículo base.
- **Arrastar para a direita** ("Quero"): com e-mail de contato na vaga, o currículo sai pelo Gmail depois do tempo para desfazer (Ajustes, padrão 10 min). Sem e-mail, a vaga fica em "Quero" com o link, a carta para copiar e o currículo em PDF (`/api/curriculo?id=`), e você marca "Já me candidatei".
- **Respostas**: o script olha as conversas das candidaturas e os avisos `jobs-noreply@linkedin.com` que citam a empresa; regras dão um palpite (entrevista, recusa, teste...) e o Claude confirma.
- **Por que não aplicar pelo LinkedIn sozinho**: a Candidatura simplificada só funciona logado, e automação em conta logada é proibida pelo LinkedIn e leva a bloqueio da conta.

## Rodar no computador

```bash
npm install
cp .env.exemplo .env   # ajuste DATABASE_URL e APP_SENHA
npm run migrar
npm run dev:api        # API em :3001 (o mesmo servidor do Render)
npm run dev            # app em :5173
npm test               # precisa de um Postgres local
```

Para colocar no ar, veja [docs/configurar.md](docs/configurar.md).
