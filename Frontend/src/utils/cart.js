const CART_KEY = 'cart';

export function getCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Filter out any malformed entries missing an id or name
    return parsed.filter((item) => item && item.id != null && item.name);
  } catch {
    return [];
  }
}

export function saveCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('cartChange'));
}

export function addToCart({ id, name, price, image, size = 'M', maxStock = null, qty = 1 }) {
  if (id == null || !name) return { items: getCart(), added: false, reason: 'invalid' };
  if (maxStock !== null && maxStock !== undefined && maxStock <= 0) {
    return { items: getCart(), added: false, reason: 'out_of_stock' };
  }

  const items = getCart();
  const existingIndex = items.findIndex(
    (item) => String(item.id) === String(id) && item.size === size
  );

  if (existingIndex >= 0) {
    const existing = items[existingIndex];
    const effectiveMax = maxStock ?? existing.maxStock ?? null;
    if (effectiveMax !== null && existing.qty >= effectiveMax) {
      return { items, added: false, reason: 'max_stock' };
    }
    const nextQty =
      effectiveMax !== null ? Math.min(effectiveMax, existing.qty + qty) : existing.qty + qty;
    items[existingIndex] = {
      ...existing,
      maxStock: effectiveMax,
      qty: nextQty,
    };
  } else {
    const initialQty = maxStock !== null && maxStock !== undefined ? Math.min(maxStock, qty) : qty;
    items.push({
      id,
      name,
      price: Number(price) || 0,
      image: image || '',
      size,
      maxStock: maxStock ?? null,
      qty: initialQty,
    });
  }

  saveCart(items);
  return { items, added: true };
}

export function updateCartQty(id, size, delta) {
  const items = getCart().map((item) => {
    if (String(item.id) !== String(id) || item.size !== size) return item;
    let nextQty = Math.max(1, item.qty + delta);
    if (item.maxStock !== null && item.maxStock !== undefined) {
      nextQty = Math.min(Math.max(1, item.maxStock), nextQty);
    }
    return { ...item, qty: nextQty };
  });
  saveCart(items);
  return items;
}

export function removeFromCart(id, size) {
  const items = getCart().filter(
    (item) => !(String(item.id) === String(id) && item.size === size)
  );
  saveCart(items);
  return items;
}

export function getCartCount() {
  return getCart().reduce((sum, item) => sum + (item.qty || 1), 0);
}
