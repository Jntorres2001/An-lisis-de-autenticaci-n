-- ============================================================
-- Workshop: transactional consistency - changes on top of the original database
-- Student: Jennifer Nayeli Torres Moreta
-- Assigned database: E-Commerce PostgreSQL (RijanBhattarai/ecommerce-db-postgresql)
--
-- The original script (01_ecommerce_original.sql) is used WITHOUT changes.
-- This script only ADDS what the workshop needs:
--   1. Table audit_log (Proxy + audit Observer).
--   2. Constraint: payment.amount > 0 (consistency).
--   3. Constraint: orders.total_amount >= 0 (consistency).
--   4. "Limited Edition" product with stock 1 for the concurrency test.
--   5. Synchronization of the SERIAL sequences.
-- ============================================================
SET search_path TO ecommerce;

-- 1. Auditing (written by the Proxy and the AuditObserver, outside the business transaction)
CREATE TABLE IF NOT EXISTS audit_log (
    audit_id    SERIAL PRIMARY KEY,
    operator    VARCHAR(50)  NOT NULL,
    action      VARCHAR(60)  NOT NULL,
    entity      VARCHAR(50),
    entity_id   INT,
    result      VARCHAR(20)  NOT NULL CHECK (result IN ('OK','DENIED','ERROR','EVENT')),
    detail      JSONB,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);

-- 2 and 3. Additional consistency rules
ALTER TABLE payment DROP CONSTRAINT IF EXISTS chk_payment_amount_positive;
ALTER TABLE payment ADD CONSTRAINT chk_payment_amount_positive CHECK (amount > 0);

ALTER TABLE orders DROP CONSTRAINT IF EXISTS chk_orders_total_non_negative;
ALTER TABLE orders ADD CONSTRAINT chk_orders_total_non_negative CHECK (total_amount >= 0);

-- 4. Product for the concurrency demonstration (last unit)
INSERT INTO product (category_id, name, description, price, stock_qty, sku)
VALUES (1, 'Limited Edition Headphones', 'Product with 1 unit for the concurrency test', 5000, 1, 'DEMO-LAST-001')
ON CONFLICT (sku) DO NOTHING;

-- 5. Aligned sequences
SELECT setval('product_product_id_seq',   (SELECT MAX(product_id)  FROM product));
SELECT setval('orders_order_id_seq',      (SELECT MAX(order_id)    FROM orders));
SELECT setval('order_item_order_item_id_seq', (SELECT MAX(order_item_id) FROM order_item));
SELECT setval('payment_payment_id_seq',   (SELECT MAX(payment_id)  FROM payment));
