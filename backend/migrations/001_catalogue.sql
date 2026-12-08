-- Catalogue tables (these already exist in deployments created by the earlier version).
CREATE TABLE IF NOT EXISTS store_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS saree_inventory (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  main_image TEXT NOT NULL,
  product_json JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS saree_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_json JSONB NOT NULL
);
