-- 1. Create Enums
CREATE TYPE user_role AS ENUM ('admin', 'seller', 'customer');
CREATE TYPE category_type AS ENUM ('medicines', 'clothes', 'supermarket');

-- 2. Create Tables

-- Core
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    category_type category_type NOT NULL,
    logo_url TEXT,
    address TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Note: In Supabase, the public.users table maps to auth.users.
CREATE TABLE users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    role user_role NOT NULL DEFAULT 'customer',
    tenant_id UUID REFERENCES tenants(id),
    full_name TEXT,
    phone TEXT,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    pincode TEXT NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    flag_name TEXT NOT NULL,
    is_enabled BOOLEAN DEFAULT false,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(user_id, flag_name)
);

-- Products
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template_type category_type NOT NULL,
    name TEXT NOT NULL,
    price NUMERIC NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    images TEXT[],
    is_active BOOLEAN DEFAULT true,
    barcode TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE medicine_details (
    product_id UUID PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    brand TEXT,
    generic_name TEXT,
    category TEXT,
    dosage TEXT,
    pack_size INTEGER,
    expiry_date DATE,
    prescription_required BOOLEAN DEFAULT false,
    storage_instructions TEXT,
    side_effects TEXT,
    hsn_code TEXT,
    discount_pct NUMERIC DEFAULT 0,
    mrp NUMERIC,
    manufacturer TEXT
);

CREATE TABLE clothes_details (
    product_id UUID PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    brand TEXT,
    category TEXT,
    gender TEXT,
    fabric TEXT,
    sizes TEXT[],
    colors TEXT[],
    stock_matrix JSONB,
    discounted_price NUMERIC,
    discount_pct NUMERIC DEFAULT 0,
    mrp NUMERIC,
    care_instructions TEXT,
    country_of_origin TEXT,
    hsn_code TEXT,
    tags TEXT[]
);

CREATE TABLE supermarket_details (
    product_id UUID PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    brand TEXT,
    category TEXT,
    sku TEXT,
    barcode TEXT,
    unit_type TEXT,
    weight_volume NUMERIC,
    discount_pct NUMERIC DEFAULT 0,
    mrp NUMERIC,
    min_stock_alert INTEGER DEFAULT 10,
    expiry_date DATE,
    nutritional_info TEXT,
    ingredients TEXT,
    storage_temp TEXT,
    country_of_origin TEXT,
    fssai_no TEXT,
    hsn_code TEXT
);

-- Commerce
CREATE TABLE promo_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    discount_type TEXT NOT NULL,
    value NUMERIC NOT NULL,
    expiry_date TIMESTAMP WITH TIME ZONE,
    usage_limit INTEGER,
    used_count INTEGER DEFAULT 0,
    scope TEXT,
    scope_id UUID,
    is_active BOOLEAN DEFAULT true,
    UNIQUE(tenant_id, code)
);

CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'Placed',
    subtotal NUMERIC NOT NULL DEFAULT 0,
    discount_amount NUMERIC NOT NULL DEFAULT 0,
    discount_pct NUMERIC NOT NULL DEFAULT 0,
    total NUMERIC NOT NULL,
    order_type TEXT DEFAULT 'customer', -- 'customer' or 'pos'
    promo_code_id UUID REFERENCES promo_codes(id) ON DELETE SET NULL,
    delivery_address JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL,
    original_price NUMERIC NOT NULL DEFAULT 0,
    discount_pct NUMERIC NOT NULL DEFAULT 0,
    price_at_purchase NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'Placed',
    delivery_agent_id UUID REFERENCES delivery_agents(id) ON DELETE SET NULL,
    estimated_delivery_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    variant JSONB
);

CREATE TABLE cart (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    variant JSONB,
    UNIQUE(customer_id, product_id, variant)
);

CREATE TABLE wishlist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE(customer_id, product_id)
);

-- Admin & Delivery
CREATE TABLE delivery_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true
);

CREATE TABLE seller_delivery_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES delivery_agents(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(seller_id, agent_id)
);

CREATE TABLE delivery_tracking (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_item_id UUID REFERENCES order_items(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES delivery_agents(id) ON DELETE SET NULL,
    status TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    notes TEXT
);

-- Offline Sync
CREATE TABLE sync_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    operation TEXT NOT NULL,
    payload JSONB,
    synced_at TIMESTAMP WITH TIME ZONE,
    device_id TEXT NOT NULL
);

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT, -- 'order_status', 'wishlist_stock', etc.
    data JSONB DEFAULT '{}'::jsonb,
    read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE clothes_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE supermarket_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart ENABLE ROW LEVEL SECURITY;
ALTER TABLE wishlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- 4. RLS Helper Functions
CREATE OR REPLACE FUNCTION get_user_role() RETURNS text AS $$
  SELECT role::text FROM public.users WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_user_tenant() RETURNS uuid AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;

-- 5. RLS Policies

-- tenants
CREATE POLICY "Admins have full access to tenants" ON tenants FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can view their own tenant" ON tenants FOR SELECT USING (id = get_user_tenant() OR get_user_tenant() IS NULL);

-- users
CREATE POLICY "Admins have full access to users" ON users FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can view users in their tenant" ON users FOR SELECT USING (tenant_id = get_user_tenant());
CREATE POLICY "Users can view and update their own profile" ON users FOR ALL USING (id = auth.uid());

-- user_addresses
CREATE POLICY "Admins have full access to user addresses" ON user_addresses FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can manage their own addresses" ON user_addresses FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- feature_flags
CREATE POLICY "Admins have full access to feature flags" ON feature_flags FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can view their own feature flags" ON feature_flags FOR SELECT USING (user_id = auth.uid());

-- products
CREATE POLICY "Admins have full access to products" ON products FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage their own products" ON products FOR ALL USING (seller_id = auth.uid());
CREATE POLICY "Users can view products in their tenant" ON products FOR SELECT USING (tenant_id = get_user_tenant());

-- product details 
CREATE POLICY "Admins have full access to medicine_details" ON medicine_details FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage their medicine_details" ON medicine_details FOR ALL USING (EXISTS (SELECT 1 FROM products WHERE id = medicine_details.product_id AND seller_id = auth.uid()));
CREATE POLICY "Users can view medicine_details in their tenant" ON medicine_details FOR SELECT USING (EXISTS (SELECT 1 FROM products WHERE id = medicine_details.product_id AND tenant_id = get_user_tenant()));

CREATE POLICY "Admins have full access to clothes_details" ON clothes_details FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage their clothes_details" ON clothes_details FOR ALL USING (EXISTS (SELECT 1 FROM products WHERE id = clothes_details.product_id AND seller_id = auth.uid()));
CREATE POLICY "Users can view clothes_details in their tenant" ON clothes_details FOR SELECT USING (EXISTS (SELECT 1 FROM products WHERE id = clothes_details.product_id AND tenant_id = get_user_tenant()));

CREATE POLICY "Admins have full access to supermarket_details" ON supermarket_details FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage their supermarket_details" ON supermarket_details FOR ALL USING (EXISTS (SELECT 1 FROM products WHERE id = supermarket_details.product_id AND seller_id = auth.uid()));
CREATE POLICY "Users can view supermarket_details in their tenant" ON supermarket_details FOR SELECT USING (EXISTS (SELECT 1 FROM products WHERE id = supermarket_details.product_id AND tenant_id = get_user_tenant()));

-- promo_codes
CREATE POLICY "Admins have full access to promo codes" ON promo_codes FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can view active promo codes in their tenant" ON promo_codes FOR SELECT USING (is_active = true AND (tenant_id = get_user_tenant() OR scope = 'all'));

-- orders
CREATE POLICY "Admins have full access to orders" ON orders FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage orders in their tenant" ON orders FOR ALL USING (get_user_role() = 'seller' AND tenant_id = get_user_tenant());
CREATE POLICY "Customers can manage their own orders" ON orders FOR ALL USING (customer_id = auth.uid());

-- order_items
CREATE POLICY "Admins have full access to order items" ON order_items FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage order items in their tenant" ON order_items FOR ALL USING (EXISTS (SELECT 1 FROM orders WHERE id = order_items.order_id AND tenant_id = get_user_tenant() AND get_user_role() = 'seller'));
CREATE POLICY "Customers can view their own order items" ON order_items FOR SELECT USING (EXISTS (SELECT 1 FROM orders WHERE id = order_items.order_id AND customer_id = auth.uid()));

-- cart
CREATE POLICY "Customers can manage their own cart" ON cart FOR ALL USING (customer_id = auth.uid());

-- wishlist
CREATE POLICY "Customers can manage their own wishlist" ON wishlist FOR ALL USING (customer_id = auth.uid());

-- delivery_agents
CREATE POLICY "Admins have full access to delivery agents" ON delivery_agents FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Users can view delivery agents in their tenant" ON delivery_agents FOR SELECT USING (tenant_id = get_user_tenant());

-- delivery_tracking
CREATE POLICY "Admins have full access to delivery tracking" ON delivery_tracking FOR ALL USING (get_user_role() = 'admin');
CREATE POLICY "Sellers can manage delivery tracking in their tenant" ON delivery_tracking FOR ALL USING (EXISTS (SELECT 1 FROM orders WHERE id = delivery_tracking.order_id AND tenant_id = get_user_tenant() AND get_user_role() = 'seller'));
CREATE POLICY "Customers can view their order delivery tracking" ON delivery_tracking FOR SELECT USING (EXISTS (SELECT 1 FROM orders WHERE id = delivery_tracking.order_id AND customer_id = auth.uid()));

-- sync_log
CREATE POLICY "Sellers can create sync logs" ON sync_log FOR INSERT WITH CHECK (get_user_role() = 'seller');
CREATE POLICY "Admins have full access to sync log" ON sync_log FOR ALL USING (get_user_role() = 'admin');

-- seller_delivery_partners
CREATE POLICY "Sellers can view their own delivery partners" ON seller_delivery_partners FOR SELECT USING (seller_id = auth.uid());
CREATE POLICY "Admins have full access to seller delivery partners" ON seller_delivery_partners FOR ALL USING (get_user_role() = 'admin');

-- notifications
CREATE POLICY "Users can manage their own notifications" ON notifications FOR ALL USING (user_id = auth.uid());

-- 6. Trigger for updated_at
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER order_items_updated_at BEFORE UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER delivery_tracking_updated_at BEFORE UPDATE ON delivery_tracking FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER feature_flags_updated_at BEFORE UPDATE ON feature_flags FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. Seed Data Instructions:
-- Create a user via Supabase Auth UI (Authentication > Add User) first, copy their new UUID, and paste here:
/*
INSERT INTO users (id, email, role, tenant_id, full_name) VALUES 
('REPLACE_WITH_YOUR_NEW_USER_UUID', 'admin@shopgrid.com', 'admin', '11111111-1111-1111-1111-111111111111', 'System Admin');
*/

-- 8. Enable Realtime
-- This adds the notifications table to the standard Supabase Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
