import pool from '../db/postgres.js';

const ADDRESS_SELECT = `
  id, user_id, label, full_name, phone, address_line1, address_line2,
  city, state, postal_code, country, is_default, created_at
`;

async function fetchUserAddresses(client, userId) {
  const { rows } = await client.query(
    `SELECT ${ADDRESS_SELECT}
     FROM user_addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at ASC, id ASC`,
    [userId]
  );
  return rows;
}

function validateAddressInput(body) {
  const label = String(body?.label || '').trim();
  const fullName = String(body?.full_name || '').trim();
  const phone = String(body?.phone || '').trim();
  const line1 = String(body?.address_line1 || '').trim();
  const line2 = String(body?.address_line2 || '').trim() || null;
  const city = String(body?.city || '').trim();
  const state = String(body?.state || '').trim();
  const postalCode = String(body?.postal_code || '').trim();
  const country = String(body?.country || 'India').trim() || 'India';
  const isDefault = Boolean(body?.is_default);

  if (!label || !fullName || !phone || !line1 || !city || !state || !postalCode) {
    return {
      error: 'Label, full name, phone, address line 1, city, state, and postal code are required.',
    };
  }

  return {
    data: {
      label,
      fullName,
      phone,
      line1,
      line2,
      city,
      state,
      postalCode,
      country,
      isDefault,
    },
  };
}

export async function getAddresses(req, res) {
  try {
    const addresses = await fetchUserAddresses(pool, req.user.id);
    return res.json({ addresses });
  } catch (error) {
    console.error('getAddresses error:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function addAddress(req, res) {
  const { data, error } = validateAddressInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const userId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const countRes = await client.query(
      'SELECT COUNT(*)::int AS count FROM user_addresses WHERE user_id = $1',
      [userId]
    );
    const shouldBeDefault = data.isDefault || countRes.rows[0].count === 0;

    if (shouldBeDefault) {
      await client.query(
        'UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1 AND is_default = TRUE',
        [userId]
      );
    }

    await client.query(
      `INSERT INTO user_addresses (
         user_id, label, full_name, phone, address_line1, address_line2,
         city, state, postal_code, country, is_default
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        userId,
        data.label,
        data.fullName,
        data.phone,
        data.line1,
        data.line2,
        data.city,
        data.state,
        data.postalCode,
        data.country,
        shouldBeDefault,
      ]
    );

    await client.query('COMMIT');
    const addresses = await fetchUserAddresses(pool, userId);
    return res.status(201).json({ addresses });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('addAddress error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  } finally {
    client.release();
  }
}

export async function updateAddress(req, res) {
  const addressId = Number(req.params.id);
  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ error: 'Invalid address ID.' });
  }

  const { data, error } = validateAddressInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const userId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT id, is_default FROM user_addresses WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [addressId, userId]
    );
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Address not found.' });
    }

    if (data.isDefault) {
      await client.query(
        'UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1 AND is_default = TRUE AND id <> $2',
        [userId, addressId]
      );
    }

    const nextDefault = data.isDefault ? true : existing.rows[0].is_default;

    await client.query(
      `UPDATE user_addresses
       SET label = $1, full_name = $2, phone = $3, address_line1 = $4,
           address_line2 = $5, city = $6, state = $7, postal_code = $8,
           country = $9, is_default = $10
       WHERE id = $11 AND user_id = $12`,
      [
        data.label,
        data.fullName,
        data.phone,
        data.line1,
        data.line2,
        data.city,
        data.state,
        data.postalCode,
        data.country,
        nextDefault,
        addressId,
        userId,
      ]
    );

    await client.query('COMMIT');
    const addresses = await fetchUserAddresses(pool, userId);
    return res.json({ addresses });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('updateAddress error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  } finally {
    client.release();
  }
}

export async function setDefaultAddress(req, res) {
  const addressId = Number(req.params.id);
  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ error: 'Invalid address ID.' });
  }

  const userId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT id FROM user_addresses WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [addressId, userId]
    );
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Address not found.' });
    }

    await client.query(
      'UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1 AND is_default = TRUE',
      [userId]
    );
    await client.query(
      'UPDATE user_addresses SET is_default = TRUE WHERE id = $1 AND user_id = $2',
      [addressId, userId]
    );

    await client.query('COMMIT');
    const addresses = await fetchUserAddresses(pool, userId);
    return res.json({ addresses });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('setDefaultAddress error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  } finally {
    client.release();
  }
}

export async function deleteAddress(req, res) {
  const addressId = Number(req.params.id);
  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ error: 'Invalid address ID.' });
  }

  const userId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const deleted = await client.query(
      'DELETE FROM user_addresses WHERE id = $1 AND user_id = $2 RETURNING id, is_default',
      [addressId, userId]
    );

    if (!deleted.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Address not found.' });
    }

    if (deleted.rows[0].is_default) {
      const next = await client.query(
        `SELECT id FROM user_addresses
         WHERE user_id = $1
         ORDER BY created_at ASC, id ASC
         LIMIT 1
         FOR UPDATE`,
        [userId]
      );
      if (next.rows.length) {
        await client.query(
          'UPDATE user_addresses SET is_default = TRUE WHERE id = $1 AND user_id = $2',
          [next.rows[0].id, userId]
        );
      }
    }

    await client.query('COMMIT');
    const addresses = await fetchUserAddresses(pool, userId);
    return res.json({ addresses });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('deleteAddress error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  } finally {
    client.release();
  }
}
