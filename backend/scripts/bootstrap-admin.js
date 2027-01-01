const { hashPassword } = require('../src/auth/password');
const {
  cleanDisplayName,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
} = require('../src/auth/validate');

function displayNameFromEmail(email) {
  const localPart = email.split('@')[0];
  const candidate = cleanDisplayName(localPart.replace(/[._+-]+/g, ' ')).slice(
    0,
    80,
  );
  return candidate || 'Admin';
}

async function bootstrapAdmin({ db, env = process.env } = {}) {
  if (!db || typeof db.connect !== 'function') {
    throw new TypeError('Koneksi database wajib disediakan.');
  }

  const emailValue = env.ADMIN_EMAIL?.trim() || '';
  const passwordValue = env.ADMIN_PASSWORD || '';
  const credentialsComplete = Boolean(emailValue && passwordValue);
  const email = normalizeEmail(emailValue);

  if (credentialsComplete && !isValidEmail(email)) {
    throw new Error('ADMIN_EMAIL harus berupa alamat email yang valid.');
  }
  if (credentialsComplete && !isValidPassword(passwordValue)) {
    throw new Error('ADMIN_PASSWORD harus memiliki 10 sampai 128 karakter.');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('bookmark-vault-bootstrap-admin'))",
    );

    let admin;
    let created = false;

    if (credentialsComplete) {
      const existingUser = await client.query(
        'SELECT id, email FROM users WHERE email = $1',
        [email],
      );

      if (existingUser.rowCount > 0) {
        admin = existingUser.rows[0];
        await client.query('UPDATE users SET is_admin = true WHERE id = $1', [
          admin.id,
        ]);
      } else {
        const passwordHash = await hashPassword(passwordValue);
        const inserted = await client.query(
          `INSERT INTO users (email, password_hash, display_name, is_admin)
           VALUES ($1, $2, $3, true)
           RETURNING id, email`,
          [email, passwordHash, displayNameFromEmail(email)],
        );
        admin = inserted.rows[0];
        created = true;
      }
    } else {
      const existingAdmin = await client.query(
        'SELECT id, email FROM users WHERE is_admin = true ORDER BY id LIMIT 1',
      );
      if (existingAdmin.rowCount === 0) {
        const unassignedItems = await client.query(
          'SELECT EXISTS (SELECT 1 FROM vault_items WHERE user_id IS NULL) AS has_unassigned_items',
        );
        if (unassignedItems.rows[0].has_unassigned_items) {
          throw new Error(
            'ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi sebelum item lama dapat ditautkan ke admin.',
          );
        }
        await client.query('COMMIT');
        return { admin: null, created: false, backfilled: 0, skipped: true };
      }
      admin = existingAdmin.rows[0];
    }

    const backfill = await client.query(
      'UPDATE vault_items SET user_id = $1 WHERE user_id IS NULL',
      [admin.id],
    );

    await client.query('COMMIT');
    return {
      admin,
      created,
      backfilled: backfill.rowCount,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const { pool } = require('../src/db');
  try {
    const result = await bootstrapAdmin({ db: pool });
    if (result.admin) {
      console.log(
        `Admin ${result.admin.email} siap; ${result.backfilled} item lama ditautkan.`,
      );
    } else {
      console.log(
        'Bootstrap admin dilewati; tidak ada kredensial atau item lama yang perlu ditautkan.',
      );
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Bootstrap admin gagal: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { bootstrapAdmin };
