-- ==============================================================================
-- SUPABASE FUNCTIONS
-- Run these in Supabase SQL Editor to enable server-side operations
-- ==============================================================================

-- Function: decrement_stock
-- Safely decrements product stock using a server-side update to avoid
-- race conditions when multiple concurrent POS sessions are active.
-- Falls back gracefully if stock would go negative (floors at 0).
CREATE OR REPLACE FUNCTION decrement_stock(p_product_id uuid, p_qty int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE products
  SET stock = GREATEST(0, stock - p_qty)
  WHERE id = p_product_id;
END;
$$;
