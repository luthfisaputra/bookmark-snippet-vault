/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE vault_items
      ADD COLUMN updated_at TIMESTAMPTZ,
      ADD COLUMN favorite BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN archived BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN deleted_at TIMESTAMPTZ,
      ADD COLUMN language VARCHAR(30);

    UPDATE vault_items
    SET updated_at = COALESCE(created_at, CURRENT_TIMESTAMP)::timestamptz;

    ALTER TABLE vault_items
      ALTER COLUMN updated_at SET NOT NULL,
      ALTER COLUMN updated_at SET DEFAULT CURRENT_TIMESTAMP;

    CREATE OR REPLACE FUNCTION vault_items_set_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS vault_items_set_updated_at ON vault_items;
    CREATE TRIGGER vault_items_set_updated_at
      BEFORE UPDATE ON vault_items
      FOR EACH ROW
      EXECUTE FUNCTION vault_items_set_updated_at();

    CREATE INDEX IF NOT EXISTS idx_vault_items_tags_gin
      ON vault_items USING GIN (tags);
    CREATE INDEX IF NOT EXISTS idx_vault_items_deleted_created
      ON vault_items (deleted_at, created_at DESC);
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP TRIGGER IF EXISTS vault_items_set_updated_at ON vault_items;
    DROP FUNCTION IF EXISTS vault_items_set_updated_at();
    DROP INDEX IF EXISTS idx_vault_items_deleted_created;
    DROP INDEX IF EXISTS idx_vault_items_tags_gin;

    ALTER TABLE vault_items
      DROP COLUMN IF EXISTS language,
      DROP COLUMN IF EXISTS deleted_at,
      DROP COLUMN IF EXISTS archived,
      DROP COLUMN IF EXISTS favorite,
      DROP COLUMN IF EXISTS updated_at;
  `);
};
