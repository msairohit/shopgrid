-- ==============================================================================
-- DEV TOOLS: COMPLETE TEST DATA RESET & SEED
-- ==============================================================================
-- This script:
-- 1. CLEARS all existing test data (respecting foreign keys)
-- 2. CREATES fresh test data with proper relationships
--
-- Because `users` table requires FK match with Supabase auth.users,
-- we temporarily drop constraints during seeding.
-- ==============================================================================

-- ============================================================================
-- SECTION 1: CLEAR ALL EXISTING DATA (in reverse FK dependency order)
-- ============================================================================
TRUNCATE TABLE order_items CASCADE;
TRUNCATE TABLE orders CASCADE;
TRUNCATE TABLE cart CASCADE;
TRUNCATE TABLE wishlist CASCADE;
TRUNCATE TABLE products CASCADE;
TRUNCATE TABLE medicine_details CASCADE;
TRUNCATE TABLE clothes_details CASCADE;
TRUNCATE TABLE supermarket_details CASCADE;
TRUNCATE TABLE feature_flags CASCADE;
TRUNCATE TABLE delivery_tracking CASCADE;
TRUNCATE TABLE delivery_agents CASCADE;
TRUNCATE TABLE promo_codes CASCADE;
TRUNCATE TABLE user_addresses CASCADE;
TRUNCATE TABLE users CASCADE;
TRUNCATE TABLE tenants CASCADE;

-- ============================================================================
-- SECTION 2: CREATE FRESH TEST DATA
-- ============================================================================

-- Step 1: Temporarily drop the hard foreign-key requirement to auth.users
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_id_fkey;

-- Step 2: Create 3 Sample Tenants
INSERT INTO tenants (id, name, category_type, address, is_active)
VALUES 
  ('44444444-4444-4444-4444-444444444441', 'MedPlus Demo', 'medicines', '123 Medical St, City', true),
  ('44444444-4444-4444-4444-444444444442', 'TrendSetter Apparel', 'clothes', '456 Fashion Ave, Town', true),
  ('44444444-4444-4444-4444-444444444443', 'WholeFoods Local', 'supermarket', '789 Grocery Blvd, County', true)
ON CONFLICT (id) DO NOTHING;

-- Step 3: Create Sample Users - Admin, Sellers, Customers
INSERT INTO users (id, email, role, tenant_id, full_name, phone, is_active)
VALUES 
  -- Admin (no tenant)
  ('99999999-9999-9999-9999-999999999999', 'admin@demo.com', 'admin', NULL, 'Admin User', '000-000-0000', true),
  
  -- Sellers (one per tenant)
  ('11111111-1111-1111-1111-111111111111', 'seller.medplus@demo.com', 'seller', '44444444-4444-4444-4444-444444444441', 'Alice (MedPlus Seller)', '123-456-7890', true),
  ('22222222-2222-2222-2222-222222222222', 'seller.trend@demo.com', 'seller', '44444444-4444-4444-4444-444444444442', 'Bob (TrendSetter Seller)', '234-567-8901', true),
  ('33333333-3333-3333-3333-333333333333', 'seller.wholefoods@demo.com', 'seller', '44444444-4444-4444-4444-444444444443', 'Charlie (WholeFoods Seller)', '345-678-9012', true),
  
  -- Customers (one per tenant)
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'cust.sarah@demo.com', 'customer', '44444444-4444-4444-4444-444444444441', 'Sarah Consumer', '987-654-3210', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'cust.james@demo.com', 'customer', '44444444-4444-4444-4444-444444444442', 'James Buyer', '876-543-2109', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'cust.emily@demo.com', 'customer', '44444444-4444-4444-4444-444444444443', 'Emily Shopper', '765-432-1098', true)
ON CONFLICT (email) DO NOTHING;

-- Step 3.1: Create Sample User Addresses
INSERT INTO user_addresses (user_id, name, phone, address_line1, address_line2, city, state, pincode, is_default)
VALUES 
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Sarah Consumer', '987-654-3210', '123 Main St', 'Apartment 4B', 'Mumbai', 'Maharashtra', '400001', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Sarah Office', '987-654-3210', '456 Business Hub', 'Level 10', 'Mumbai', 'Maharashtra', '400013', false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'James Buyer', '876-543-2109', '456 Fashion Lane', NULL, 'Delhi', 'Delhi', '110001', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'Emily Shopper', '765-432-1098', '789 Green Road', 'Opp. Park', 'Bangalore', 'Karnataka', '560001', true)
ON CONFLICT (id) DO NOTHING;

-- Step 4: Create Delivery Agents
INSERT INTO delivery_agents (id, tenant_id, name, phone, is_active)
VALUES 
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '44444444-4444-4444-4444-444444444441', 'Raj Kumar (Agent)', '9876543210', true),
  ('cccccccc-cccc-cccc-cccc-cccccccccccd', '44444444-4444-4444-4444-444444444442', 'Priya Singh (Agent)', '9876543211', true),
  ('cccccccc-cccc-cccc-cccc-ccccccccccce', '44444444-4444-4444-4444-444444444443', 'Anil Reddy (Agent)', '9876543212', true)
ON CONFLICT (id) DO NOTHING;

-- Step 5: Create Promo Codes
INSERT INTO promo_codes (id, tenant_id, code, discount_type, value, expiry_date, usage_limit, used_count, scope, scope_id, is_active)
VALUES 
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444441', 'MEDPLUS10', 'percent', 10, NOW() + INTERVAL '30 days', 100, 0, 'tenant', '44444444-4444-4444-4444-444444444441', true),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', '44444444-4444-4444-4444-444444444442', 'FASHION20', 'percent', 20, NOW() + INTERVAL '30 days', 50, 0, 'tenant', '44444444-4444-4444-4444-444444444442', true),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', '44444444-4444-4444-4444-444444444443', 'FRESH15', 'flat', 50, NOW() + INTERVAL '30 days', 200, 0, 'tenant', '44444444-4444-4444-4444-444444444443', true)
ON CONFLICT (id) DO NOTHING;

-- Step 6: Create Products - MedPlus (Medicines)
-- Product 1: Aspirin Tablet
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('55555555-5555-5555-5555-555555555551', '44444444-4444-4444-4444-444444444441', '11111111-1111-1111-1111-111111111111', 'medicines', 'Aspirin 500mg', 150.00, 100, ARRAY['https://via.placeholder.com/300x300/ef4444/ffffff?text=Aspirin'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO medicine_details (product_id, brand, generic_name, category, dosage, pack_size, expiry_date, prescription_required, storage_instructions, side_effects, hsn_code, discount_pct, mrp, manufacturer)
VALUES 
  ('55555555-5555-5555-5555-555555555551', 'Bayer', 'Acetylsalicylic Acid', 'tablet', '500mg', 10, '2026-12-31', false, 'Store in cool, dry place', 'Gastric irritation, allergies', '3004', 10, 166.67, 'Bayer India')
ON CONFLICT (product_id) DO NOTHING;

-- Product 2: Cough Syrup
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('55555555-5555-5555-5555-555555555552', '44444444-4444-4444-4444-444444444441', '11111111-1111-1111-1111-111111111111', 'medicines', 'Honey Cough Syrup 200ml', 250.00, 50, ARRAY['https://via.placeholder.com/300x300/10b981/ffffff?text=Cough+Syrup'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO medicine_details (product_id, brand, generic_name, category, dosage, pack_size, expiry_date, prescription_required, storage_instructions, side_effects, hsn_code, discount_pct, mrp, manufacturer)
VALUES 
  ('55555555-5555-5555-5555-555555555552', 'Dr. Morepen', 'Honey + Herbs', 'syrup', '200ml', 1, '2026-09-30', false, 'Keep away from direct sunlight', 'Mild drowsiness', '3004', 15, 294.12, 'Dr. Morepen')
ON CONFLICT (product_id) DO NOTHING;

-- Product 3: Vitamin D Injection
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('55555555-5555-5555-5555-555555555553', '44444444-4444-4444-4444-444444444441', '11111111-1111-1111-1111-111111111111', 'medicines', 'Vitamin D3 Injection', 800.00, 25, ARRAY['https://via.placeholder.com/300x300/3b82f6/ffffff?text=Vitamin+D3'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO medicine_details (product_id, brand, generic_name, category, dosage, pack_size, expiry_date, prescription_required, storage_instructions, side_effects, hsn_code, discount_pct, mrp, manufacturer)
VALUES 
  ('55555555-5555-5555-5555-555555555553', 'Cipla', 'Vitamin D3', 'injection', '60,000 IU', 1, '2026-08-31', true, 'Refrigerate at 2-8°C', 'Nausea, headache', '3002', 5, 842.11, 'Cipla Ltd')
ON CONFLICT (product_id) DO NOTHING;

-- Step 7: Create Products - TrendSetter (Clothes)
-- Product 1: Blue T-Shirt
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444442', '22222222-2222-2222-2222-222222222222', 'clothes', 'Blue Cotton T-Shirt', 509.00, 200, ARRAY['https://via.placeholder.com/300x300/2563eb/ffffff?text=T-Shirt'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO clothes_details (product_id, brand, category, gender, fabric, sizes, colors, stock_matrix, discounted_price, discount_pct, mrp, care_instructions, country_of_origin, hsn_code, tags)
VALUES 
  ('66666666-6666-6666-6666-666666666661', 'Urban Fashion', 'shirt', 'unisex', '100% Cotton', ARRAY['XS', 'S', 'M', 'L', 'XL', 'XXL'], ARRAY['Blue', 'White', 'Black'], '{"XS": {"Blue": 20, "White": 15, "Black": 10}, "S": {"Blue": 30, "White": 25, "Black": 20}, "M": {"Blue": 40, "White": 35, "Black": 30}, "L": {"Blue": 35, "White": 30, "Black": 25}, "XL": {"Blue": 25, "White": 20, "Black": 15}, "XXL": {"Blue": 15, "White": 10, "Black": 8}}'::jsonb, 509.00, 15, 599.00, 'Machine wash cold', 'India', '6204', ARRAY['casual', 'summer', 'everyday'])
ON CONFLICT (product_id) DO NOTHING;

-- Product 2: Jeans
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('66666666-6666-6666-6666-666666666662', '44444444-4444-4444-4444-444444444442', '22222222-2222-2222-2222-222222222222', 'clothes', 'Classic Blue Jeans', 1169.00, 100, ARRAY['https://via.placeholder.com/300x300/1f2937/ffffff?text=Jeans'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO clothes_details (product_id, brand, category, gender, fabric, sizes, colors, stock_matrix, discounted_price, discount_pct, mrp, care_instructions, country_of_origin, hsn_code, tags)
VALUES 
  ('66666666-6666-6666-6666-666666666662', 'Denim Pro', 'jeans', 'unisex', '98% Cotton, 2% Spandex', ARRAY['28', '30', '32', '34', '36', '38'], ARRAY['Dark Blue', 'Light Blue', 'Black'], '{"28": {"DarkBlue": 10, "LightBlue": 8, "Black": 5}, "30": {"DarkBlue": 15, "LightBlue": 12, "Black": 8}, "32": {"DarkBlue": 20, "LightBlue": 15, "Black": 10}, "34": {"DarkBlue": 18, "LightBlue": 14, "Black": 9}, "36": {"DarkBlue": 12, "LightBlue": 10, "Black": 6}, "38": {"DarkBlue": 8, "LightBlue": 6, "Black": 4}}'::jsonb, 1169.00, 10, 1299.00, 'Wash inside out', 'Bangladesh', '6203', ARRAY['formal', 'casual', 'premium'])
ON CONFLICT (product_id) DO NOTHING;

-- Step 8: Create Products - WholeFoods (Supermarket)
-- Product 1: Milk
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('77777777-7777-7777-7777-777777777771', '44444444-4444-4444-4444-444444444443', '33333333-3333-3333-3333-333333333333', 'supermarket', 'Fresh Whole Milk 1L', 61.75, 500, ARRAY['https://via.placeholder.com/300x300/fffacd/333333?text=Milk'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO supermarket_details (product_id, brand, category, sku, barcode, unit_type, weight_volume, discount_pct, mrp, min_stock_alert, expiry_date, nutritional_info, ingredients, storage_temp, country_of_origin, fssai_no, hsn_code)
VALUES 
  ('77777777-7777-7777-7777-777777777771', 'WholeFoods Prime', 'dairy', 'WF001', '8901234567890', 'litre', 1.0, 5, 65.00, 50, NOW() + INTERVAL '3 days', 'Protein: 3.2g, Fat: 3.6g', 'Pure Cow Milk', 'Refrigerated', 'India', 'FSSAI/LIC/2024/001', '1901')
ON CONFLICT (product_id) DO NOTHING;

-- Product 2: Bread
INSERT INTO products (id, tenant_id, seller_id, template_type, name, price, stock, images, is_active, created_at, updated_at)
VALUES 
  ('77777777-7777-7777-7777-777777777772', '44444444-4444-4444-4444-444444444443', '33333333-3333-3333-3333-333333333333', 'supermarket', 'Whole Wheat Bread 400g', 41.40, 300, ARRAY['https://via.placeholder.com/300x300/d2691e/ffffff?text=Bread'], true, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO supermarket_details (product_id, brand, category, sku, barcode, unit_type, weight_volume, discount_pct, mrp, min_stock_alert, expiry_date, nutritional_info, ingredients, storage_temp, country_of_origin, fssai_no, hsn_code)
VALUES 
  ('77777777-7777-7777-7777-777777777772', 'WholeFoods Bakery', 'grains', 'WF002', '8901234567891', 'piece', 0.4, 8, 45.00, 30, NOW() + INTERVAL '2 days', 'Carbs: 42g, Fiber: 6g', 'Wheat Flour, Water, Yeast', 'Room', 'India', 'FSSAI/LIC/2024/002', '1905')
ON CONFLICT (product_id) DO NOTHING;

-- Step 9: Create Sample Orders
-- Order 1: Sarah's Medicine Order
INSERT INTO orders (id, tenant_id, customer_id, status, subtotal, discount_amount, discount_pct, total, promo_code_id, delivery_address, created_at, updated_at)
VALUES 
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '44444444-4444-4444-4444-444444444441', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Placed', 400.00, 40.00, 10.0, 360.00, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '{"name": "Sarah Consumer", "phone": "987-654-3210", "address": "123 Main St", "city": "Mumbai", "state": "Maharashtra", "pincode": "400001"}'::jsonb, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, quantity, original_price, discount_pct, price_at_purchase, variant)
VALUES 
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '55555555-5555-5555-5555-555555555551', 1, 150.00, 10, 150.00, '{"dosage": "500mg", "pack_size": 10}'::jsonb),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeef', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '55555555-5555-5555-5555-555555555552', 1, 250.00, 15, 250.00, '{"volume": "200ml"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Order 2: James's Fashion Order
INSERT INTO orders (id, tenant_id, customer_id, status, subtotal, discount_amount, discount_pct, total, promo_code_id, delivery_address, created_at, updated_at)
VALUES 
  ('dddddddd-dddd-dddd-dddd-ddddddddddde', '44444444-4444-4444-4444-444444444442', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Packed', 598.00, 119.60, 20.0, 478.40, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', '{"name": "James Buyer", "phone": "876-543-2109", "address": "456 Fashion Lane", "city": "Delhi", "state": "Delhi", "pincode": "110001"}'::jsonb, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, quantity, original_price, discount_pct, price_at_purchase, variant)
VALUES 
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee0', 'dddddddd-dddd-dddd-dddd-ddddddddddde', '66666666-6666-6666-6666-666666666661', 1, 599.00, 15, 599.00, '{"size": "M", "color": "Blue"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Order 3: Emily's Grocery Order
INSERT INTO orders (id, tenant_id, customer_id, status, subtotal, discount_amount, discount_pct, total, promo_code_id, delivery_address, created_at, updated_at)
VALUES 
  ('dddddddd-dddd-dddd-dddd-ddddddddddf0', '44444444-4444-4444-4444-444444444443', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'Shipped', 110.00, 15.00, 0.0, 95.00, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', '{"name": "Emily Shopper", "phone": "765-432-1098", "address": "789 Green Road", "city": "Bangalore", "state": "Karnataka", "pincode": "560001"}'::jsonb, NOW() - INTERVAL '3 hours', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, quantity, original_price, discount_pct, price_at_purchase, variant)
VALUES 
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 'dddddddd-dddd-dddd-dddd-ddddddddddf0', '77777777-7777-7777-7777-777777777771', 2, 65.00, 5, 65.00, '{"unit_type": "litre", "quantity": 2}'::jsonb),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2', 'dddddddd-dddd-dddd-dddd-ddddddddddf0', '77777777-7777-7777-7777-777777777772', 1, 45.00, 8, 45.00, '{"weight": "400g"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Step 10: Create Delivery Tracking
INSERT INTO delivery_tracking (id, order_id, agent_id, status, updated_at, notes)
VALUES 
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Placed', NOW() - INTERVAL '2 days', 'Order placed by customer'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffef', 'dddddddd-dddd-dddd-dddd-ddddddddddde', 'cccccccc-cccc-cccc-cccc-cccccccccccd', 'Packed', NOW() - INTERVAL '1 day', 'Items packed for shipment'),
  ('ffffffff-ffff-ffff-ffff-ffffffffff10', 'dddddddd-dddd-dddd-dddd-ddddddddddf0', 'cccccccc-cccc-cccc-cccc-ccccccccccce', 'Shipped', NOW() - INTERVAL '1 hour', 'Out for delivery')
ON CONFLICT (id) DO NOTHING;

-- Step 11: Create Feature Flags
INSERT INTO feature_flags (user_id, flag_name, is_enabled, updated_at)
VALUES 
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'can_place_orders', true, NOW()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'can_use_promo_codes', true, NOW()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'can_access_wishlist', true, NOW()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'can_place_orders', true, NOW()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'can_place_orders', true, NOW()),
  ('11111111-1111-1111-1111-111111111111', 'bulk_product_upload', false, NOW()),
  ('11111111-1111-1111-1111-111111111111', 'can_export_reports', true, NOW())
ON CONFLICT (user_id, flag_name) DO UPDATE SET is_enabled = EXCLUDED.is_enabled;

-- Step 12: Re-enable constraint (optional - keep commented for dev flexibility)
-- ALTER TABLE users ADD CONSTRAINT users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ==============================================================================
-- TEST DATA SUMMARY
-- ==============================================================================
-- ✅ Tenants: 3 (MedPlus, TrendSetter, WholeFoods)
-- ✅ Users: 7 (1 Admin, 3 Sellers, 3 Customers)
-- ✅ Products: 7 (3 medicines, 2 clothes, 2 supermarket items)
-- ✅ Orders: 3 (with statuses: Placed, Packed, Shipped)
-- ✅ Order Items: 5 (properly linked to products and orders)
-- ✅ Promo Codes: 3 (one per tenant)
-- ✅ Delivery Agents: 3 (one per tenant)
-- ✅ Delivery Tracking: 3 (one per order)
-- ✅ Feature Flags: 7
--
-- LOGIN CREDENTIALS (Frontend):
-- Admin: admin@demo.com
-- Sellers: seller.medplus@demo.com, seller.trend@demo.com, seller.wholefoods@demo.com
-- Customers: cust.sarah@demo.com, cust.james@demo.com, cust.emily@demo.com
-- ==============================================================================
