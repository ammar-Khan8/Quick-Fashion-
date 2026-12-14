import pool from '../db/postgres.js';

async function fetchUserCart(client, userId) {
  const { rows } = await client.query(
    `SELECT
       ci.variant_id AS "variantId",
       p.id AS id,
       p.name,
       p.price,
       p.image_url AS image,
       pv.size_value AS size,
       pv.stock AS "maxStock",
       ci.qty
     FROM cart_items ci
     JOIN product_variants pv ON pv.id = ci.variant_id
     JOIN products p ON p.id = pv.product_id
     WHERE ci.user_id = $1
     ORDER BY ci.created_at ASC, ci.id ASC`,
    [userId]
  );

  return rows.map((row) => ({
    ...row,
    price: Number(row.price) || 0,
    maxStock: row.maxStock !== null && row.maxStock !== undefined ? Number(row.maxStock) : null,
    qty: Number(row.qty) || 1,
  }));
}

async function resolveVariant(client, { variantId, productId, size }) {
  if (variantId !== undefined && variantId !== null) {
    const parsedVariantId = Number(variantId);
    if (!Number.isInteger(parsedVariantId) || parsedVariantId <= 0) {
      return null;
    }
    const { rows } = await client.query(
      `SELECT id, product_id, size_value, stock
       FROM product_variants
       WHERE id = $1`,
      [parsedVariantId]
    );
    return rows[0] || null;
  }

  const parsedProductId = Number(productId);
  if (!Number.isInteger(parsedProductId) || parsedProductId <= 0 || !size) {
    return null;
  }

  const { rows } = await client.query(
    `SELECT id, product_id, size_value, stock
     FROM product_variants
     WHERE product_id = $1 AND size_value = $2
     LIMIT 1`,
    [parsedProductId, String(size)]
  );
  return rows[0] || null;
}

export async function getCart(req, res) {
  try {
    const items = await fetchUserCart(pool, req.user.id);
    return res.json({ items });
  } catch (error) {
    console.error('getCart error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function addToCart(req, res) {
  try {
    const userId = req.user.id;
    const { variantId, productId, size, qty = 1 } = req.body;
    const parsedQty = Number(qty);

    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer.' });
    }

    const variant = await resolveVariant(pool, { variantId, productId, size });
    if (!variant) {
      return res.status(404).json({ error: 'Product variant not found.' });
    }

    const availableStock = Number(variant.stock ?? 0);
    if (availableStock <= 0) {
      return res.status(400).json({ error: 'This size is out of stock.', reason: 'out_of_stock' });
    }

    const existing = await pool.query(
      'SELECT qty FROM cart_items WHERE user_id = $1 AND variant_id = $2',
      [userId, variant.id]
    );
    const currentQty = existing.rows[0] ? Number(existing.rows[0].qty) : 0;

    if (currentQty >= availableStock) {
      return res.status(400).json({
        error: `Max stock (${availableStock}) already in bag.`,
        reason: 'max_stock',
      });
    }

    const nextQty = Math.min(availableStock, currentQty + parsedQty);

    await pool.query(
      `INSERT INTO cart_items (user_id, variant_id, qty)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, variant_id)
       DO UPDATE SET qty = $3, updated_at = NOW()`,
      [userId, variant.id, nextQty]
    );

    const items = await fetchUserCart(pool, userId);
    return res.status(200).json({ items });
  } catch (error) {
    console.error('addToCart error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function mergeCart(req, res) {
  const userId = req.user.id;
  const guestItems = Array.isArray(req.body?.items) ? req.body.items : [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const rawItem of guestItems) {
      if (!rawItem) continue;
      const parsedQty = Number(rawItem.qty);
      if (!Number.isInteger(parsedQty) || parsedQty <= 0) continue;

      const variant = await resolveVariant(client, {
        variantId: rawItem.variantId,
        productId: rawItem.id ?? rawItem.productId,
        size: rawItem.size,
      });

      if (!variant) continue;

      const availableStock = Number(variant.stock ?? 0);
      if (availableStock <= 0) continue;

      const existing = await client.query(
        'SELECT qty FROM cart_items WHERE user_id = $1 AND variant_id = $2 FOR UPDATE',
        [userId, variant.id]
      );
      const currentQty = existing.rows[0] ? Number(existing.rows[0].qty) : 0;
      const combinedQty = Math.min(availableStock, currentQty + parsedQty);

      await client.query(
        `INSERT INTO cart_items (user_id, variant_id, qty)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, variant_id)
         DO UPDATE SET qty = $3, updated_at = NOW()`,
        [userId, variant.id, combinedQty]
      );
    }

    await client.query('COMMIT');
    const items = await fetchUserCart(pool, userId);
    return res.json({ items });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('mergeCart error:', error);
    return res.status(500).json({ error: 'Failed to merge cart.' });
  } finally {
    client.release();
  }
}

export async function updateCartItem(req, res) {
  try {
    const userId = req.user.id;
    const variantId = Number(req.params.variantId);
    const parsedQty = Number(req.body?.qty);

    if (!Number.isInteger(variantId) || variantId <= 0) {
      return res.status(400).json({ error: 'Invalid variant ID.' });
    }
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer.' });
    }

    const { rows: variantRows } = await pool.query(
      'SELECT id, stock FROM product_variants WHERE id = $1',
      [variantId]
    );
    if (!variantRows.length) {
      return res.status(404).json({ error: 'Product variant not found.' });
    }

    const availableStock = Number(variantRows[0].stock ?? 0);
    if (availableStock <= 0) {
      return res.status(400).json({ error: 'This size is out of stock.' });
    }

    const clampedQty = Math.min(availableStock, parsedQty);

    const result = await pool.query(
      `UPDATE cart_items
       SET qty = $1, updated_at = NOW()
       WHERE user_id = $2 AND variant_id = $3
       RETURNING id`,
      [clampedQty, userId, variantId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Cart item not found.' });
    }

    const items = await fetchUserCart(pool, userId);
    return res.json({ items });
  } catch (error) {
    console.error('updateCartItem error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function removeCartItem(req, res) {
  try {
    const userId = req.user.id;
    const variantId = Number(req.params.variantId);

    if (!Number.isInteger(variantId) || variantId <= 0) {
      return res.status(400).json({ error: 'Invalid variant ID.' });
    }

    await pool.query(
      'DELETE FROM cart_items WHERE user_id = $1 AND variant_id = $2',
      [userId, variantId]
    );

    const items = await fetchUserCart(pool, userId);
    return res.json({ items });
  } catch (error) {
    console.error('removeCartItem error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}
