# Arquitetura

O sistema é um monorepo pnpm com separação explícita entre interface, API e contratos. O navegador nunca acessa o banco diretamente.

## Fluxo

`Next.js → API NestJS /api/v1 → Prisma → PostgreSQL`

- A API centraliza regras de prazo, transições de produção, faturamento e auditoria.
- O cliente usa TanStack Query para cache, invalidação e estados remotos.
- A autenticação usa access/refresh JWT em cookies HTTP-only.
- A autorização é RBAC por `resource:action` e é aplicada por guard na API.
- Registros históricos são arquivados/desativados; ordens mantêm eventos de produção e logs de auditoria.

## Domínios

Auth/RBAC, cadastros, pedidos/itens, materiais, produção, faturamento, terceirização, capacidade, dashboard/relatórios, importação e auditoria. `source`, `externalId` e `integrationMetadata` desacoplam as entidades da planilha e deixam integrações futuras possíveis.

## Persistência e índices

PostgreSQL com UUID, timestamps timezone-aware, decimais para quantidades/valores, chaves estrangeiras e índices para OS, cliente, prazo, status, produto, categoria, material e auditoria. A migration inicial está em `apps/api/prisma/migrations/202609290001_initial`.
