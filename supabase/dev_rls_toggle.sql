-- ==============================================================================
-- DEV TOOLS: RLS TOGGLE SCRIPT
-- ==============================================================================
-- Use the queries below to temporarily disable/enable RLS during development 
-- when skipping the Authentication phase.
-- ==============================================================================


-- 🔴 RUN THIS TO DISABLE RLS ON ALL TABLES & STORAGE (For testing without login)
-- Highlight and run the following block in your Supabase SQL Editor:

-- 1. Open up Storage Bucket for unauthenticated uploads
CREATE POLICY "Dev Mode - Open Storage" ON storage.objects FOR ALL USING (bucket_id = 'product-images') WITH CHECK (bucket_id = 'product-images');

-- 2. Open up Public Tables
ALTER TABLE tenants DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE feature_flags DISABLE ROW LEVEL SECURITY;
ALTER TABLE products DISABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_details DISABLE ROW LEVEL SECURITY;
ALTER TABLE clothes_details DISABLE ROW LEVEL SECURITY;
ALTER TABLE supermarket_details DISABLE ROW LEVEL SECURITY;
ALTER TABLE promo_codes DISABLE ROW LEVEL SECURITY;
ALTER TABLE orders DISABLE ROW LEVEL SECURITY;
ALTER TABLE order_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE cart DISABLE ROW LEVEL SECURITY;
ALTER TABLE wishlist DISABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_agents DISABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_tracking DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_addresses DISABLE ROW LEVEL SECURITY;
ALTER TABLE sync_log DISABLE ROW LEVEL SECURITY;


-- ==============================================================================


-- 🟢 RUN THIS TO RE-ENABLE FULL SECURITY (When ready to perform actual Auth)
-- Highlight and run the following block in your Supabase SQL Editor:
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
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
ALTER TABLE user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_log ENABLE ROW LEVEL SECURITY;
