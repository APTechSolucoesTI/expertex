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
3. Garanta que o PostgreSQL esteja acessível e que a rede externa `dokploy-network` exista.
4. Em desenvolvimento local, execute `docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build`.
5. Acesse `http://localhost:3000`; a API responde em `http://localhost:3001/api/v1`.

O container da API aplica migrations antes de iniciar. O seed é uma etapa explícita de provisionamento inicial (`pnpm db:seed`), não executada em cada reinício: assim, alterações feitas por usuários em códigos, famílias e permissões não são regravadas durante um deploy. Em produção, o Expertex usa o database independente `expertex` dentro do PostgreSQL principal `supabase-db`, acessado pela rede Docker em `supabase-db:5432`. O compose não cria nem gerencia o PostgreSQL principal e não publica portas no host; `docker-compose.local.yml` publica somente web e API para desenvolvimento.

Para uma execução local fora da rede Docker do servidor, ajuste `DATABASE_URL` para um PostgreSQL acessível pela máquina. No servidor, o acesso direto publicado ao PostgreSQL é pela porta `5433`; a porta `5432` do host pertence ao pooler e não deve ser usada como conexão direta.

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

No Dokploy, web e API usam o mesmo domínio: a interface fica na raiz e a API em `/api`. Para a publicação atual, configure `WEB_URL` e `CORS_ORIGINS` como `https://expertex.aptechinfo.com.br:75` e `NEXT_PUBLIC_API_URL` como `https://expertex.aptechinfo.com.br:75/api/v1`.

## Banco, seed e autenticação

O seed cria todas as permissões e os perfis Administrador, PCP, Produção, Financeiro, Gestão/Consulta e Cadastro/Comercial, além do administrador informado por `ADMIN_EMAIL`/`ADMIN_PASSWORD`. O perfil Produção cria e acompanha as ordens sem acesso a valores ou organização administrativa; PCP e Financeiro concentram planejamento, etapas, valores, faturamento e cancelamento. Quando nenhuma senha segura é fornecida, o seed gera uma senha temporária e a mostra uma única vez no log local.

Access e refresh tokens são enviados em cookies HTTP-only. Autorizações sensíveis também são validadas na API por permissão RBAC.

## SKUs e documentos

O SKU de produto é gerado automaticamente a partir da família configurada. A troca de prefixo é feita somente em **Configurações**, com prévia item a item, confirmação explícita e auditoria; a sequência numérica é preservada (`COR-001` → `CR-001`). As migrations criam e relacionam as famílias iniciais sem alterar códigos históricos até que a ressincronização seja confirmada.

Ordens concluídas podem gerar um PDF institucional. Dashboard, analítico e relatórios reutilizam o mesmo template com logo oficial, fonte Inter, cabeçalho, tabelas e paginação. O PDF respeita `orders:export` e nunca inclui valores quando a API não concedeu acesso financeiro.

Clientes recebem códigos sequenciais imutáveis `C0001`, `C0002`…; terceiros recebem `T0001`, `T0002`…. O código é atribuído pelo PostgreSQL, não pelo formulário. A migration `202609300003_party_codes_and_third_parties` conserva os códigos antigos de clientes em `legacy_code`, importa fornecedores textuais já vinculados a terceirizações e associa os registros ao novo cadastro. Para terceirizar um item novo ou movê-lo para a etapa terceirizada, selecione um terceiro ativo.

O cadastro de terceiros fica em **Cadastros → Terceiros** e possui permissões próprias (`third_parties:view/create/edit`), concedidas inicialmente conforme o acesso já existente a ordens e clientes. As visões de O.P. e PCP mostram separadamente o andamento da produção e a situação do prazo; atrasos são exibidos em dias úteis.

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
