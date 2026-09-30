# Importação do legado

O fluxo em `/importacoes` recebe XLSX de até 20 MB, detecta abas, normaliza cabeçalhos/valores, cria um preview persistido, grava os problemas por linha e só importa após confirmação.

## Severidades

- `ERROR`: campo obrigatório/data/quantidade inválidos; bloqueia confirmação.
- `WARNING`: referência fora do cadastro, valor inválido ou data parcial; exige revisão, mas preserva o dado sempre que seguro.
- `INFO`: texto operacional livre mantido em observações/histórico.

## Garantias

- hash SHA-256 impede processar silenciosamente o mesmo arquivo duas vezes;
- confirmação executa em transação;
- nomes semelhantes não são unidos automaticamente;
- OS é string;
- persianas entram no mesmo modelo com categoria `BLIND`;
- cada item recebe evento inicial e a operação gera AuditLog.

O script `scripts/import-legacy-xlsx.ts` pré-valida o arquivo em desenvolvimento; a confirmação deve ser feita pela interface para manter o relatório e a trilha de auditoria.
