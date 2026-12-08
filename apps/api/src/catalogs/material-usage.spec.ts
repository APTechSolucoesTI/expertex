import { materialUsageFilter, compatibleMaterialUsage } from './material-usage';

import { materialUpdateSchema } from '@expertex/shared';
describe('materiais por operação', () => {
  it('atualizar descrição não redefine a aplicação', () => {
    const data = materialUpdateSchema.parse({
      description: 'Tecido atualizado',
    });
    expect(data.usage).toBeUndefined();
  });
  it('cadastro separa exatamente cada classificação', () => {
    expect(materialUsageFilter('CURTAIN')).toEqual({ usage: 'CURTAIN' });
    expect(materialUsageFilter('COMMON')).toEqual({ usage: 'COMMON' });
    expect(materialUsageFilter('HARDWARE')).toEqual({ usage: 'HARDWARE' });
    expect(materialUsageFilter()).toEqual({});
  });
  it('OP oferece a categoria do produto mais uso comum', () => {
    expect(materialUsageFilter(undefined, 'BLIND')).toEqual({
      usage: { in: ['COMMON', 'BLIND'] },
    });
    expect(materialUsageFilter(undefined, 'HARDWARE')).toEqual({
      usage: { in: ['COMMON', 'HARDWARE'] },
    });
  });
  it('não permite material de persiana para cortina, mas aceita comum', () => {
    expect(compatibleMaterialUsage('COMMON', 'CURTAIN')).toBe(true);
    expect(compatibleMaterialUsage('CURTAIN', 'CURTAIN')).toBe(true);
    expect(compatibleMaterialUsage('BLIND', 'CURTAIN')).toBe(false);
    expect(compatibleMaterialUsage('HARDWARE', 'HARDWARE')).toBe(true);
    expect(compatibleMaterialUsage('COMMON', 'HARDWARE')).toBe(true);
    expect(compatibleMaterialUsage('CURTAIN', 'HARDWARE')).toBe(false);
    expect(compatibleMaterialUsage('HARDWARE', 'CURTAIN')).toBe(false);
  });
});
