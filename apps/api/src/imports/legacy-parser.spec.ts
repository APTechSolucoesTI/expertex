import * as XLSX from 'xlsx';
import { parseLegacyWorkbook } from './legacy-parser';

const workbookBuffer = () => {
  const workbook = XLSX.utils.book_new();
  const preamble = [[], [], [], [], []];
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ...preamble,
      ['CLIENTES'],
      ['Cliente cadastrado'],
    ]),
    'Cad Clientes',
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ...preamble,
      ['PRODUTOS'],
      ['Produto cadastrado'],
    ]),
    'Cad Produtos',
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ...preamble,
      [
        '1',
        'N°OS',
        'VALOR',
        'DATA LIBERAÇÃO',
        'DESCRIÇÃO PRODUTO',
        'QUANTIDADE',
        'PRAZO DE PRODUÇÃO',
        'COMO ESTA',
      ],
      [
        'Cliente cadastrado',
        'OS-1',
        100,
        new Date(2026, 8, 29),
        null,
        2,
        'terceirizado',
        'terceirizada',
      ],
    ]),
    'Lançamentos',
  );
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

describe('parseLegacyWorkbook', () => {
  it('preserva linha com produto ausente e prazo textual sem criar erro bloqueante', () => {
    const preview = parseLegacyWorkbook(workbookBuffer());

    expect(preview.stats.errors).toBe(0);
    expect(preview.stats.orderLines).toBe(1);
    expect(preview.rows[0]).toMatchObject({
      number: 'OS-1',
      product: 'Produto não informado (legado)',
      quantity: 2,
      outsourced: true,
      status: 'OUTSOURCED',
    });
    expect(preview.rows[0].dueDate).toBe(preview.rows[0].releaseDate);
    expect(preview.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['REPAIRED_PRODUCT', 'REPAIRED_DATE']),
    );
  });
});
