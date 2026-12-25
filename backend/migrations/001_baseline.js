/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS vault_items (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      type VARCHAR(20) NOT NULL CHECK (type IN ('bookmark', 'snippet')),
      content TEXT NOT NULL,
      tags TEXT[] DEFAULT ARRAY[]::TEXT[],
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS vault_items;');
};
