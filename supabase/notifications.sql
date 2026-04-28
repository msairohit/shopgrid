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

-- Trigger for New Order Item (Notify Seller)
CREATE OR REPLACE FUNCTION notify_seller_new_order_item()
RETURNS TRIGGER AS $$
DECLARE
    v_seller_id UUID;
    v_product_name TEXT;
BEGIN
    SELECT seller_id, name INTO v_seller_id, v_product_name
    FROM products
    WHERE id = NEW.product_id;

    IF v_seller_id IS NOT NULL THEN
        INSERT INTO notifications (user_id, title, body, type, data)
        VALUES (
            v_seller_id,
            'New Order Received! 📦',
            'You have a new order for ' || v_product_name || '.',
            'seller_new_order',
            jsonb_build_object('order_id', NEW.order_id, 'order_item_id', NEW.id, 'product_id', NEW.product_id)
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_order_item_created ON order_items;
CREATE TRIGGER on_order_item_created
    AFTER INSERT ON order_items
    FOR EACH ROW
    EXECUTE FUNCTION notify_seller_new_order_item();

-- Trigger for Agent Assigned to Item (Notify Seller)
CREATE OR REPLACE FUNCTION notify_seller_agent_assigned()
RETURNS TRIGGER AS $$
DECLARE
    v_seller_id UUID;
    v_agent_name TEXT;
    v_product_name TEXT;
BEGIN
    IF (OLD.delivery_agent_id IS NULL AND NEW.delivery_agent_id IS NOT NULL) OR 
       (OLD.delivery_agent_id IS DISTINCT FROM NEW.delivery_agent_id) THEN
        
        SELECT seller_id, name INTO v_seller_id, v_product_name
        FROM products
        WHERE id = NEW.product_id;

        SELECT name INTO v_agent_name
        FROM delivery_agents
        WHERE id = NEW.delivery_agent_id;

        IF v_seller_id IS NOT NULL THEN
            INSERT INTO notifications (user_id, title, body, type, data)
            VALUES (
                v_seller_id,
                'Agent Assigned 🚚',
                'Agent ' || COALESCE(v_agent_name, 'Unknown') || ' has been assigned to pick up ' || v_product_name || '.',
                'seller_agent_assigned',
                jsonb_build_object('order_id', NEW.order_id, 'order_item_id', NEW.id, 'agent_id', NEW.delivery_agent_id)
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_order_item_agent_assigned ON order_items;
CREATE TRIGGER on_order_item_agent_assigned
    AFTER UPDATE OF delivery_agent_id ON order_items
    FOR EACH ROW
    EXECUTE FUNCTION notify_seller_agent_assigned();

-- Trigger for Order Cancelled (Notify all affected Sellers)
CREATE OR REPLACE FUNCTION notify_sellers_order_cancelled()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'Cancelled' THEN
        INSERT INTO notifications (user_id, title, body, type, data)
        SELECT DISTINCT
            p.seller_id,
            'Order Cancelled ❌',
            'Order #' || substring(NEW.id::text, 1, 8) || ' has been cancelled by the customer.',
            'seller_order_cancelled',
            jsonb_build_object('order_id', NEW.id)
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_order_cancelled ON orders;
CREATE TRIGGER on_order_cancelled
    AFTER UPDATE OF status ON orders
    FOR EACH ROW
    EXECUTE FUNCTION notify_sellers_order_cancelled();

