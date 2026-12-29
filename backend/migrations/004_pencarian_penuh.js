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
      ADD COLUMN IF NOT EXISTS search_vector tsvector;

    CREATE OR REPLACE FUNCTION vault_items_update_search_vector()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.search_vector := to_tsvector(
        'simple',
        COALESCE(NEW.title, '') || ' ' ||
        COALESCE(NEW.content, '') || ' ' ||
        COALESCE(array_to_string(NEW.tags, ' '), '')
      );
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS vault_items_update_search_vector ON vault_items;
    CREATE TRIGGER vault_items_update_search_vector
      BEFORE INSERT OR UPDATE OF title, content, tags ON vault_items
      FOR EACH ROW
      EXECUTE FUNCTION vault_items_update_search_vector();

    ALTER TABLE vault_items DISABLE TRIGGER vault_items_set_updated_at;
    UPDATE vault_items
    SET search_vector = to_tsvector(
      'simple',
      COALESCE(title, '') || ' ' ||
      COALESCE(content, '') || ' ' ||
      COALESCE(array_to_string(tags, ' '), '')
    );
    ALTER TABLE vault_items ENABLE TRIGGER vault_items_set_updated_at;

    CREATE INDEX IF NOT EXISTS idx_vault_items_search_vector_gin
      ON vault_items USING GIN (search_vector);
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_vault_items_search_vector_gin;
    DROP TRIGGER IF EXISTS vault_items_update_search_vector ON vault_items;
    DROP FUNCTION IF EXISTS vault_items_update_search_vector();

    ALTER TABLE vault_items
      DROP COLUMN IF EXISTS search_vector;
  `);
};
