import { validateHardwareLinks } from './hardware';

describe('ferragens da mesma OP', () => {
  it('permite ferragem avulsa ou vinculada a cortina/persiana', () => {
    expect(() =>
      validateHardwareLinks([
        { id: 'curtain', category: 'CURTAIN' },
        { id: 'rail', category: 'HARDWARE', parentItemId: 'curtain' },
        { id: 'rod', category: 'HARDWARE' },
      ]),
    ).not.toThrow();
  });
  it('rejeita vínculo fora da OP, circular ou entre ferragens', () => {
    for (const parentItemId of ['other', 'rail', 'rod'])
      expect(() =>
        validateHardwareLinks([
          { id: 'rail', category: 'HARDWARE', parentItemId },
          { id: 'rod', category: 'HARDWARE' },
        ]),
      ).toThrow();
    expect(() =>
      validateHardwareLinks([
        { id: 'curtain', category: 'CURTAIN', parentItemId: 'blind' },
        { id: 'blind', category: 'BLIND' },
      ]),
    ).toThrow();
  });
});
