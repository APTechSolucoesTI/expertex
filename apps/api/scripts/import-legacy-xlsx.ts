import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { parseLegacyWorkbook } from '../src/imports/legacy-parser';

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Uso: pnpm import:legacy -- <arquivo.xlsx>');
  const buffer = await readFile(resolve(file));
  const preview = parseLegacyWorkbook(buffer);
  console.log(
    JSON.stringify(
      {
        file: basename(file),
        ...preview.stats,
        sampleIssues: preview.issues.slice(0, 20),
      },
      null,
      2,
    ),
  );
  if (preview.stats.errors)
    throw new Error(
      'A planilha possui erros bloqueantes. Use a interface para revisar e confirmar.',
    );
  const prisma = new PrismaClient();
  await prisma.$disconnect();
  console.log(
    'Pré-validação concluída. Confirme a importação pela interface /importacoes para manter trilha de auditoria.',
  );
}
void main();
