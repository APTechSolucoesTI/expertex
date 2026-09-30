# Expertex — PCP e Controle de Produção

Sistema web full-stack para controlar pedidos, produção, prazos, materiais, faturamento parcial, terceirização, capacidade e indicadores da Expertex.

## Arquitetura

- `apps/web`: Next.js 15, React 19, Tailwind CSS 4, shadcn/ui, TanStack Query/Table, React Hook Form, Zod e Recharts.
- `apps/api`: NestJS 11, Prisma e PostgreSQL, API versionada em `/api/v1`, Swagger em `/api/docs`.
- `packages/shared`: schemas, contratos e permissões compartilhados.
- `apps/api/prisma/migrations`: schema versionado do PostgreSQL.
- `docs`: mapeamento do legado e decisões arquiteturais.

## Execução com Docker

1. Copie `.env.example` para `.env`.
2. Defina `JWT_SECRET`, `JWT_REFRESH_SECRET` e `ADMIN_PASSWORD` com valores fortes.
3. Em desenvolvimento local, execute `docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build`.
4. Acesse `http://localhost:3000`; a API responde em `http://localhost:3001/api/v1`.

O container da API aplica migrations e executa o seed idempotente antes de iniciar. O banco usa volume persistente `expertex-postgres-data`. O arquivo principal não publica portas no host, evitando conflitos no Dokploy; `docker-compose.local.yml` habilita as portas somente para desenvolvimento.

## Desenvolvimento local

Requisitos: Node.js 24, pnpm 10 e PostgreSQL 17.

```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Web: `http://localhost:3000`. API: `http://localhost:3001`. Swagger: `http://localhost:3001/api/docs`.

## Banco, seed e autenticação

O seed cria todas as permissões, os perfis Administrador, PCP, Produção, Gestão/Consulta e Cadastro/Comercial, além do administrador informado por `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Quando nenhuma senha segura é fornecida, o seed gera uma senha temporária e a mostra uma única vez no log local.

Access e refresh tokens são enviados em cookies HTTP-only. Autorizações sensíveis também são validadas na API por permissão RBAC.

## Importação da planilha

Use `/importacoes` para fazer upload do XLSX, revisar problemas e confirmar a importação transacional. O script abaixo executa apenas a pré-validação por linha de comando:

```bash
pnpm --filter @expertex/api import:legacy "caminho/Planilha de apontamento de produção.xlsx"
```

Consulte [docs/IMPORT_LEGACY.md](docs/IMPORT_LEGACY.md) e [docs/SPREADSHEET_MAPPING.md](docs/SPREADSHEET_MAPPING.md).

## Qualidade

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

O Docker/Dokploy recebe toda configuração por variável de ambiente; nenhum segredo deve ser versionado.

Quando a aplicação for publicada em um subcaminho, defina `NEXT_PUBLIC_BASE_PATH` (por exemplo, `/expertex`) durante o build do frontend. A URL pública da API continua sendo informada integralmente em `NEXT_PUBLIC_API_URL`.
