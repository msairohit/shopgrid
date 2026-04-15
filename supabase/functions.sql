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

-- Function: notify_order_status_change
-- Triggered when an order status changes to notify the customer.
CREATE OR REPLACE FUNCTION notify_order_status_change()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO notifications (user_id, title, body, type, data)
        VALUES (
            NEW.customer_id,
            'Order Status Updated',
            'Your order #' || substring(NEW.id::text, 1, 8) || ' is now ' || NEW.status || '.',
            'order_status',
            jsonb_build_object('order_id', NEW.id, 'status', NEW.status)
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_order_status_change ON orders;
CREATE TRIGGER on_order_status_change
    AFTER UPDATE OF status ON orders
    FOR EACH ROW
    EXECUTE FUNCTION notify_order_status_change();

-- Function: notify_wishlist_stock
-- Triggered when stock increases to notify customers who have the product in their wishlist.
CREATE OR REPLACE FUNCTION notify_wishlist_stock()
RETURNS TRIGGER AS $$
BEGIN
    -- Check if stock increased from 0 (or less) to > 0 AND product is active
    IF (COALESCE(OLD.stock, 0) <= 0 AND NEW.stock > 0 AND NEW.is_active = true) THEN
        INSERT INTO notifications (user_id, title, body, type, data)
        SELECT 
            w.customer_id,
            'Item Back in Stock!',
            'An item in your wishlist (' || NEW.name || ') is now available.',
            'wishlist_stock',
            jsonb_build_object('product_id', NEW.id)
        FROM wishlist w
        WHERE w.product_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_product_stock_increase ON products;
CREATE TRIGGER on_product_stock_increase
    AFTER UPDATE OF stock ON products
    FOR EACH ROW
    EXECUTE FUNCTION notify_wishlist_stock();
