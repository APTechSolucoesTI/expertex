# Expertex — PCP e Controle de Produção

Sistema web full-stack para controlar pedidos, produção, prazos, materiais, faturamento parcial, terceirização, capacidade e indicadores da Expertex.

## Arquitetura

- `apps/web`: Next.js 15, React 19, Tailwind CSS 4, shadcn/ui, TanStack Query/Table, React Hook Form, Zod e Recharts.
- `apps/api`: NestJS 11, Prisma e PostgreSQL, API versionada em `/api/v1`, Swagger em `/api/docs`.
- `packages/shared`: schemas, contratos e permissões compartilhados.
- `apps/api/prisma/migrations`: schema versionado do PostgreSQL.
- `docs`: mapeamento do legado e decisões arquiteturais.

Campos de seleção usam `SearchableSelect` (pesquisa, teclado, carregamento, vazio e erro). `CatalogPicker` busca clientes por nome, nome fantasia ou código, e produtos/materiais por descrição ou código na API, em páginas de 30 com **Carregar mais**. A opção escolhida permanece visível ao alterar a pesquisa; a seleção não é limitada aos primeiros 100 registros. Terceiros seguem o mesmo padrão com paginação, preservando a API legada de opções para consumidores sem parâmetro `page`.

## Execução com Docker

No cadastro da OP, perfis com `orders:bill` podem preencher **Valor para distribuir (R$)** e clicar em **Distribuir** para repartir o valor proporcionalmente às quantidades, com centavos exatos. Cada **Valor do item (R$)** pode ser ajustado manualmente; o **Total do pedido** acompanha a soma dos itens. O servidor rejeita totais divergentes e valores inválidos. Os valores dos itens alimentam faturamento e relatórios por produto. Pedidos antigos mantêm sua forma de cálculo. A migration `202610270001_order_creation_totals` acrescenta somente campos opcionais e constraints, sem regravar pedidos existentes.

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

## Fluxos de produção e terceiros

Em **Ordens de produção** e **PCP**, o Kanban interno segue **Aguardando → Liberado → Em produção → Finalizado → Faturado**. `COMPLETED` continua sendo o estado de produção salvo no banco; a coluna Faturado é calculada a partir da quantidade integral faturada. Faturamentos parciais permanecem em Finalizado. Valores e quantidades financeiras continuam restritos por RBAC; o andamento pode ser consultado pela fábrica.

Kanban, agenda e listas apresentam o **pedido inteiro**, com quantidade total e quantidade de cada modelo. A agenda posiciona o pedido uma única vez pelo prazo da ordem, preservando os prazos específicos dos itens no cartão e no detalhe. A etapa do Kanban considera o item ativo menos adiantado; o pedido só fica Finalizado ou Faturado quando todos os itens ativos alcançam essas etapas. Mover um cartão avança os itens pendentes em uma transação auditada, sem retroceder itens adiantados nem reativar cancelados. Filtros e paginação usam a etapa do pedido antes de consultar a página.

A aba **Terceiros** acompanha a ordem inteira em **Enviado → Recebido novamente → Faturado**. A ação **Terceirizar ordem inteira**, no detalhe aberto pelo PCP, exige um terceiro ativo e move todos os itens ativos em uma transação auditada. Ordens novas também podem ser criadas integralmente terceirizadas. Registrar o recebimento preserva a origem terceirizada: a ordem permanece nessa aba. É possível faturar sem registrar retorno à fábrica.

No PCP, Terceiros usa o mesmo padrão de cartões e colunas do Kanban interno. Arrastar ou usar **Mover para… → Recebido novamente** registra o recebimento da ordem inteira. A opção **Faturado** abre o detalhe para registrar o faturamento; a ordem muda de coluna quando todos os itens ativos estão integralmente faturados. O menu interno oferece somente o próximo passo da produção (Liberado, Em produção ou Finalizado); terceirizar é uma ação da ordem.

**Cancelados** ficam em uma aba de consulta e saem da agenda, sem exclusão do histórico. Terceirizados continuam na agenda pelo prazo informado. As listagens possuem paginação no servidor; a agenda carrega todas as páginas do período. A migration `202610090001_order_board_views` adiciona somente um índice para as consultas; não altera pedidos, faturamentos ou datas históricas.

Com a API rodando contra um **banco local isolado** e o seed aplicado, execute `pnpm --filter @expertex/api test:boards` para validar os fluxos completos, privacidade financeira e permissões. O teste cria registros e recusa URLs remotas. `BOARD_TEST_API_URL` e `BOARD_TEST_PASSWORD` permitem configurar a execução local.

## Capacidade diária da fábrica

Em **Configurações → Capacidade de produção**, defina um único limite geral por dia, a unidade e os dias de trabalho (padrão: segunda a sexta). Nos demais dias o limite é zero. Uma exceção por data substitui o limite, inclusive com zero para paradas ou um valor positivo para turno extra. Ao removê-la, volta a valer o padrão. Todas as alterações são auditadas e exigem `settings:edit`.

O gráfico **Capacidade × produção**, na visão executiva do dashboard, respeita os filtros do painel. Compara a referência atual com a quantidade prevista no prazo de cada item/OP e a quantidade concluída em `productionEnd` (ou no último evento de conclusão quando a data não existir), no fuso de São Paulo. Considera apenas produção própria, não cancelada, na mesma unidade; não soma metros com unidades, não usa faturamento como conclusão e não inventa apontamentos parciais. Itens sem data confiável de conclusão são sinalizados. Alterar o padrão recalcula a referência histórica exibida, não as OPs.

Períodos de até 62 dias mostram linhas diárias, até 370 dias mostram totais semanais e os maiores mostram totais mensais. A sobrecarga é sempre calculada dia a dia, sem compensar um dia excedido com outro ocioso. **Analítico** abre a comparação diária com filtros de data, busca, paginação superior/inferior, links para as OPs previstas/concluídas e exportação Excel/PDF (`reports:export`).

A migration `202610020001_daily_production_capacity` adiciona `production_capacity_plan`, `production_capacity_exceptions` e um índice de conclusão das OPs. Os registros antigos por categoria/data em `production_capacities` são preservados e exibidos para consulta; não são convertidos automaticamente em um limite geral. Não há novas variáveis de ambiente. Após publicar, configure o valor geral da fábrica.

## Importação da planilha

Use `/importacoes` para fazer upload do XLSX, revisar problemas e confirmar a importação transacional. O script abaixo executa apenas a pré-validação por linha de comando:

```bash
pnpm --filter @expertex/api import:legacy "caminho/Planilha de apontamento de produção.xlsx"
```

Consulte [docs/IMPORT_LEGACY.md](docs/IMPORT_LEGACY.md) e [docs/SPREADSHEET_MAPPING.md](docs/SPREADSHEET_MAPPING.md).

## Qualidade

### Finalização e períodos de análise

Cada item mantém a finalização em `productionEnd`. A OP mantém `completedAt`, calculada no banco como a última finalização dos itens ativos, desde que todos estejam concluídos com data confirmada. Itens cancelados são desconsiderados. A reabertura limpa a finalização da OP e uma nova conclusão a recalcula. O trigger cobre alterações pela API e importações, dentro da mesma transação.

Dashboard, Analítico e Relatórios permitem escolher **Período por → Prazo de entrega / Data de finalização**. Na segunda opção, os limites inclusivos usam o dia de São Paulo e a finalização da OP, independentemente do prazo original. A evolução mensal segue o critério selecionado. CSV, Excel e PDF respeitam a mesma seleção. Datas de OP e item são exibidas no Analítico e a finalização da OP aparece em seu detalhe. Os filtros e a aba do dashboard são preservados na URL e durante a sessão, inclusive ao retornar pelo menu ou pelo Analítico.

A migration `202611260001_order_completion` consolida as datas existentes e recupera datas ausentes somente quando há transição real de conclusão nos eventos, auditoria ou recebimento do terceiro. Cada recuperação de item gera auditoria. Eventos de importação e `updatedAt` não definem a finalização. Registros sem evidência continuam sem data e não entram em análises por finalização. Itens concluídos sem data também ficam fora dos percentuais de pontualidade. Nenhuma variável de ambiente adicional.

### Etapas dos terceiros

A aba Terceiros segue a sequência **Enviado para Corte → Enviado para Terceiro → Recebido Novamente → Faturado → Falta de Material**. Novas OPs cadastradas como terceirizadas começam no corte. O envio direto pelo botão de terceirização registra o envio ao terceiro. O campo `Outsourcing.stage` mantém a preparação persistida por item, enquanto retorno e faturamento continuam derivados dos registros existentes. A migration `202611160001_outsourcing_cutting` mantém as terceirizações existentes como enviadas ao terceiro. As mudanças entre corte e envio exigem `orders:change_production`, respeitam a pausa por material e ficam na auditoria. O recebimento exige envio ao terceiro. Nenhuma variável de ambiente adicional.

### Materiais por operação

O dashboard possui a aba **Materiais**, com busca paginada no servidor, seleção de material e múltiplas categorias de produto. O período segue o critério do painel (prazo ou finalização). Os totais somam a quantidade do vínculo `OrderItemMaterial`, sem multiplicar pela quantidade do produto; excluem OPs arquivadas e itens cancelados. Representam materiais registrados nas vendas/OPs, não consumo de estoque nem faturamento financeiro. A categoria vem do produto do item, independentemente da aplicação atual do material.

Os totais e o Top 10 mantêm unidades separadas. O ranking compara a quantidade somente na unidade escolhida, em ordem decrescente. A unidade histórica da associação é preservada; apenas as grafias M/metro/metros são agrupadas em metros. Materiais desativados continuam acessíveis para consulta histórica. Clique no material ou no ranking para abrir o Analítico em `/dashboard/materiais`, com paginação no servidor e exportação completa em Excel/PDF. A data de liberação identifica a venda/OP, e o relatório também apresenta prazo e finalização. Filtros e retorno ao painel são preservados. Endpoints exigem `dashboard:view` e não retornam valores financeiros. Não há nova migration ou variável de ambiente. Teste de integração local: `node apps/api/test/material-sales.e2e.mjs`, com `DATABASE_URL`, `MATERIAL_TEST_URL` (opcional) e `MATERIAL_TEST_PASSWORD` apontando para um ambiente isolado.

O cadastro de materiais possui **Aplicação: Cortinas, Persianas, Ferragens ou Uso comum**, independente do tipo (tecido, trilho, varão etc.). A listagem permite filtrar cada aplicação ou exibir Todos. A migration `202611120001_material_usage` adiciona a classificação e o índice por aplicação/ativo. A migration `202611120002_existing_materials_curtain` classifica todos os materiais existentes como Cortinas, conforme solicitado, preservando os vínculos com OPs. A migration `202612080002_material_hardware` acrescenta Ferragens às opções, preservando os cadastros atuais. Novos cadastros começam com Uso comum.

Na criação/edição da OP, a seleção de materiais pesquisa no servidor usando o produto do item e inclui sua categoria mais Uso comum. Para produtos de ferragens, oferece Ferragens e Uso comum. Trocar o produto atualiza as opções; a API rejeita novas associações incompatíveis. Reclassificar um material não apaga vínculos históricos: uma associação já existente pode ser mantida se o produto do item continuar o mesmo. Alterar o produto exige materiais compatíveis. Permissões permanecem as de cadastro/edição já existentes. Nenhuma variável nova de ambiente.

### Cortinas, persianas e ferragens na mesma OP

O seletor **Visão do PCP** oferece **Todos** (padrão), **Cortinas**, **Persianas** e **Ferragens**, reutilizando a categoria dos produtos. A escolha vale para kanban, lista administrativa, terceiros, cancelados e agenda no PCP e na produção. Mudar a categoria retorna à primeira página. O dashboard aplica a mesma categoria aos indicadores, ao Analítico e às exportações.

Cada OP aparece uma vez por visão. Em Todos, o cartão reúne seus itens com status e quantidades por unidade. Em uma categoria, a etapa exibida e as movimentações de produção/terceiros abrangem somente os itens daquela categoria. O status geral permanece visível quando diferente. A conclusão da OP exige todos os itens ativos concluídos. Cancelamento administrativo e falta de material continuam valendo para a OP. O detalhe e a edição carregam todos os itens. Valores por item são filtrados, e o total fixo de uma OP mista aparece como **Total não rateado**.

No cadastro, **Adicionar trilho ou varão** inclui uma ferragem vinculada ao item de cortina/persiana. **Adicionar ferragem avulsa** permite pedidos apenas de ferragens. O produto define o modelo, e `quantity` contém a **metragem total**, com até três casas decimais. Novas ferragens gravam `OrderItem.unit = M`; `parentItemId` registra o vínculo na mesma OP. A API valida a categoria e a origem do vínculo. Unidades e quantidades históricas são preservadas, sem converter peças antigas em metros. A migration `202612080001_order_hardware` adiciona as duas colunas, chave estrangeira, constraint contra autorreferência e índice. Nenhuma variável de ambiente adicional.

### Pausa por falta de material

No detalhe da OP (fábrica ou PCP), **Falta de material** registra uma descrição obrigatória. A ação exige `orders:change_production`; não concede acesso financeiro. A pendência permanece após recarregar, aparece em vermelho com texto na lista e na agenda e tem coluna própria nos kanbans de produção e terceiros. **Material disponível / retomar** remove a pausa e mantém a etapa, os itens e os prazos anteriores. Enquanto pausada, a API impede avanço de etapa, envio ou recebimento de terceiro; o cancelamento limpa a pausa. Operações são auditadas e serializadas por bloqueio da ordem. Migration aditiva: `202610300001_material_hold`. Sem variáveis novas de ambiente.

### Edição de ordens de produção

O botão **Editar OP** fica no **PCP Administrativo** (kanban, lista e terceiros) e no detalhe aberto pelo PCP (`origem=pcp`), nunca na visão da fábrica. Exige acesso ao PCP (`pcp:view`) e **Ordens de produção → Editar** (`orders:edit`), as mesmas permissões validadas pelo `PATCH /orders/:id` e pelos endpoints de opções. A edição atualiza número, cliente, liberação, prazos, observações, produto, quantidade e materiais dos itens existentes, sem recriar itens nem alterar valores, faturamento ou etapas. Nas OPs terceirizadas, permite trocar o terceiro responsável preservando envio, recebimento e histórico. Os seletores pesquisam cadastros ativos com paginação no servidor, sem exigir acesso às telas de cadastro.

Alterações são transacionais e auditadas. Uma versão desatualizada exige recarregar a OP; ordens arquivadas não são editáveis. Quantidade menor que a já faturada e troca de produto já faturado são recusadas. A edição também permite acrescentar ferragens com metragem e vínculo. Novas linhas começam com valor zero para definição posterior pelo financeiro, mantendo os valores anteriores e os itens históricos. Acrescentar um item pendente reabre a conclusão geral da OP.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

O Docker/Dokploy recebe toda configuração por variável de ambiente; nenhum segredo deve ser versionado.

Quando a aplicação for publicada em um subcaminho, defina `NEXT_PUBLIC_BASE_PATH` (por exemplo, `/expertex`) durante o build do frontend. A URL pública da API continua sendo informada integralmente em `NEXT_PUBLIC_API_URL`.
