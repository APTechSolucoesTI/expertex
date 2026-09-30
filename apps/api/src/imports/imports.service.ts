import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { parseLegacyWorkbook, type LegacyPreview } from './legacy-parser';

const slug = (value: string) =>
  createHash('sha1')
    .update(value.normalize('NFD').toLowerCase())
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService) {}
  list() {
    return this.prisma.importJob.findMany({
      include: { _count: { select: { issues: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }
  async preview(file: Express.Multer.File, userId?: string) {
    if (!file.originalname.toLowerCase().endsWith('.xlsx'))
      throw new BadRequestException('Envie um arquivo XLSX.');
    const hash = createHash('sha256').update(file.buffer).digest('hex');
    const existing = await this.prisma.importJob.findUnique({
      where: { sourceHash: hash },
      include: { issues: true },
    });
    if (existing) return existing;
    const preview = parseLegacyWorkbook(file.buffer);
    return this.prisma.importJob.create({
      data: {
        fileName: file.originalname,
        sourceHash: hash,
        totalRows: preview.rows.length,
        preview,
        createdById: userId,
        issues: {
          create: preview.issues.map((issue) => ({
            ...issue,
            rawValue: issue.rawValue ?? null,
          })),
        },
      },
      include: {
        issues: {
          take: 200,
          orderBy: [{ severity: 'asc' }, { rowNumber: 'asc' }],
        },
      },
    });
  }
  async confirm(id: string, userId?: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException('Importação não encontrada.');
    if (job.status === 'COMPLETED') return job;
    const preview = job.preview as unknown as LegacyPreview;
    if (preview.stats.errors)
      throw new BadRequestException(
        'Corrija os erros bloqueantes antes de confirmar.',
      );
    await this.prisma.importJob.update({
      where: { id },
      data: { status: 'PROCESSING' },
    });
    try {
      const count = await this.prisma.$transaction(
        async (tx) => {
          const customerIds = new Map<string, string>();
          const productIds = new Map<string, string>();
          const orderIds = new Map<string, string>();
          const skuFamilies = new Map(
            (
              await tx.productSkuFamily.findMany({
                select: { id: true, category: true },
              })
            ).map((family) => [family.category, family.id]),
          );
          for (const customerName of preview.customers) {
            const customerKey = customerName.trim().toLowerCase();
            if (customerIds.has(customerKey)) continue;
            const externalId = slug(customerKey);
            const customer = await tx.customer.upsert({
              where: {
                source_externalId: { source: 'legacy-xlsx', externalId },
              },
              update: { name: customerName },
              create: {
                name: customerName,
                source: 'legacy-xlsx',
                externalId,
              },
            });
            customerIds.set(customerKey, customer.id);
          }
          for (const productDescription of preview.products) {
            const productKey = `CURTAIN:${productDescription.trim().toLowerCase()}`;
            if (productIds.has(productKey)) continue;
            const externalId = slug(productKey);
            const product = await tx.product.upsert({
              where: {
                source_externalId: { source: 'legacy-xlsx', externalId },
              },
              update: {
                description: productDescription,
                skuFamilyId: skuFamilies.get('CURTAIN'),
              },
              create: {
                sku: `LEG-${externalId}`,
                description: productDescription,
                category: 'CURTAIN',
                skuFamilyId: skuFamilies.get('CURTAIN'),
                unit: 'UN',
                source: 'legacy-xlsx',
                externalId,
              },
            });
            productIds.set(productKey, product.id);
          }
          for (const row of preview.rows) {
            const customerKey = row.customer.trim().toLowerCase();
            let customerId = customerIds.get(customerKey);
            if (!customerId) {
              const externalId = slug(customerKey);
              const customer = await tx.customer.upsert({
                where: {
                  source_externalId: { source: 'legacy-xlsx', externalId },
                },
                update: { name: row.customer },
                create: {
                  name: row.customer,
                  source: 'legacy-xlsx',
                  externalId,
                },
              });
              customerId = customer.id;
              customerIds.set(customerKey, customerId);
            }
            const productKey = `${row.category}:${row.product.trim().toLowerCase()}`;
            let productId = productIds.get(productKey);
            if (!productId) {
              const externalId = slug(productKey);
              const product = await tx.product.upsert({
                where: {
                  source_externalId: { source: 'legacy-xlsx', externalId },
                },
                update: { skuFamilyId: skuFamilies.get(row.category) },
                create: {
                  sku: `LEG-${externalId}`,
                  description: row.product,
                  category: row.category,
                  skuFamilyId: skuFamilies.get(row.category),
                  unit: 'UN',
                  source: 'legacy-xlsx',
                  externalId,
                },
              });
              productId = product.id;
              productIds.set(productKey, productId);
            }
            const orderKey = `${row.number}|${customerKey}`;
            let orderId = orderIds.get(orderKey);
            if (!orderId) {
              const externalId = slug(orderKey);
              const order = await tx.order.upsert({
                where: {
                  source_externalId: { source: 'legacy-xlsx', externalId },
                },
                update: {},
                create: {
                  number: row.number,
                  customerId,
                  releaseDate: new Date(row.releaseDate),
                  dueDate: new Date(row.dueDate),
                  source: 'legacy-xlsx',
                  externalId,
                  createdById: userId,
                  updatedById: userId,
                },
              });
              orderId = order.id;
              orderIds.set(orderKey, orderId);
            }
            const item = await tx.orderItem.create({
              data: {
                orderId,
                productId,
                quantity: row.quantity,
                unitValue: row.quantity ? row.value / row.quantity : 0,
                dueDate: new Date(row.dueDate),
                billedQuantity: row.billedQuantity,
                status: row.status,
                outsourced: row.outsourced,
                productionStart: row.productionStart
                  ? new Date(row.productionStart)
                  : null,
                productionEnd: row.productionEnd
                  ? new Date(row.productionEnd)
                  : null,
                notes: row.notes,
              },
            });
            await tx.productionEvent.create({
              data: {
                orderItemId: item.id,
                newStatus: row.status,
                note: `Importado da linha ${row.sourceRow}`,
                userId,
              },
            });
          }
          await tx.auditLog.create({
            data: {
              userId,
              action: 'IMPORT',
              entity: 'LegacyWorkbook',
              entityId: id,
              newValue: { rows: preview.rows.length, file: job.fileName },
            },
          });
          return preview.rows.length;
        },
        { timeout: 120000 },
      );
      return this.prisma.importJob.update({
        where: { id },
        data: {
          status: 'COMPLETED',
          importedRows: count,
          completedAt: new Date(),
        },
        include: { issues: true },
      });
    } catch (error) {
      await this.prisma.importJob.update({
        where: { id },
        data: { status: 'FAILED' },
      });
      throw error;
    }
  }
}
