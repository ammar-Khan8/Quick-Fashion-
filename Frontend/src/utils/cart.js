import { API_URL } from '../config/api';

const GUEST_CART_KEY = 'cart:guest';

let authCartCache = [];
let refreshPromise = null;

function notifyCartChange() {
  window.dispatchEvent(new Event('cartChange'));
}

function isAuthenticated() {
  return Boolean(localStorage.getItem('token'));
}

async function tryRefreshToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const expiredToken = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: expiredToken ? { Authorization: `Bearer ${expiredToken}` } : {},
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.accessToken || null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function authFetch(path, options = {}) {
  let token = localStorage.getItem('token');
  if (!token) return null;

  const makeRequest = (bearer) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${bearer}`,
      },
    });

  let res = await makeRequest(token);
  if (res.status === 401) {
    const newToken = await tryRefreshToken();
    if (!newToken) {
      localStorage.removeItem('token');
      localStorage.removeItem('username');
      authCartCache = [];
      window.dispatchEvent(new Event('authChange'));
      notifyCartChange();
      return null;
    }
    localStorage.setItem('token', newToken);
    res = await makeRequest(newToken);
  }

  return res;
}

export function getGuestCart() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.id != null && item.name);
  } catch {
    return [];
  }
}

export function saveGuestCart(items) {
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  notifyCartChange();
}

export function getCart() {
  return isAuthenticated() ? authCartCache : getGuestCart();
}

export function clearAuthCartCache() {
  authCartCache = [];
  notifyCartChange();
}

export async function fetchCart() {
  if (!isAuthenticated()) {
    authCartCache = [];
    return getGuestCart();
  }

  const res = await authFetch('/api/cart', { method: 'GET' });
  if (!res || !res.ok) {
    throw new Error('Failed to load cart.');
  }

  const data = await res.json();
  authCartCache = Array.isArray(data.items) ? data.items : [];
  notifyCartChange();
  return authCartCache;
}

export async function mergeGuestCart() {
  if (!isAuthenticated()) return getGuestCart();

  const guestItems = getGuestCart();
  if (guestItems.length === 0) {
    return fetchCart();
  }

  const res = await authFetch('/api/cart/merge', {
    method: 'POST',
    body: JSON.stringify({ items: guestItems }),
  });

  if (!res || !res.ok) {
    // Preserve cart:guest on failure so no guest items are lost
    throw new Error('Failed to merge guest cart.');
  }

  const data = await res.json();
  localStorage.removeItem(GUEST_CART_KEY);
  authCartCache = Array.isArray(data.items) ? data.items : [];
  notifyCartChange();
  return authCartCache;
}

export async function addToCart({
  id,
  variantId = null,
  name,
  price,
  image,
  size = 'M',
  maxStock = null,
  qty = 1,
}) {
  if (id == null || !name) {
    return { items: getCart(), added: false, reason: 'invalid' };
  }

  if (isAuthenticated()) {
    try {
      const res = await authFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({
          variantId,
          productId: id,
          size,
          qty,
        }),
      });

      if (!res) {
        return { items: authCartCache, added: false, reason: 'error' };
      }

      const data = await res.json();
      if (!res.ok) {
        return {
          items: authCartCache,
          added: false,
          reason: data.reason || 'error',
          error: data.error,
        };
      }

      authCartCache = Array.isArray(data.items) ? data.items : [];
      notifyCartChange();
      return { items: authCartCache, added: true };
    } catch {
      return { items: authCartCache, added: false, reason: 'error' };
    }
  }

  if (maxStock !== null && maxStock !== undefined && maxStock <= 0) {
    return { items: getGuestCart(), added: false, reason: 'out_of_stock' };
  }

  const items = getGuestCart();
  const existingIndex = items.findIndex((item) =>
    variantId != null && item.variantId != null
      ? Number(item.variantId) === Number(variantId)
      : String(item.id) === String(id) && item.size === size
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
      variantId: variantId ?? existing.variantId ?? null,
      maxStock: effectiveMax,
      qty: nextQty,
    };
  } else {
    const initialQty = maxStock !== null && maxStock !== undefined ? Math.min(maxStock, qty) : qty;
    items.push({
      id,
      variantId,
      name,
      price: Number(price) || 0,
      image: image || '',
      size,
      maxStock: maxStock ?? null,
      qty: initialQty,
    });
  }

  saveGuestCart(items);
  return { items, added: true };
}

export async function updateCartQty(item, delta) {
  const nextQty = Math.max(1, (item.qty || 1) + delta);

  if (isAuthenticated() && item.variantId != null) {
    const res = await authFetch(`/api/cart/${item.variantId}`, {
      method: 'PUT',
      body: JSON.stringify({ qty: nextQty }),
    });
    if (!res || !res.ok) {
      throw new Error('Failed to update cart quantity.');
    }
    const data = await res.json();
    authCartCache = Array.isArray(data.items) ? data.items : [];
    notifyCartChange();
    return authCartCache;
  }

  const items = getGuestCart().map((entry) => {
    const matches =
      item.variantId != null && entry.variantId != null
        ? Number(entry.variantId) === Number(item.variantId)
        : String(entry.id) === String(item.id) && entry.size === item.size;
    if (!matches) return entry;

    let clamped = Math.max(1, entry.qty + delta);
    if (entry.maxStock !== null && entry.maxStock !== undefined) {
      clamped = Math.min(Math.max(1, entry.maxStock), clamped);
    }
    return { ...entry, qty: clamped };
  });
  saveGuestCart(items);
  return items;
}

export async function removeFromCart(item) {
  if (isAuthenticated() && item.variantId != null) {
    const res = await authFetch(`/api/cart/${item.variantId}`, {
      method: 'DELETE',
    });
    if (!res || !res.ok) {
      throw new Error('Failed to remove item from cart.');
    }
    const data = await res.json();
    authCartCache = Array.isArray(data.items) ? data.items : [];
    notifyCartChange();
    return authCartCache;
  }

  const items = getGuestCart().filter((entry) =>
    item.variantId != null && entry.variantId != null
      ? Number(entry.variantId) !== Number(item.variantId)
      : !(String(entry.id) === String(item.id) && entry.size === item.size)
  );
  saveGuestCart(items);
  return items;
}

export function getCartCount() {
  return getCart().reduce((sum, item) => sum + (item.qty || 1), 0);
}
