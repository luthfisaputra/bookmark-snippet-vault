/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE CHECK (email = LOWER(email)),
      password_hash TEXT NOT NULL,
      display_name VARCHAR(80) NOT NULL,
      is_admin BOOLEAN NOT NULL DEFAULT false,
      email_verified_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE FUNCTION users_set_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER users_set_updated_at
      BEFORE UPDATE ON users
      FOR EACH ROW
      EXECUTE FUNCTION users_set_updated_at();

    CREATE TABLE sessions (
      id BIGSERIAL PRIMARY KEY,
      token_hash CHAR(64) NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE invites (
      id SERIAL PRIMARY KEY,
      token_hash CHAR(64) NOT NULL UNIQUE,
      email VARCHAR(254) NULL,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ NULL,
      revoked_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE auth_tokens (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash CHAR(64) NOT NULL UNIQUE,
      type VARCHAR(20) NOT NULL
        CHECK (type IN ('verify_email', 'reset_password')),
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE vault_items
      ADD COLUMN user_id INTEGER NULL REFERENCES users(id) ON DELETE CASCADE;

    CREATE INDEX idx_vault_items_user_deleted_created
      ON vault_items (user_id, deleted_at, created_at DESC);
    CREATE INDEX idx_vault_items_user_favorite
      ON vault_items (user_id, favorite);
    CREATE INDEX idx_vault_items_user_archived
      ON vault_items (user_id, archived);
    CREATE INDEX idx_vault_items_user_type
      ON vault_items (user_id, type);
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_vault_items_user_type;
    DROP INDEX IF EXISTS idx_vault_items_user_archived;
    DROP INDEX IF EXISTS idx_vault_items_user_favorite;
    DROP INDEX IF EXISTS idx_vault_items_user_deleted_created;

    ALTER TABLE vault_items
      DROP COLUMN IF EXISTS user_id;

    DROP TABLE IF EXISTS auth_tokens;
    DROP TABLE IF EXISTS invites;
    DROP TABLE IF EXISTS sessions;

    DROP TRIGGER IF EXISTS users_set_updated_at ON users;
    DROP FUNCTION IF EXISTS users_set_updated_at();
    DROP TABLE IF EXISTS users;
  `);
};
