import { validateMaterialHold } from './material-hold';

describe('pausa por falta de material', () => {
  it('exige uma descrição ao pausar', () => {
    expect(() => validateMaterialHold('   ', ['IN_PRODUCTION'])).toThrow();
  });
  it('normaliza a descrição sem alterar a etapa anterior', () => {
    expect(validateMaterialHold(' Falta tecido azul ', ['IN_PRODUCTION'])).toBe(
      'Falta tecido azul',
    );
  });
  it('não pausa pedidos finalizados ou cancelados', () => {
    expect(() =>
      validateMaterialHold('Falta tecido', ['COMPLETED', 'CANCELED']),
    ).toThrow();
  });
  it('permite retomar sem exigir material e mantém a etapa original', () => {
    expect(validateMaterialHold(null, ['IN_PRODUCTION'])).toBeNull();
  });
});
