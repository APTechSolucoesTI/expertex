# Diretrizes do repositório Expertex

- Preserve o monorepo pnpm e a separação `web → api → PostgreSQL`.
- Regras críticas de produção, prazo, faturamento e permissão pertencem à API e exigem testes.
- Não exponha `DATABASE_URL`, segredos JWT ou credenciais no frontend.
- Use os tokens semânticos de `apps/web/src/app/globals.css`; o tema usa Deep Navy e Teal/Cyan com superfícies neutras.
- Interfaces operacionais devem manter densidade legível, teclado, foco visível, estados de loading/vazio/erro e comportamento mobile.
- Todo campo de seleção deve oferecer pesquisa. Seleções de cadastros devem buscar no servidor e carregar páginas adicionais, sem limitar o usuário aos primeiros registros. Reutilize `SearchableSelect` e `CatalogPicker`; preserve a opção selecionada ao pesquisar e trate carregamento, vazio e erro.
- Mudanças de banco exigem nova migration Prisma; não edite migrations já aplicadas.
- Entidades históricas são arquivadas/desativadas quando referenciadas.
- Antes da entrega, execute lint, typecheck, testes, builds e QA visual em 1440×900, 768×1024 e 390×844.
