import * as XLSX from 'xlsx';

export type ImportIssueInput = {
  sheet: string;
  rowNumber?: number;
  field?: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  code: string;
  message: string;
  rawValue?: string;
};
export type LegacyRow = {
  sourceRow: number;
  number: string;
  customer: string;
  releaseDate: string;
  dueDate: string;
  product: string;
  category: 'CURTAIN' | 'BLIND' | 'HARDWARE';
  quantity: number;
  value: number;
  billedQuantity: number;
  productionStart?: string;
  productionEnd?: string;
  status: 'RELEASED' | 'IN_PRODUCTION' | 'OUTSOURCED' | 'COMPLETED';
  outsourced: boolean;
  notes?: string;
};
export type LegacyPreview = {
  customers: string[];
  products: string[];
  rows: LegacyRow[];
  issues: ImportIssueInput[];
  stats: {
    sheets: string[];
    customers: number;
    products: number;
    orderLines: number;
    blinds: number;
    errors: number;
    warnings: number;
    info: number;
  };
};

const text = (value: unknown) => {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value).trim();
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value) ?? '';
};
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const number = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value
    : Number(
        text(value)
          .replace(/R\$/gi, '')
          .replace(/\./g, '')
          .replace(',', '.')
          .replace(/[^0-9.-]/g, ''),
      );
function excelDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'number') {
    const parsed = new Date(Math.round((value - 25569) * 86400000));
    return new Date(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
    );
  }
  const raw = text(value);
  if (!raw) return null;
  const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (br)
    return new Date(
      Number(br[3].length === 2 ? `20${br[3]}` : br[3]),
      Number(br[2]) - 1,
      Number(br[1]),
    );
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
const iso = (date: Date) =>
  new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  ).toISOString();
const get = (row: Record<string, unknown>, ...keys: string[]) => {
  const entries = Object.entries(row);
  for (const key of keys) {
    const found = entries.find(
      ([header]) => normalize(header) === normalize(key),
    );
    if (found) return found[1];
  }
  return undefined;
};

export function parseLegacyWorkbook(buffer: Buffer): LegacyPreview {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const issues: ImportIssueInput[] = [];
  const customers: string[] = [];
  const products: string[] = [];
  const rows: LegacyRow[] = [];
  const customerSheet = workbook.Sheets['Cad Clientes'];
  if (customerSheet)
    for (const row of XLSX.utils.sheet_to_json<Record<string, unknown>>(
      customerSheet,
      { range: 5, defval: null },
    )) {
      const name = text(get(row, 'CLIENTES'));
      if (name) customers.push(name);
    }
  else
    issues.push({
      sheet: 'Cad Clientes',
      severity: 'ERROR',
      code: 'MISSING_SHEET',
      message: 'A aba Cad Clientes não foi encontrada.',
    });
  const productSheet = workbook.Sheets['Cad Produtos'];
  if (productSheet)
    for (const row of XLSX.utils.sheet_to_json<Record<string, unknown>>(
      productSheet,
      { range: 5, defval: null },
    )) {
      const description = text(get(row, 'PRODUTOS'));
      if (description) products.push(description);
    }
  else
    issues.push({
      sheet: 'Cad Produtos',
      severity: 'ERROR',
      code: 'MISSING_SHEET',
      message: 'A aba Cad Produtos não foi encontrada.',
    });
  const knownCustomers = new Set(customers.map(normalize));
  const knownProducts = new Set(products.map(normalize));
  const launchSheet = workbook.Sheets['Lançamentos'];
  if (!launchSheet)
    issues.push({
      sheet: 'Lançamentos',
      severity: 'ERROR',
      code: 'MISSING_SHEET',
      message: 'A aba Lançamentos não foi encontrada.',
    });
  else {
    const source = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      launchSheet,
      { range: 5, defval: null, raw: true },
    );
    source.forEach((row, index) => {
      const rowNumber = index + 7;
      const os = text(get(row, 'N°OS', 'NºOS'));
      if (!os) return;
      const rawCustomer = text(get(row, '1', 'CLIENTE'));
      const rawProduct = text(get(row, 'DESCRIÇÃO PRODUTO'));
      const rawRelease = get(row, 'DATA LIBERAÇÃO');
      const rawDue = get(row, 'PRAZO DE PRODUÇÃO');
      let release = excelDate(rawRelease);
      let due = excelDate(rawDue);
      const rawQuantity = number(get(row, 'QUANTIDADE'));
      const customer = rawCustomer || 'Cliente não informado (legado)';
      const product = rawProduct || 'Produto não informado (legado)';
      const quantity =
        Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
      const rawValue = get(row, 'VALOR');
      const value = number(rawValue);
      const billed = number(get(row, 'QUANTIDADE FATURADA')) || 0;
      if (!rawCustomer)
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'cliente',
          severity: 'WARNING',
          code: 'REPAIRED_CUSTOMER',
          message:
            'Cliente ausente; o registro foi preservado com identificação explícita de legado.',
        });
      else if (!knownCustomers.has(normalize(customer)))
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'cliente',
          severity: 'WARNING',
          code: 'UNREGISTERED_CUSTOMER',
          message: `Cliente "${customer}" não consta no cadastro; será preservado como novo registro.`,
          rawValue: customer,
        });
      if (!rawProduct)
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'produto',
          severity: 'WARNING',
          code: 'REPAIRED_PRODUCT',
          message:
            'Produto ausente; o registro foi preservado como “Produto não informado (legado)”.',
        });
      else if (!knownProducts.has(normalize(product)))
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'produto',
          severity: 'WARNING',
          code: 'UNREGISTERED_PRODUCT',
          message: `Produto "${product}" não consta no cadastro; será preservado como novo registro.`,
          rawValue: product,
        });
      if (!release && due) {
        release = due;
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'dataLiberacao',
          severity: 'WARNING',
          code: 'REPAIRED_DATE',
          message:
            'Data de liberação inválida; o prazo válido foi usado para preservar a linha.',
          rawValue: text(rawRelease),
        });
      }
      if (!due && release) {
        due = release;
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'prazo',
          severity: 'WARNING',
          code: 'REPAIRED_DATE',
          message:
            'Prazo inválido; a data de liberação foi usada e o conteúdo original foi mantido nas observações.',
          rawValue: text(rawDue),
        });
      }
      if (!release || !due)
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'datas',
          severity: 'ERROR',
          code: 'INVALID_DATES',
          message:
            'Liberação e prazo estão ausentes ou inválidos; não há data confiável para preservar a linha.',
          rawValue: `${text(rawRelease)} / ${text(rawDue)}`,
        });
      if (!Number.isFinite(rawQuantity) || rawQuantity <= 0)
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'quantidade',
          severity: 'WARNING',
          code: 'REPAIRED_QUANTITY',
          message:
            'Quantidade inválida; a linha foi preservada com quantidade unitária.',
          rawValue: text(get(row, 'QUANTIDADE')),
        });
      if (!Number.isFinite(value))
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'valor',
          severity: 'WARNING',
          code: 'INVALID_CURRENCY',
          message: 'Valor inválido foi convertido para zero.',
          rawValue: text(rawValue),
        });
      if (!release || !due) return;
      const how = normalize(text(get(row, 'COMO ESTA')));
      const fabrication = normalize(text(get(row, 'STATUS FABRICAÇÃO')));
      const end = excelDate(get(row, 'DATA FINAL DE PRODUÇÃO'));
      const start = excelDate(get(row, 'DIA INICIO PRODUÇÃO'));
      const outsourced =
        how.includes('terceir') || normalize(text(rawDue)).includes('terceir');
      const status: LegacyRow['status'] = end
        ? 'COMPLETED'
        : start
          ? 'IN_PRODUCTION'
          : outsourced
            ? 'OUTSOURCED'
            : 'RELEASED';
      if (
        how &&
        ![
          'faturado',
          'vencido',
          'pedido ok',
          'cortina ok',
          'entregue',
        ].includes(how) &&
        !how.includes('produzindo') &&
        !how.includes('terceir')
      )
        issues.push({
          sheet: 'Lançamentos',
          rowNumber,
          field: 'comoEsta',
          severity: 'INFO',
          code: 'FREE_TEXT_STATUS',
          message: 'Texto operacional será preservado como observação.',
          rawValue: text(get(row, 'COMO ESTA')),
        });
      rows.push({
        sourceRow: rowNumber,
        number: os,
        customer,
        releaseDate: iso(release),
        dueDate: iso(due),
        product,
        category: 'CURTAIN',
        quantity,
        value: Number.isFinite(value) ? value : 0,
        billedQuantity: Math.min(quantity, billed),
        productionStart: start ? iso(start) : undefined,
        productionEnd: end ? iso(end) : undefined,
        status,
        outsourced,
        notes:
          [
            text(get(row, 'OBS')),
            text(get(row, 'COMO ESTA')),
            fabrication,
            !rawProduct ? 'Produto ausente no arquivo legado' : '',
            !excelDate(rawDue) && text(rawDue)
              ? `Prazo original: ${text(rawDue)}`
              : '',
          ]
            .filter(Boolean)
            .join(' | ') || undefined,
      });
    });
  }
  const blindsSheetName = workbook.SheetNames.find(
    (name) => normalize(name) === 'persianas',
  );
  const blindsSheet = blindsSheetName
    ? workbook.Sheets[blindsSheetName]
    : undefined;
  let blindCount = 0;
  if (blindsSheet) {
    const source = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      blindsSheet,
      { defval: null, raw: true },
    );
    source.slice(0, 5000).forEach((row, index) => {
      const os = text(get(row, 'n do pedido'));
      if (!os) return;
      const customer = text(get(row, 'nome cliente'));
      const quantity = number(get(row, 'quantidade'));
      const release = excelDate(get(row, 'data liberação'));
      const due = excelDate(get(row, 'prazo'));
      const end = excelDate(get(row, 'data finalizada'));
      if (!release || !due) {
        issues.push({
          sheet: blindsSheetName ?? 'persianas',
          rowNumber: index + 2,
          severity: 'WARNING',
          code: 'PARTIAL_DATE',
          message: 'Data sem ano não foi importada automaticamente.',
          rawValue: `${text(get(row, 'data liberação'))} / ${text(get(row, 'prazo'))}`,
        });
        return;
      }
      rows.push({
        sourceRow: index + 2,
        number: os,
        customer,
        releaseDate: iso(release),
        dueDate: iso(due),
        product: 'Persiana',
        category: 'BLIND',
        quantity: Number.isFinite(quantity) ? quantity : 1,
        value: 0,
        billedQuantity:
          normalize(text(get(row, 'como esta'))) === 'entregue' ? quantity : 0,
        productionEnd: end ? iso(end) : undefined,
        status:
          end || normalize(text(get(row, 'como esta'))) === 'entregue'
            ? 'COMPLETED'
            : 'RELEASED',
        outsourced: false,
      });
      blindCount++;
    });
  }
  const duplicates = new Map<string, string[]>();
  for (const name of customers) {
    const key = normalize(name);
    duplicates.set(key, [...(duplicates.get(key) ?? []), name]);
  }
  for (const [key, variants] of duplicates)
    if (new Set(variants).size > 1)
      issues.push({
        sheet: 'Cad Clientes',
        severity: 'WARNING',
        code: 'SIMILAR_CUSTOMER',
        message: `Variações de grafia encontradas para "${key}"; nenhum merge automático será feito.`,
        rawValue: [...new Set(variants)].join(' | '),
      });
  return {
    customers,
    products,
    rows,
    issues,
    stats: {
      sheets: workbook.SheetNames,
      customers: customers.length,
      products: products.length,
      orderLines: rows.length,
      blinds: blindCount,
      errors: issues.filter((item) => item.severity === 'ERROR').length,
      warnings: issues.filter((item) => item.severity === 'WARNING').length,
      info: issues.filter((item) => item.severity === 'INFO').length,
    },
  };
}
