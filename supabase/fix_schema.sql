-- ==============================================================================
-- SCHEMA FIX: Add missing columns and tables
-- Run this in your Supabase SQL Editor to fix the 'order_type' and related errors.
-- ==============================================================================

-- 0. Helper Functions
CREATE OR REPLACE FUNCTION public.decrement_stock(p_product_id uuid, p_qty int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.products
  SET stock = GREATEST(0, stock - p_qty)
  WHERE id = p_product_id;
END;
$$;

-- 1. Fix 'orders' table
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS order_type TEXT DEFAULT 'customer';

-- 2. Fix 'order_items' table
ALTER TABLE public.order_items
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Placed',
ADD COLUMN IF NOT EXISTS delivery_agent_id UUID REFERENCES public.delivery_agents(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS estimated_delivery_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- 3. Create 'seller_delivery_partners' table
CREATE TABLE IF NOT EXISTS public.seller_delivery_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES public.delivery_agents(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(seller_id, agent_id)
);

-- 4. Fix 'delivery_tracking' table
ALTER TABLE public.delivery_tracking
ADD COLUMN IF NOT EXISTS order_item_id UUID REFERENCES public.order_items(id) ON DELETE CASCADE;

-- 5. Enable RLS and add Policies
ALTER TABLE public.seller_delivery_partners ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'seller_delivery_partners' AND policyname = 'Sellers can view their own delivery partners') THEN
        CREATE POLICY "Sellers can view their own delivery partners" ON public.seller_delivery_partners FOR SELECT USING (seller_id = auth.uid());
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'seller_delivery_partners' AND policyname = 'Admins have full access to seller delivery partners') THEN
        CREATE POLICY "Admins have full access to seller delivery partners" ON public.seller_delivery_partners FOR ALL USING (public.get_user_role() = 'admin');
    END IF;
END $$;

-- 6. Add Triggers for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'order_items_updated_at') THEN
        CREATE TRIGGER order_items_updated_at BEFORE UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
END $$;

-- 7. Refresh Schema Cache
-- Note: Running this SQL in Supabase SQL Editor usually refreshes the cache automatically.
-- If you still see errors, go to 'API Settings' and click 'Reload PostgREST' (if available) 
-- or simply wait a minute.
