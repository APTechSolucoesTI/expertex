import { categoryView } from './category-view';

describe('visão por categoria do produto', () => {
  const items = [
    { id: 'c', product: { category: 'CURTAIN' } },
    { id: 'p', product: { category: 'BLIND' } },
    { id: 'h', product: { category: 'HARDWARE' } },
  ];
  it('separa os itens de uma OP mista sem modificar os originais', () => {
    expect(categoryView(items, 'CURTAIN').map((item) => item.id)).toEqual([
      'c',
    ]);
    expect(categoryView(items, 'BLIND').map((item) => item.id)).toEqual(['p']);
    expect(items).toHaveLength(3);
  });
  it('Todos mantém inclusive ferragens', () => {
    expect(categoryView(items).map((item) => item.id)).toEqual(['c', 'p', 'h']);
  });
});
