const calculateCartTotal = (cart) =>
  cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

const canAddStock = (currentQty, availableStock) =>
  availableStock > 0 && currentQty < availableStock;

describe('Lógica del Carrito de Compras', () => {
  test('calcula correctamente el total de varios productos', () => {
    const cart = [
      { name: 'Barra de Avena', price: 4500, quantity: 2 },
      { name: 'Proteína Whey', price: 120000, quantity: 1 },
    ];
    expect(calculateCartTotal(cart)).toBe(129000);
  });

  test('bloquea agregar más unidades si se alcanza el stock disponible', () => {
    expect(canAddStock(2, 5)).toBe(true);
    expect(canAddStock(5, 5)).toBe(false);
    expect(canAddStock(0, 0)).toBe(false);
  });
});