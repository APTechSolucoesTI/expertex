# Decisões registradas

1. O cabeçalho `1` da aba `Lançamentos` representa o cliente, confirmado por conteúdo e validação `=CLIENTES`.
2. OS repetidas do mesmo cliente viram uma ordem com vários itens; OS compostas permanecem texto sem separação automática.
3. Cortinas, persianas e ferragens compartilham `Product`/`OrderItem`; a categoria diferencia o fluxo.
4. `COMO ESTA` não vira enum único. Termos reconhecidos orientam a normalização; o texto original permanece em observação/evento.
5. Dias úteis inicialmente consideram segunda a sexta. Capacidade e feriados permanecem extensíveis.
6. Quantidade faturada gera saldo e status PENDENTE/PARCIAL/FATURADO; novos lançamentos ficam em `BillingEntry`.
7. Cadastros históricos são desativados e ordens arquivadas, evitando quebra de referência.
8. Preferências visuais de colunas são locais por `listKey`; dados operacionais permanecem no PostgreSQL.
9. O logo oficial foi extraído do XLSX, sem redesenho ou substituição da marca.
10. SKU é uma identidade técnica gerada pelo servidor. O formulário de produto não aceita edição manual; a família mantém prefixo e contador transacional.
11. A ressincronização de prefixo preserva o número de cada produto, executa todas as trocas em transação e registra auditoria por item. Alterar apenas o nome da categoria não modifica SKUs.
12. PDFs usam um template compartilhado com a logo oficial sobre superfície clara, fonte Inter local e fallback seguro para Helvetica/texto quando um asset não puder ser carregado.
