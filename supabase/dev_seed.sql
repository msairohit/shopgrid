-- ==============================================================================
-- DEV TOOLS: SEED FAKE DATA
-- ==============================================================================
-- Because our `users` table requires a strict Foreign Key match with Supabase's 
-- internal `auth.users` tables, injecting fake users via pure SQL normally 
-- throws an error.
--
-- For local development, we temporarily dropping the constraint, deploying the 
-- fakes, and mapping them! 
-- ==============================================================================

-- 1. Temporarily drop the hard foreign-key requirement to auth.users
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_id_fkey;

-- 2. Create 3 Sample Tenants (Ensures Sellers have somewhere to attach to)
INSERT INTO tenants (id, name, category_type, address, is_active)
VALUES 
  ('44444444-4444-4444-4444-444444444441', 'MedPlus Demo', 'medicines', '123 Fake Rd', true),
  ('44444444-4444-4444-4444-444444444442', 'TrendSetter Apparel', 'clothes', '456 Cloth St', true),
  ('44444444-4444-4444-4444-444444444443', 'WholeFoods Local', 'supermarket', '789 Grocery Ave', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Create 3 Sample Sellers (Assigned mapped to the 3 tenants above)
INSERT INTO users (id, email, role, tenant_id, full_name, phone, is_active)
VALUES 
  ('11111111-1111-1111-1111-111111111111', 'seller.medplus@demo.com', 'seller', '44444444-4444-4444-4444-444444444441', 'Alice (MedPlus Seller)', '123-456-7890', true),
  ('22222222-2222-2222-2222-222222222222', 'seller.trend@demo.com', 'seller', '44444444-4444-4444-4444-444444444442', 'Bob (TrendSetter Seller)', '234-567-8901', true),
  ('33333333-3333-3333-3333-333333333333', 'seller.wholefoods@demo.com', 'seller', '44444444-4444-4444-4444-444444444443', 'Charlie (WholeFoods Seller)', '345-678-9012', true)
ON CONFLICT (email) DO NOTHING;

-- 4. Create 3 Sample Customers (One associated with each Tenant stream)
INSERT INTO users (id, email, role, tenant_id, full_name, phone, is_active)
VALUES 
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'cust.sarah@demo.com', 'customer', '44444444-4444-4444-4444-444444444441', 'Sarah Consumer', '987-654-3210', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'cust.james@demo.com', 'customer', '44444444-4444-4444-4444-444444444442', 'James Buyer', '876-543-2109', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'cust.emily@demo.com', 'customer', '44444444-4444-4444-4444-444444444443', 'Emily Shopper', '765-432-1098', true)
ON CONFLICT (email) DO NOTHING;


-- ==============================================================================
-- 🟢 (OPTIONAL): Re-enable constraint when fully moving to real Auth Logins later
-- ALTER TABLE users ADD CONSTRAINT users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
-- ==============================================================================
