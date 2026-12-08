import { BadRequestException } from '@nestjs/common';

export function validateHardwareLinks(
  items: Array<{ id: string; category: string; parentItemId?: string | null }>,
) {
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const item of items) {
    if (!item.parentItemId) continue;
    const parent = byId.get(item.parentItemId);
    if (
      item.category !== 'HARDWARE' ||
      !parent ||
      parent.id === item.id ||
      !['CURTAIN', 'BLIND'].includes(parent.category)
    )
      throw new BadRequestException(
        'Vincule a ferragem a uma cortina ou persiana desta mesma OP.',
      );
  }
}
