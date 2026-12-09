# Configurar (uma vez só)

Nada de senha da Workana aqui: o robô não usa login.

## 1. Banco (Supabase)
1. No Supabase, abra o projeto que você já usa para as demos.
2. Clique em **Connect** → **Transaction pooler** e copie a URI (porta 6543). Troque `[YOUR-PASSWORD]` pela senha do banco.
3. Pronto. As tabelas são criadas sozinhas no schema `monitor_vagas` na primeira vez que o robô roda.

## 2. App (Vercel)
1. **Add New → Project** e importe o repositório `monitor-vagas-workana`. A Vercel detecta o Vite sozinha.
2. Em **Environment Variables**, crie:
   - `DATABASE_URL`: a URI do passo 1.
   - `APP_SENHA`: sua senha do app. Mínimo 12 caracteres; use uma longa e guarde num gerenciador de senhas.
3. **Deploy** e anote o endereço (ex.: `https://monitor-vagas-workana.vercel.app`).

## 3. Robô (GitHub Actions)
1. No repositório: **Settings → Secrets and variables → Actions → New repository secret**:
   - `DATABASE_URL`: a mesma URI.
   - `APP_URL`: o endereço da Vercel do passo 2.
2. Em **Actions → Robô de vagas → Run workflow**, rode uma vez à mão. Depois ele roda sozinho a cada 10 minutos.

Repositório público tem minutos ilimitados no Actions. Se for privado, mude o cron em `.github/workflows/robo.yml` para `*/30 * * * *`, senão passa dos 2.000 minutos grátis do mês.
O GitHub desliga agendamentos de repositório público sem atividade por 60 dias e avisa por e-mail antes; é só clicar para manter.

## 4. Celular
1. Abra o endereço da Vercel e entre com a senha.
2. Instale: no Android, menu ⋮ → **Instalar app**. No iPhone (iOS 16.4 ou mais novo), **Compartilhar → Adicionar à Tela de Início** e abra pelo ícone.
3. **Ajustes → Ligar avisos → Enviar teste**.

## Se parar de chegar vaga
- O app mostra "última checagem falhou" com o motivo.
- Rode **Actions → Diagnóstico da Workana**: ele mostra o que a Workana respondeu (código HTTP, se apareceu bloqueio, quantas vagas leu).
