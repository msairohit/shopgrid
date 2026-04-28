-- Function to check for low stock and expiring items and generate notifications
CREATE OR REPLACE FUNCTION check_inventory_alerts(p_seller_id UUID DEFAULT NULL)
RETURNS void AS $$
DECLARE
    v_product RECORD;
    v_days_threshold INTEGER := 30; -- Alert if expiring within 30 days
BEGIN
    -- 1. Low Stock Alerts
    FOR v_product IN 
        SELECT p.id, p.name, p.seller_id, p.stock, 
               COALESCE(sd.min_stock_alert, 10) as alert_level
        FROM products p
        LEFT JOIN supermarket_details sd ON p.id = sd.product_id
        WHERE p.is_active = true
          AND (p_seller_id IS NULL OR p.seller_id = p_seller_id)
          AND p.stock <= COALESCE(sd.min_stock_alert, 10)
    LOOP
        -- Check if a notification already exists for this product in the last 24 hours
        IF NOT EXISTS (
            SELECT 1 FROM notifications 
            WHERE user_id = v_product.seller_id 
              AND type = 'low_stock_alert' 
              AND data->>'product_id' = v_product.id::text
              AND created_at > (NOW() - INTERVAL '1 day')
        ) THEN
            INSERT INTO notifications (user_id, title, body, type, data)
            VALUES (
                v_product.seller_id,
                'Low Stock Alert! 📉',
                'Product ' || v_product.name || ' is low on stock (' || v_product.stock || ' left).',
                'low_stock_alert',
                jsonb_build_object('product_id', v_product.id, 'stock', v_product.stock)
            );
        END IF;
    END LOOP;

    -- 2. Expiry Alerts (Medicines)
    FOR v_product IN 
        SELECT p.id, p.name, p.seller_id, md.expiry_date
        FROM products p
        JOIN medicine_details md ON p.id = md.product_id
        WHERE md.expiry_date <= (CURRENT_DATE + v_days_threshold)
          AND md.expiry_date >= CURRENT_DATE
          AND p.is_active = true
          AND (p_seller_id IS NULL OR p.seller_id = p_seller_id)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM notifications 
            WHERE user_id = v_product.seller_id 
              AND type = 'expiry_alert' 
              AND data->>'product_id' = v_product.id::text
              AND created_at > (NOW() - INTERVAL '1 day')
        ) THEN
            INSERT INTO notifications (user_id, title, body, type, data)
            VALUES (
                v_product.seller_id,
                'Product About to Expire! ⚠️',
                'Your product ' || v_product.name || ' is expiring on ' || v_product.expiry_date || '.',
                'expiry_alert',
                jsonb_build_object('product_id', v_product.id, 'expiry_date', v_product.expiry_date)
            );
        END IF;
    END LOOP;

    -- 3. Expiry Alerts (Supermarket)
    FOR v_product IN 
        SELECT p.id, p.name, p.seller_id, sd.expiry_date
        FROM products p
        JOIN supermarket_details sd ON p.id = sd.product_id
        WHERE sd.expiry_date <= (CURRENT_DATE + v_days_threshold)
          AND sd.expiry_date >= CURRENT_DATE
          AND p.is_active = true
          AND (p_seller_id IS NULL OR p.seller_id = p_seller_id)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM notifications 
            WHERE user_id = v_product.seller_id 
              AND type = 'expiry_alert' 
              AND data->>'product_id' = v_product.id::text
              AND created_at > (NOW() - INTERVAL '1 day')
        ) THEN
            INSERT INTO notifications (user_id, title, body, type, data)
            VALUES (
                v_product.seller_id,
                'Product About to Expire! ⚠️',
                'Your product ' || v_product.name || ' is expiring on ' || v_product.expiry_date || '.',
                'expiry_alert',
                jsonb_build_object('product_id', v_product.id, 'expiry_date', v_product.expiry_date)
            );
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- To schedule this daily (requires pg_cron extension)
-- SELECT cron.schedule('check-inventory-alerts-daily', '0 8 * * *', 'SELECT check_inventory_alerts()');
