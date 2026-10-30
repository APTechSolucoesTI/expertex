import { BadRequestException } from '@nestjs/common';

export function validateMaterialHold(
  reason: string | null,
  statuses: string[],
) {
  if (reason === null) return null;
  const text = reason.trim();
  if (!text || text.length > 2000)
    throw new BadRequestException(
      'Informe o material que está faltando (até 2.000 caracteres).',
    );
  if (!statuses.some((status) => !['COMPLETED', 'CANCELED'].includes(status)))
    throw new BadRequestException(
      'Somente ordens em aberto podem ser pausadas.',
    );
  return text;
}
