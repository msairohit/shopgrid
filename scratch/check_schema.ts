import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://your-url.supabase.co'; // dummy, it will fails if I don't use real ones but I can't read env easily here
// Actually I'll just use the supabase.ts logic but fix path
import { supabase } from '../lib/supabase';

async function checkSchema() {
  try {
    const { data: order, error: oe } = await supabase.from('orders').select('*').limit(1);
    console.log('Orders Columns:', order && order.length > 0 ? Object.keys(order[0]) : 'Empty orders table');
    if (oe) console.log('Orders Error:', oe);

    const { data: item, error: ie } = await supabase.from('order_items').select('*').limit(1);
    console.log('Order Items Columns:', item && item.length > 0 ? Object.keys(item[0]) : 'Empty items table');
    if (ie) console.log('Items Error:', ie);
  } catch (e) {
    console.log('Err:', e);
  }
}

checkSchema();
