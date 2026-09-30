# Permissões e perfis

Permissões seguem `recurso:ação`. Recursos: dashboard, PCP, pedidos, clientes, produtos, materiais, relatórios, importações, usuários, perfis, configurações e auditoria. Ações: visualizar, criar, editar, arquivar, alterar produção, faturar, exportar e administrar.

Perfis iniciais:

- Administrador: acesso completo.
- PCP: operação de pedidos, produção, prazos, faturamento e relatórios.
- Produção: consulta de ordens/materiais e mudança de etapa.
- Gestão / Consulta: dashboard, PCP, pedidos e relatórios em leitura.
- Cadastro / Comercial: clientes, produtos, criação/edição de pedidos e consulta da produção.

A matriz em `/perfis` edita as relações `RolePermission`. Ocultar uma ação na UI não substitui a validação do guard na API.
