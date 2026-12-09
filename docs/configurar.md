# Configurar (uma vez só)

No PC fica só a extensão do Chrome. O app roda grátis no Render e o banco no Supabase.
Nada de senha da Workana aqui: a extensão roda num perfil do Chrome sem login.

## 1. Banco (Supabase)
1. No Supabase, abra o projeto que você já usa para as demos.
2. **Connect → Transaction pooler** e copie a URI (porta 6543). Troque `[YOUR-PASSWORD]` pela senha do banco.

## 2. App (Render, plano grátis)
1. Em [dashboard.render.com](https://dashboard.render.com), **New → Blueprint** e escolha o repositório `monitor-vagas-workana` (conecte o GitHub se pedir).
2. O Render lê o `render.yaml` e pede duas variáveis:
   - `DATABASE_URL`: a URI do passo 1.
   - `APP_SENHA`: senha do app, mínimo 12 caracteres (use uma longa, de gerenciador de senhas).
3. **Apply**. Quando ficar verde, o endereço aparece no topo (ex.: `https://monitor-vagas-workana.onrender.com`). As tabelas são criadas sozinhas ao iniciar.

No plano grátis o Render dorme depois de 15 minutos sem uso. Como a extensão manda a página a cada 3 a 6 minutos, ele fica acordado enquanto o PC estiver ligado. Com o PC desligado ele dorme, e a primeira abertura do app demora uns 50 segundos.

## 3. Extensão (no PC)
1. Crie um perfil novo no Chrome (ícone do seu perfil → **Adicionar**), sem entrar na Workana nele.
2. Descompacte o `vigia-vagas-extensao.zip` (ou use a pasta `extensao` do repositório).
3. Nesse perfil, abra `chrome://extensions`, ligue o **Modo do desenvolvedor** e clique em **Carregar sem compactação**, escolhendo a pasta.
4. Fixe o ícone da extensão, clique nele e em **Configuração** cole o endereço do app e a chave que aparece em **Ajustes → Extensão do Chrome** no app.
5. Clique em **Ligar**. Ela abre a lista numa aba fixada. Pode minimizar o Chrome, mas não feche esse perfil.

Dica: em Configurações do Chrome → Sistema, deixe ligado "Continuar executando apps em segundo plano".

## 4. Celular
1. Abra o endereço do app e entre com a senha.
2. Instale: Android, menu ⋮ → **Instalar app**. iPhone (iOS 16.4+), **Compartilhar → Adicionar à Tela de Início** e abra pelo ícone.
3. **Ajustes → Ligar avisos → Enviar teste**.

## Se parar de chegar vaga
- O app mostra a última leitura e o erro, se houver. Se passar de 45 minutos sem leitura, avisa que a vigia parece parada.
- Se a Workana pedir verificação, a extensão para e mostra um aviso no PC. Resolva a verificação na aba fixada e clique em **Ligar** de novo.
