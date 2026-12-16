# Fio de Ouro · Gestão

Painel web para estoque de óleo vegetal, produtos fracionados, envase, vendas e entregas.

## Desenvolvimento

1. Instale Node.js 22 ou superior.
2. Entre nesta pasta: `web`.
3. Execute `npm install`.
4. Execute `npm run dev`.

## Dados

- O acesso usa a mesma conta administrativa do Cerealista Moreira.
- Os dados iniciais foram lidos do arquivo ESTOQUE DEZEMBRO.xlsx e ficam na base Supabase, com acesso protegido por autenticação e RLS.
- As alterações são sincronizadas com a base para que o mesmo painel abra em outros dispositivos.
- O painel importa a planilha original de dezembro e arquivos Excel exportados por ele.
- A exportação inclui as abas de movimentações, envase, entregas, saldos e produtos.

O leitor de Excel é distribuído localmente no site como public/exceljs-community.min.js. A licença MIT está em public/exceljs-community.LICENSE.
