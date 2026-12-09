# Configurar (uma vez só)

Nada de senha da Workana aqui: a extensão roda num perfil do Chrome sem login.

## 1. Banco (Supabase)
1. No Supabase, abra o projeto que você já usa para as demos.
2. **Connect → Transaction pooler** e copie a URI (porta 6543). Troque `[YOUR-PASSWORD]` pela senha do banco.

## 2. App (Vercel)
1. **Add New → Project** e importe o repositório `monitor-vagas-workana`.
2. Em **Environment Variables**:
   - `DATABASE_URL`: a URI do passo 1.
   - `APP_SENHA`: senha do app, mínimo 12 caracteres (use uma longa, de gerenciador de senhas).
3. **Deploy**. As tabelas são criadas no primeiro deploy (comando de build roda `npm run migrar`).

## 3. Extensão (no PC)
1. Crie um perfil novo no Chrome (ícone do seu perfil → **Adicionar**), sem entrar na Workana nele.
2. Baixe a pasta `extensao` (ou o arquivo `vigia-vagas-extensao.zip` e descompacte).
3. Nesse perfil, abra `chrome://extensions`, ligue o **Modo do desenvolvedor** e clique em **Carregar sem compactação**, escolhendo a pasta.
4. Fixe o ícone da extensão, clique nele e em **Configuração** cole o endereço do app e a chave que aparece em **Ajustes → Extensão do Chrome** no app.
5. Clique em **Ligar**. Ela abre a lista numa aba fixada. Pode minimizar o Chrome, mas não feche esse perfil.

Dica: no Windows, em Configurações do Chrome → Sistema, deixe ligado "Continuar executando apps em segundo plano".

## 4. Celular
1. Abra o endereço do app e entre com a senha.
2. Instale: Android, menu ⋮ → **Instalar app**. iPhone (iOS 16.4+), **Compartilhar → Adicionar à Tela de Início** e abra pelo ícone.
3. **Ajustes → Ligar avisos → Enviar teste**.

## Se parar de chegar vaga
- O app mostra a última leitura e o erro, se houver. Se passar de 45 minutos sem leitura, avisa que a vigia parece parada.
- Se a Workana pedir verificação, a extensão para e mostra um aviso no PC. Resolva a verificação na aba fixada e clique em **Ligar** de novo.
