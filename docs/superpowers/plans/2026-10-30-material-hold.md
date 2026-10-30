# Pausa por falta de material

Objetivo: permitir pausar/retomar uma OP com motivo obrigatório e destacar a pendência na fábrica e no PCP.

Decisão: pausa independente das etapas; retomar não recria itens nem muda valores ou prazos. Usar permissão `orders:change_production`, já destinada ao acompanhamento de produção. A OP preserva sua etapa anterior e recebe coluna própria no kanban. Não permitir avanço enquanto pausada.

- [x] Testar descrição obrigatória, conclusão/cancelamento e retomada.
- [x] Adicionar campos opcionais na ordem, migration aditiva, endpoint transacional e auditoria.
- [x] Reutilizar resumo de status, controles e cores semânticas na lista, agenda e kanban.
- [x] Executar testes, lint, typecheck, build e inspeção visual local.

Revisão: preservar registros existentes; validar permissões no servidor; não depender somente da cor. Sem deploy ou alteração de segredos.

Revisão independente: corrigidos bloqueio transacional de movimentações concorrentes e limpeza da pausa no cancelamento. QA em PostgreSQL local: pausar, recarregar, impedir avanço, retomar preservando etapa, cancelar e reabrir. Layout revisado em 1440×900, 768×1024 e 390×844. Migration aplicada também no banco do servidor, sem alterar OPs existentes.
