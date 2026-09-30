# Mapeamento da planilha legada

Fonte analisada: `Planilha de apontamento de produção.xlsx`, recebida em 29/09/2026. A análise incluiu conteúdo, fórmulas, validações, gráficos, tabelas e renderização das abas.

## Inventário real

| Aba            | Conteúdo           | Resultado da análise                                                              |
| -------------- | ------------------ | --------------------------------------------------------------------------------- |
| `Cad Clientes` | lista de clientes  | 110 registros, uma coluna `CLIENTES`                                              |
| `Cad Produtos` | lista de produtos  | 77 registros, uma coluna `PRODUTOS`                                               |
| `Lançamentos`  | controle principal | 1.025 linhas, 18 colunas, 5.986 fórmulas e validações de cliente/produto          |
| `persianas `   | controle paralelo  | 22 registros úteis; a tabela foi dimensionada indevidamente até a linha 1.048.575 |
| `Indicador`    | dashboard Excel    | 4 gráficos: faturado/mês, pendente/mês, status e top 10 produtos                  |
| `Auxiliar`     | pivôs do dashboard | 5 tabelas dinâmicas e filtros de ano                                              |

Período dos lançamentos: 05/01/2025 a 29/09/2026; prazos entre 20/01/2025 e 07/10/2026. Há 262 linhas com prazo em 2025 e 762 em 2026.

## Colunas e destino

| Excel (`Lançamentos`)    | Modelo novo                                   | Regra                                                      |
| ------------------------ | --------------------------------------------- | ---------------------------------------------------------- |
| `STATUS GERAL PEDIDO`    | calculado de `OrderItem.status` e faturamento | não é persistido como enum legado                          |
| `1`                      | `Customer.name`                               | cabeçalho ambíguo identificado como cliente                |
| `N°OS`                   | `Order.number`                                | string; preserva `5380 - 5382`, `7747/1`, pós-venda etc.   |
| `VALOR`                  | `OrderItem.unitValue × quantity`              | valor inválido vira warning e zero, nunca quebra o lote    |
| `DATA LIBERAÇÃO`         | `Order.releaseDate`                           | data sem horário                                           |
| `DESCRIÇÃO PRODUTO`      | `Product.description`                         | produto ausente do cadastro é preservado e sinalizado      |
| `QUANTIDADE`             | `OrderItem.quantity`                          | decimal positivo                                           |
| `DIAS UTEIS`             | calculado pelo backend                        | segunda a sexta, preparado para feriados                   |
| `PRAZO DE PRODUÇÃO`      | `Order.dueDate`/`OrderItem.dueDate`           | item pode sobrescrever prazo da ordem                      |
| `DIAS ATRASO PRODUÇÃO2`  | calculado pelo backend                        | não persistido                                             |
| `DIA INICIO PRODUÇÃO`    | `OrderItem.productionStart`                   | timestamp                                                  |
| `DATA FINAL DE PRODUÇÃO` | `OrderItem.productionEnd`                     | timestamp                                                  |
| `COMO ESTA`              | status normalizado + `notes`/evento           | texto livre é preservado, não transformado em enum gigante |
| `STATUS FABRICAÇÃO`      | prazo calculado                               | antecipado/no prazo/atrasado                               |
| `QUANTIDADE FATURADA`    | `OrderItem.billedQuantity` e `BillingEntry`   | suporta parcial                                            |
| `OBS`                    | `OrderItem.notes`                             | preservada                                                 |
| `ANO/MÊS PRAZO`          | derivados de `dueDate`                        | não persistidos                                            |

## Fórmulas reimplementadas

- Status geral: o Excel usa quantidade faturada igual à quantidade; o sistema separa faturamento e produção.
- Dias úteis: o Excel usa `DIATRABALHOTOTAL`; a API usa regra centralizada e testada.
- Dias de atraso: o Excel subtrai datas corridas; a API calcula dias úteis.
- Status de fabricação: conclusão antes/no/depois do prazo é calculada dinamicamente.
- Ano/mês: derivados em consultas/relatórios.

## Inconsistências verificadas

- 18 números de OS compostos e 5 grupos de OS repetidas.
- 26 grafias de clientes usadas nos lançamentos que não aparecem exatamente no cadastro.
- 122 descrições de produtos fora do cadastro formal.
- Campo monetário com conteúdo `R$` sem número.
- Variações como `FARTURADO`, `FAYURADO`, `FATURADOO`, `FATURADIO` e espaço à esquerda.
- Observações operacionais misturadas a status: `produzindo 29/09`, `pedido ok`, `falta 125/04` etc.
- A aba de persianas usa datas exibidas sem ano; o importador só confirma datas quando o valor Excel contém um ano recuperável.

O importador classifica achados como `ERROR`, `WARNING` ou `INFO`; não realiza merge destrutivo de nomes parecidos.
