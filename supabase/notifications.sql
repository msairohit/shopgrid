-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT, -- 'order_status', 'wishlist_stock', etc.
    data JSONB DEFAULT '{}'::jsonb, -- extra data like { "order_id": "..." }
    read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Clean up existing policies if they exist (to avoid "already exists" errors)
DO $$ 
BEGIN
    DROP POLICY IF EXISTS "Users can view their own notifications" ON notifications;
    DROP POLICY IF EXISTS "Users can update their own notifications" ON notifications;
    DROP POLICY IF EXISTS "Users can delete their own notifications" ON notifications;
    DROP POLICY IF EXISTS "Users can manage their own notifications" ON notifications;
END $$;

-- RLS Policies
CREATE POLICY "Users can view their own notifications" ON notifications
    FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can update their own notifications" ON notifications
    FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can delete their own notifications" ON notifications
    FOR DELETE USING (user_id = auth.uid());

-- Trigger for Order Status Changed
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

-- Trigger for Wishlisted Item Back in Stock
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
