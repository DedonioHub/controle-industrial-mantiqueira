# Mantiqueira Industrial Web

Nova aplicação web da Mantiqueira Pet, separada do aplicativo Electron legado.

## Tecnologias
- React + TypeScript + Vite
- Supabase Auth e PostgreSQL
- GitHub Pages para publicação inicial

## Desenvolvimento local
1. Instale Node.js 22 ou superior.
2. Entre nesta pasta: `web`.
3. Execute `npm install`.
4. Execute `npm run dev`.

## Segurança
- O navegador usa somente a chave pública (publishable) do Supabase.
- Nunca coloque uma chave `service_role` ou chave secreta no frontend.
- Todas as tabelas públicas possuem Row Level Security.
- Novas contas são criadas inicialmente com perfil de funcionário.
- O painel só permite entrar a perfis ativos com função `admin`.

## Publicação
O workflow `.github/workflows/deploy-web.yml` compila e publica esta pasta no GitHub Pages.
