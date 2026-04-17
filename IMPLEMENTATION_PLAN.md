# 🏪 Multi-Tenant Inventory & Commerce Platform
## Implementation Plan & Developer Reference

> **How to use this file:**
> Keep this file in the root of your project. When working with an AI (Cursor, GitHub Copilot, Claude, etc.), point it to this file and say:
> _"Read IMPLEMENTATION_PLAN.md. The completed features are marked ✅. Now implement [F-0XX]: [feature name]."_
>
> Update the status of each feature as you complete it:
> - 🔲 Not started
> - 🔄 In progress
> - ✅ Done

---

## 📦 Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Expo React Native (TypeScript) | Single codebase → Android, iOS, Windows |
| Navigation | Expo Router (file-based) | |
| State Management | Zustand | |
| Backend / Auth / DB | Supabase (PostgreSQL) | Free tier |
| File Storage | Supabase Storage | Product images |
| Offline DB (Seller) | expo-sqlite | Bundled in app, no user install needed |
| Sync Engine | Custom (sqlite ↔ Supabase) | Last-write-wins by `updated_at` |
| Build & Deploy | EAS Build | Android APK, iOS IPA, Windows EXE |

---

## 🏗️ Architecture Overview

```
One App → One Backend (Supabase)

Each Business = One Tenant
  └── Has own sellers, customers, catalogue, orders

Roles:
  Admin    → manages all tenants, users, feature flags, promo codes
  Seller   → manages own catalogue, stock, billing (offline-capable)
  Customer → browses store, cart, wishlist, orders, tracking
```

---

## 📁 Folder Structure

```
app/
  (auth)/
    login.tsx
    register.tsx
    forgot-password.tsx
  (admin)/
    _layout.tsx
    dashboard.tsx
    tenants/
    sellers/
    customers/
    feature-flags/
    promo-codes/
    delivery-agents/
    orders/
    settings/
  (seller)/
    _layout.tsx
    dashboard.tsx
    products/
    stock/
    billing/
    orders/
    reports/
    settings/
  (customer)/
    _layout.tsx
    home.tsx
    search.tsx
    product/
    cart.tsx
    wishlist.tsx
    checkout.tsx
    orders/
    profile/

components/
  common/          ← shared UI components
  admin/
  seller/
  customer/

hooks/             ← custom React hooks
store/             ← Zustand stores
lib/
  supabase.ts      ← Supabase client
  sqlite.ts        ← expo-sqlite setup
  sync.ts          ← offline sync engine
types/             ← TypeScript interfaces
constants/         ← enums, config values
assets/            ← images, fonts, icons
```

---

## 🗄️ Database Schema (Supabase)

```sql
-- Core
tenants             → id, name, category_type, logo_url, address, is_active, created_at
users               → id, email, role, tenant_id, full_name, phone, avatar_url, is_active, created_at
user_addresses      → id, user_id, name, phone, address_line1, address_line2, city, state, pincode, is_default, created_at
feature_flags       → id, user_id, flag_name, is_enabled, updated_at

-- Products
products            → id, tenant_id, seller_id, template_type, name, price, stock, images[], is_active, created_at, updated_at
medicine_details    → product_id, brand, generic_name, category, dosage, pack_size, expiry_date, prescription_required, storage_instructions, side_effects, hsn_code, discount_pct, manufacturer
clothes_details     → product_id, brand, category, gender, fabric, sizes[], colors[], stock_matrix(jsonb), discounted_price, care_instructions, country_of_origin, hsn_code, tags[]
supermarket_details → product_id, brand, category, sku, barcode, unit_type, weight_volume, discount_pct, min_stock_alert, expiry_date, nutritional_info, ingredients, storage_temp, country_of_origin, fssai_no, hsn_code

-- Commerce
orders              → id, tenant_id, customer_id, status, total, promo_code_id, delivery_address(jsonb), created_at, updated_at
order_items         → id, order_id, product_id, quantity, price_at_purchase, original_price, discount_pct, variant(jsonb), status, delivery_agent_id, estimated_delivery_at, updated_at
cart                → id, customer_id, product_id, quantity, variant(jsonb)
wishlist            → id, customer_id, product_id

-- Admin
promo_codes         → id, tenant_id, code, discount_type, value, expiry_date, usage_limit, used_count, scope, scope_id, is_active
delivery_agents     → id, tenant_id, name, phone, is_active
seller_delivery_partners → id, seller_id, agent_id, created_at
delivery_tracking   → id, order_id, order_item_id, agent_id, status, updated_at, notes

-- Offline Sync
sync_log            → id, table_name, record_id, operation, payload(jsonb), synced_at, device_id
```

---

## 📋 Product Category Templates

### 💊 Medicines Template Fields
| Field | Type |
|---|---|
| Product Name | Text |
| Brand / Manufacturer | Text |
| Generic Name (Salt) | Text |
| Category (Tablet, Syrup, Injection, Cream, etc.) | Dropdown |
| Dosage / Strength (e.g. 500mg) | Text |
| Pack Size (e.g. 10 tablets/strip) | Number |
| Price per Pack | Number |
| Discount % | Number |
| Stock (number of packs) | Number |
| Expiry Date | Date |
| Prescription Required | Toggle |
| Storage Instructions | Text |
| Side Effects | Long Text |
| HSN Code | Text |
| Product Image | Image (single) |

### 👕 Clothes Template Fields
| Field | Type |
|---|---|
| Product Name | Text |
| Brand | Text |
| Category (Shirt, Jeans, Dress, Kurta, etc.) | Dropdown |
| Gender (Men / Women / Kids / Unisex) | Dropdown |
| Fabric / Material | Text |
| Available Sizes (XS, S, M, L, XL, XXL) | Multi-select |
| Available Colors | Multi-select + color picker |
| Stock per Size per Color | Matrix (jsonb) |
| Price | Number |
| Discounted Price | Number |
| Care Instructions | Text |
| Country of Origin | Text |
| Product Images (up to 5) | Image (multiple) |
| HSN Code | Text |
| Tags (casual, formal, summer, etc.) | Tags input |

### 🛒 Supermarket Template Fields
| Field | Type |
|---|---|
| Product Name | Text |
| Brand | Text |
| Category (Dairy, Beverages, Snacks, Grains, etc.) | Dropdown |
| SKU / Barcode | Text / Camera scan |
| Unit Type (kg, litre, piece, pack) | Dropdown |
| Weight / Volume per unit | Number + unit |
| Price per Unit | Number |
| Discount % | Number |
| Stock Quantity | Number |
| Minimum Stock Alert Level | Number |
| Expiry Date | Date |
| Nutritional Info | Long Text |
| Ingredients | Long Text |
| Storage Temperature (Room / Refrigerated / Frozen) | Dropdown |
| Country of Origin | Text |
| FSSAI License No. | Text |
| HSN Code | Text |
| Product Image | Image (single) |

### 🔲 Custom Template — Placeholder (Future)

---

## 🚦 Feature Flags (Per User)

| Flag Name | Applies To | Description |
|---|---|---|
| `can_place_orders` | Customer | Allow/block order placement |
| `can_use_promo_codes` | Customer | Enable promo code input at checkout |
| `can_access_wishlist` | Customer | Show/hide wishlist feature |
| `show_product_ratings` | Customer | Show ratings UI (placeholder) |
| `bulk_product_upload` | Seller | Allow CSV bulk product import |
| `can_export_reports` | Seller | Allow sales report CSV export |
| `early_access_features` | Any | Placeholder for beta features |

---

### 🔄 Per-Item Status Flow (Multi-Seller)
```
Placed → Packed → Shipped → Out for Delivery → Delivered
```
- **Fulfillment**: Managed at the `order_items` level to support multi-seller orders.
- **Seller Controls**: Each seller updates the status only for the items they own.
- **Customer Visibility**: Real-time tracking shows progress for each item individually, including dedicated delivery agent info per item.
- **Payment**: Cash on Delivery (aggregated across the order).

---

## ✅ Feature Implementation Checklist

> Legend: 🔲 Not started | 🔄 In progress | ✅ Done

---

## PHASE 0 — Project Setup & Architecture

### ✅ F-000 — Expo Project Initialization
**What to build:**
- Init Expo project with TypeScript template
- Configure Expo Router (file-based navigation)
- Create full folder structure as defined above
- Install core dependencies:
  - `expo-router`, `expo-sqlite`, `expo-image`, `expo-camera`
  - `@supabase/supabase-js`, `zustand`
  - `expo-secure-store`, `expo-network`, `expo-file-system`
- Configure `app.json` (name, bundle ID, icons placeholder)
- Setup EAS Build (`eas.json`) for Android, iOS, Windows
- Create `.env.local` with required keys

---

### ✅ F-001 — Supabase Project Setup
**What to build:**
- Create `lib/supabase.ts` — initialize Supabase client with env vars
- Configure auth settings (email/password, disable phone for now)
- Create Supabase Storage bucket: `product-images` (public read)
- Enable Row Level Security (RLS) on all tables
- Add `.env` keys: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`

---

### ✅ F-002 — Database Schema Creation
**What to build:**
- Run full SQL schema (from Database Schema section above) in Supabase SQL editor
- Add RLS policies:
  - Users can only read their own tenant's data
  - Sellers can only modify their own products
  - Admins have full access
- Seed data: 1 default admin account, 1 sample tenant

---

### 🔲 F-003 — expo-sqlite Local DB Setup (Offline)
**What to build:**
- Create `lib/sqlite.ts` — initialize SQLite DB on app start
- Create local tables mirroring Supabase (for seller offline use):
  - `products`, `medicine_details`, `clothes_details`, `supermarket_details`
  - `orders`, `order_items`, `sync_log`
- Add DB versioning/migration system (version number stored in `user_version`)
- Export helper functions: `runQuery`, `runInsert`, `runUpdate`, `runDelete`

---

### 🔲 F-004 — Sync Engine (Seller Offline ↔ Supabase)
**What to build:**
- Create `lib/sync.ts`
- Check network connectivity using `expo-network`
- On reconnect: push all unsynced rows from `sync_log` to Supabase
- Pull latest remote changes for seller's tenant
- Conflict resolution: compare `updated_at` timestamps → keep latest
- Export: `syncNow()`, `queueChange(table, operation, payload)`
- `syncStore` (Zustand): track sync status (`online | offline | syncing | error`), pending count

---

### ✅ F-005 — Zustand Store Setup
**What to build:**
Create these stores in `store/`:
- `authStore.ts` → `{ user, role, tenant, session, setUser, logout }`
- `cartStore.ts` → `{ items, total, addItem, removeItem, updateQty, clearCart }`
- `productStore.ts` → `{ products, filters, setFilters, fetchProducts }`
- `orderStore.ts` → `{ orders, activeOrder, fetchOrders, updateStatus }`
- `syncStore.ts` → `{ status, pendingCount, lastSynced, setSyncStatus }`
- `uiStore.ts` → `{ loading, toast, modal, showToast, showModal }`

---

## PHASE 1 — Authentication

### 🔲 F-010 — Login Screen
**What to build:**
- Screen: `app/(auth)/login.tsx`
- Email + password fields with validation
- Login via Supabase Auth
- On success: read user role from `users` table → redirect to correct module:
  - `admin` → `/(admin)/dashboard`
  - `seller` → `/(seller)/dashboard`
  - `customer` → `/(customer)/home`
- "Remember me" toggle (persist session via `expo-secure-store`)
- Tenant logo display if tenant code is entered
- Error states: wrong credentials, account inactive, unverified email

---

### 🔲 F-011 — Customer Registration Screen
**What to build:**
- Screen: `app/(auth)/register.tsx`
- Fields: Full Name, Email, Phone, Password, Confirm Password, Tenant Code (drop down from DB lsit)
- Tenant code validates against `tenants` table (must be active)
- On submit: create Supabase auth user + insert into `users` table with role = `customer`
- Trigger email verification (Supabase built-in)
- Show success message: "Check your email to verify your account"

---

### 🔲 F-012 — Seller & Admin Account Creation (Admin-only)
**What to build:**
- API/service function: `createSellerAccount(name, email, phone, tenantId)`
- API/service function: `createAdminAccount(name, email)`
- Uses Supabase admin API to create auth user + insert into `users` with correct role
- Send magic link invite email via Supabase
- UI for this is part of F-022 (Seller Management) and F-028 (Admin Settings)

---

### 🔲 F-013 — Auth Guards & Role-Based Routing
**What to build:**
- Root layout `app/_layout.tsx`: check session on app start
- If no session → redirect to `/login`
- If session exists → check role → redirect to correct module
- Protect all `(admin)`, `(seller)`, `(customer)` route groups with role check
- Handle expired tokens: auto logout + redirect to login
- `useAuth()` hook to access current user/role anywhere

---

### 🔲 F-014 — Forgot Password Flow
**What to build:**
- Screen: `app/(auth)/forgot-password.tsx`
- Email input → call `supabase.auth.resetPasswordForEmail(email)`
- Show confirmation screen: "Reset link sent to your email"
- Reset password screen (deep link from email): `app/(auth)/reset-password.tsx`
- New password + confirm password fields
- On submit: call `supabase.auth.updateUser({ password })`

---

## PHASE 2 — Admin Module

### ✅ F-020 — Admin Dashboard
**What to build:**
- Screen: `app/(admin)/dashboard.tsx`
- Summary cards (fetch from Supabase):
  - Total active tenants
  - Total sellers
  - Total customers
  - Orders placed today
- Recent activity feed (last 10 orders across all tenants)
- Quick nav links to all admin sections

---

### ✅ F-021 — Tenant Management
**What to build:**
- Screen: `app/(admin)/tenants/index.tsx` — list all tenants
  - Status badge (active/inactive), category type, seller count
  - Activate / Deactivate toggle
  - Tap to open detail/edit
- Screen: `app/(admin)/tenants/create.tsx` — create new tenant
  - Fields: Name, Category Type (Medicines/Clothes/Supermarket), Logo (image upload), Address
- Screen: `app/(admin)/tenants/[id].tsx` — edit tenant + view stats
  - Same fields as create, pre-filled
  - Stats: seller count, customer count, total orders, revenue

---

### ✅ F-022 — Seller Management (per tenant)
**What to build:**
- Screen: `app/(admin)/sellers/index.tsx` — list sellers, filter by tenant
  - Active/inactive badge
  - Tap to view/edit
- Screen: `app/(admin)/sellers/create.tsx` — create seller account
  - Calls `createSellerAccount()` from F-012
  - Select tenant from dropdown
- Screen: `app/(admin)/sellers/[id].tsx` — edit seller
  - Edit name, phone, tenant assignment
  - Activate / Deactivate
  - Reset password (sends magic link)
  - View seller's product count and sales total

---

### ✅ F-023 — Customer Management (per tenant)
**What to build:**
- Screen: `app/(admin)/customers/index.tsx` — list customers, filter by tenant
- Screen: `app/(admin)/customers/[id].tsx` — customer detail
  - View profile: name, email, phone, joined date
  - Order history list (read-only)
  - Activate / Deactivate account
  - Edit name/phone if needed

---

### 🔲 F-024 — Feature Flags Management (per user)
**What to build:**
- Screen: `app/(admin)/feature-flags/index.tsx`
  - Search bar to find a user (customer or seller) by name/email
  - Show all feature flags for selected user as toggle list
  - Toggle updates `feature_flags` table in Supabase
- Available flags (from Feature Flags section above)
- `useFeatureFlag(flagName)` hook — used throughout app to check if flag is enabled for current user

---

### 🔲 F-025 — Promo Code Management
**What to build:**
- Screen: `app/(admin)/promo-codes/index.tsx` — list all promo codes
  - Code, discount value, expiry, usage count / limit, status
  - Activate / Deactivate
- Screen: `app/(admin)/promo-codes/create.tsx` — create promo code
  - Fields: Code (text), Discount Type (flat / percent), Value, Expiry Date, Usage Limit
  - Scope: All customers / Specific tenant / Specific user
  - Scope picker (dropdown tenant or user search)
- Usage stats: how many times each code was used

---

### ✅ F-026 — Delivery Agent Management
**What to build:**
- Screen: `app/(admin)/delivery-agents/index.tsx` — list agents, filter by tenant
  - Active/inactive badge, phone number
  - Activate / Deactivate
- Screen: `app/(admin)/delivery-agents/create.tsx`
  - Fields: Name, Phone, Tenant (dropdown)
- Tap agent → view their active deliveries (linked orders)

---

### ✅ F-027 — Order Overview (All Tenants)
**What to build:**
- Screen: `app/(admin)/orders/index.tsx`
  - List all orders across all tenants
  - Filters: tenant dropdown (implemented as list with labels), status filter, date range picker (future)
  - Columns: Order ID, Tenant, Customer, Total, Status, Date
- Detail view: Click order to show detailed bill receipt (Modal)

---

### 🔲 F-028 — Admin Settings
**What to build:**
- Screen: `app/(admin)/settings/index.tsx`
  - Edit admin profile (name, phone, avatar)
  - Change password
  - System settings: App display name, support email
  - Custom Template placeholder: Card with "Coming Soon" for custom product template feature
  - Create Admin Account button (calls F-012 flow)

---

## PHASE 3 — Seller Module

### ✅ F-030 — Seller Dashboard
**What to build:**
- Screen: `app/(seller)/dashboard.tsx`
- Summary cards:
  - Today's total sales (₹)
  - Orders pending action
  - Low stock items count
  - Total products listed
- Low stock alerts list (products below `min_stock_alert`)
- Sync status banner at top: `● Online / ⚠ Offline (X changes pending) / 🔄 Syncing`
- Quick action buttons: Add Product, Open Billing Screen
- All data reads from SQLite (works offline)

---

### ✅ F-031 — Product Catalogue List
**What to build:**
- Screen: `app/(seller)/products/index.tsx`
- FlatList of all seller's products (from SQLite)
- Search bar (filter by name)
- Filter by category dropdown
- Sort by: name, price, stock level
- Each product card: image, name, price, stock badge (green ≥ alert, yellow = at alert, red = 0)
- Inline stock quick-edit (tap stock number → number input)
- Add Product FAB → navigate to correct template form based on tenant's `category_type`
- Tap product → navigate to Edit Product screen

---

### ✅ F-032 — Add / Edit Product — Medicines Template
**What to build:**
- Screen: `app/(seller)/products/medicine-form.tsx`
- Form with all medicine fields (from template above)
- Image upload via `expo-image-picker` → upload to Supabase Storage → save URL
- Date picker for Expiry Date
- Toggle for Prescription Required
- Validation: required fields, price > 0, stock ≥ 0
- On save: write to SQLite first → queue sync via `syncStore` → if online, push to Supabase immediately
- Works fully offline

---

### ✅ F-033 — Add / Edit Product — Clothes Template
**What to build:**
- Screen: `app/(seller)/products/clothes-form.tsx`
- Form with all clothes fields (from template above)
- Size multi-select component (XS, S, M, L, XL, XXL chips)
- Color multi-select + color picker component
- Stock matrix UI: grid of size × color with number input per cell
- Multiple image upload (up to 5) with reorder drag-and-drop
- Tags input component
- On save: same offline-first pattern as F-032

---

### ✅ F-034 — Add / Edit Product — Supermarket Template
**What to build:**
- Screen: `app/(seller)/products/supermarket-form.tsx`
- Form with all supermarket fields (from template above)
- Barcode field: manual text input + camera scan button (using `expo-camera` / `expo-barcode-scanner`)
- Unit type dropdown + weight/volume number input side by side
- Minimum stock alert level field
- Storage temperature dropdown
- On save: same offline-first pattern as F-032

---

### ✅ F-035 — Delete / Deactivate Product
**What to build:**
- On Edit Product screen (F-032/033/034): add Deactivate and Delete buttons
- Deactivate: sets `is_active = false` (product hidden from customer store, still in seller list with badge)
- Delete: confirmation modal → hard delete from SQLite + queue delete sync to Supabase
- Reactivate: toggle `is_active = true` from product list

---

### 🔄 F-036 — Stock Management Screen
**What to build:**
- Screen: `app/(seller)/stock/index.tsx`
- List all products with current stock levels
- Inline edit stock quantity per product
- Bulk update mode: toggle multiple products, enter new stock values, save all at once
- Stock history log per product: show last 10 stock changes with timestamp
- Low stock alerts tab: filter to only show items at or below alert level
- All updates offline-first (SQLite → sync queue)

---

### 🔲 F-037 — Image Management
**What to build:**
- Reusable component: `components/seller/ImageManager.tsx`
- Upload images to Supabase Storage (`product-images` bucket)
- Cache images locally for offline preview (`expo-file-system`)
- For clothes: reorder images via drag-and-drop (`react-native-draggable-flatlist`)
- Delete individual images (removes from storage + updates product record)
- Used inside F-032, F-033, F-034 forms

---

### ✅ F-038 — Billing / POS Screen (Physical Shop Counter)
**What to build:**
- Screen: `app/(seller)/billing/index.tsx`
- Product search bar → shows matching products as dropdown
- Barcode scan button to find product by barcode
- Add product to bill → show bill items list (product, qty, price)
- Adjust quantity per line item
- Manual discount field (% or flat per item or total)
- Promo code input (validate against local cache of promo codes)
- Bill summary: subtotal, discount, total
- Confirm Sale button:
  - Creates order record in SQLite
  - Deducts stock from SQLite
  - Queues sync to Supabase
  - Shows printable bill summary screen
- Works fully offline

---

### ✅ F-039 — Seller Order Management (Online Orders)
**What to build:**
- Screen: `app/(seller)/orders/index.tsx`
- List online orders from customers for this tenant
- Tabs: Pending, Packed, Shipped, Delivered, All
- Each order card: order ID, customer name, item count, total, time placed
- Tap order → detail screen: items, customer info, delivery address
- Update status buttons: `Mark as Packed`, `Mark as Shipped`, `Mark as Out for Delivery`, `Mark as Delivered`
- Assign delivery agent dropdown (from `delivery_agents` table)
- Updates Supabase and sends status update visible to customer

---

### ✅ F-040 — Sales Reports (Seller)
**What to build:**
- Screen: `app/(seller)/reports/index.tsx`
- Guard: check `can_export_reports` feature flag before showing full report
- Date range picker (today / this week / this month / custom)
- Summary cards: total revenue, total orders, avg order value
- Top 5 selling products list
- Revenue bar chart (by day/week)
- Export as CSV button (behind `can_export_reports` flag)
  - Generates CSV of orders in selected date range
  - Share via device share sheet

---

### ✅ F-041 — Seller Profile & Settings
**What to build:**
- Screen: `app/(seller)/settings/index.tsx`
- Edit name, phone
- Change password (via Supabase auth)
- Shop display name (if different from tenant name)
- Sync settings:
  - Toggle: Auto-sync when online / Manual sync only
  - "Sync Now" button → calls `syncNow()` from sync engine
  - Shows: last synced time, pending changes count
- Notification preferences (placeholder toggles)

---

## PHASE 4 — Customer Module

### ✅ F-050 — Customer Home — Storefront UI Polish
**What we did:**
- Premium header with category and brand context
- Immersive search bar with high-contrast filtering
- Interactive banner carousel with professional overlays
- Modern bento-style product grid with safe-area spacing
- Enhanced ProductCard with haptics, shadows, and clean type

---

### ✅ F-051 — Product Search & Filters
**What to build:**
- Screen: `app/(customer)/search.tsx`
- Search input (query against product name, brand, category)
- Filter panel (slide-up modal):
  - Price range slider
  - Category multi-select
  - In-stock only toggle
  - Discount only toggle
- Sort options: Price low-high, Price high-low, Newest
- Results grid (same product card as home screen)
- Empty state when no results

---

### ✅ F-052 — Product Detail Page — Medicines
**What to build:**
- Screen: `app/(customer)/product/[id].tsx` (detects template type)
- Product image (full width)
- Name, brand, generic name
- Price (strike-through original if discounted)
- Prescription Required badge (red warning)
- Dosage, pack size, expiry date displayed clearly
- Storage instructions, side effects (collapsible sections)
- In-stock / Out-of-stock indicator
- Quantity selector (1 to available stock)
- Add to Cart button + Add to Wishlist icon (wishlist behind feature flag)

---

### ✅ F-053 — Product Detail Page — Clothes
**What to build:**
- Same screen `app/(customer)/product/[id].tsx` (template branch)
- Image carousel (swipe through up to 5 images)
- Size selector chips (grayed out if out of stock for that size)
- Color selector chips / swatches
- Stock updates dynamically based on selected size + color
- Price, discounted price
- Fabric, care instructions (collapsible)
- Add to Cart (only enabled when size + color selected)
- Add to Wishlist icon

---

### ✅ F-054 — Product Detail Page — Supermarket
**What to build:**
- Same screen `app/(customer)/product/[id].tsx` (template branch)
- Product image
- Name, brand, category
- Price per unit, weight/volume info
- Expiry date
- Nutritional info table (collapsible)
- Ingredients list (collapsible)
- Storage temperature badge
- FSSAI badge
- Quantity selector
- Add to Cart + Add to Wishlist

---

### ✅ F-055 — Cart
**What to build:**
- Screen: `app/(customer)/cart.tsx`
- List of cart items: image, name, variant (size/color if clothes), price, qty stepper, remove button
- Empty cart state with "Browse Products" CTA
- Promo code input field (validate against Supabase, only if `can_use_promo_codes` flag enabled)
- Price breakdown section: Subtotal, Discount (if promo), Total
- "Proceed to Checkout" button
- Cart state managed in `cartStore` (Zustand), persisted to Supabase `cart` table

---

### ✅ F-056 — Wishlist
**What to build:**
- Screen: `app/(customer)/wishlist.tsx`
- Guard: check `can_access_wishlist` feature flag; if disabled show "Feature not available" screen
- List of wishlisted products: image, name, price, in-stock indicator
- "Move to Cart" button per item
- "Remove from Wishlist" button
- Persisted to Supabase `wishlist` table

---

### ✅ F-057 — Checkout
**What to build:**
- Screen: `app/(customer)/checkout.tsx`
- Delivery address section:
  - Show saved addresses (from user profile)
  - Option to add new address: Name, Phone, Address Line 1/2, City, State, Pincode
  - Save address toggle
- Order summary (items, quantities, total)
- Payment method: "Cash on Delivery" (only option, shown as selected)
- Promo code summary (if applied from cart)
- "Place Order" button → creates order in Supabase → navigates to F-058

---

### ✅ F-058 — Order Confirmation Screen
**What to build:**
- Screen: `app/(customer)/orders/confirmation.tsx`
- Success illustration + "Order Placed!" heading
- Order ID display
- Estimated delivery note (static: "Usually delivered in 2-3 days")
- Order summary (items, total, address)
- "Track Order" button → navigates to F-060
- "Continue Shopping" button → navigates to Home

---

### ✅ F-059 — Order History
**What to build:**
- Screen: `app/(customer)/orders/index.tsx`
- List all orders for current customer (from Supabase)
- Tab filters: Active, Delivered, All
- Each order card: Order ID, date, item count, total, status badge
- Tap order → navigates to order detail / tracking screen (F-060)

---

### ✅ F-060 — Order Tracking
**What to build:**
- Screen: `app/(customer)/orders/[id].tsx`
- Status stepper UI: `Placed → Packed → Shipped → Delivered` (highlight current step)
- Delivery agent info section (shown once agent assigned): agent name + phone number
- Order items summary list
- Delivery address display
- Realtime status updates via Supabase Realtime subscription on `delivery_tracking` table

---

### ✅ F-061 — Customer Profile
**What to build:**
- Screen: `app/(customer)/profile/index.tsx`
- Edit name, phone (✅)
- Saved addresses list: add, edit, delete, set as default (✅)
- Change password (pending)
- Order History shortcut link (✅)
- Logout button (✅)

---

### 🔄 F-062 — Notifications (Basic)
**What to build:**
- Screen: `app/(customer)/notifications.tsx`
- In-app notification list stored in Supabase `notifications` table (simple: user_id, title, body, read, created_at)
- Notification types:
  - Order status changed
  - Wishlisted item back in stock (if `can_access_wishlist` enabled)
- Unread count badge on notification bell icon in header
- Mark as read on tap
- (Push notifications are a future enhancement — placeholder comment in code)

---

## PHASE 5 — UI/UX & Common Components

### 🔲 F-070 — Design System & Theme
**What to build:**
- `constants/theme.ts`: colors, typography, spacing, border radius
- Color palette: primary, secondary, success, warning, error, surface, background, text
- Tenant branding: `useTenantTheme()` hook — injects tenant's primary color + logo
- Typography scale: xs, sm, base, lg, xl, 2xl (using system font)
- Spacing: 4, 8, 12, 16, 20, 24, 32, 48 (4px base grid)
- Light mode only (dark mode placeholder comment)

---

### 🔲 F-071 — Common Components Library
**What to build in `components/common/`:**

| Component | Description |
|---|---|
| `Button` | primary, secondary, ghost, danger variants + loading state |
| `Input` | text, number, email, password with label + error message |
| `Dropdown` | single select with search |
| `MultiSelect` | chip-based multi-select |
| `DatePicker` | date input with calendar modal |
| `ProductCard` | image, name, price, discount badge, add-to-cart button |
| `OrderCard` | order ID, status badge, total, date |
| `StatusBadge` | colored badge for order status / stock level |
| `ImagePicker` | single + multi image picker using expo-image-picker |
| `BarcodeScanner` | camera overlay to scan barcode (expo-camera) |
| `SyncStatusBanner` | top banner showing online/offline/syncing state |
| `EmptyState` | illustration + title + subtitle + optional CTA button |
| `LoadingSkeleton` | animated placeholder for loading states |
| `Toast` | top/bottom snackbar for success/error/info messages |
| `ConfirmModal` | title + message + confirm/cancel buttons |
| `SearchBar` | input with clear button and optional filter icon |
| `ColorPicker` | grid of color swatches with selection state |
| `TagsInput` | text input that creates removable tag chips |
| `StockMatrix` | size × color grid with number inputs (clothes) |

---

### 🔲 F-072 — Navigation Structure
**What to build:**
- Customer bottom tab nav:
  - Home, Search, Cart (with badge), Orders, Profile
- Seller bottom tab nav:
  - Dashboard, Products, Billing, Orders, Reports
- Admin stack navigation (full-screen flows, no tabs)
- `app/_layout.tsx`: root session check → role-based redirect
- Each module layout file guards its routes by role
- Deep link handling for password reset email (F-014)

---

## PHASE 6 — Build, Test & Deploy

### 🔲 F-080 — EAS Build Configuration
**What to build:**
- `eas.json`: configure development, preview, production profiles
- Android: APK for testing, AAB for Play Store
- iOS: IPA (requires Apple Developer account)
- Windows: EXE via Expo for Windows (electron-based)
- `app.json`: proper bundle IDs, app name, version, icons, splash screen

---

### 🔲 F-081 — Environment Configuration
**What to build:**
- `.env.development` and `.env.production` files
- Supabase URL + anon key per environment
- `constants/config.ts`: export env-based config values
- EAS secrets for production keys

---

### 🔲 F-082 — Error Handling & Logging
**What to build:**
- `components/common/ErrorBoundary.tsx`: global React error boundary
- Supabase API error handler utility: parse and display meaningful messages
- Network error states across all screens
- Offline error states for customer-facing screens (with "You're offline" illustration)
- Sentry placeholder: `// TODO: initialize Sentry here` with instructions

---

### 🔲 F-083 — Performance Optimizations
**What to build:**
- `expo-image` for all product images (lazy loading + disk cache)
- `FlatList` with `getItemLayout`, `keyExtractor`, `windowSize` tuning for large product lists
- `React.memo` on `ProductCard`, `OrderCard`, `StatusBadge`
- SQLite query indexing: add indexes on `tenant_id`, `seller_id`, `status`, `updated_at`
- Pagination: all product lists use cursor-based pagination (20 items per page)

---

### 🔲 F-084 — Testing Checklist (Manual)
**Test all of the following before release:**
- [ ] Login with all 3 roles → correct module loads
- [ ] Token expiry → auto logout works
- [ ] Seller: add product offline → go online → confirm sync to Supabase
- [ ] Seller: update stock offline → customer sees updated stock after sync
- [ ] Seller: billing screen deducts stock correctly
- [ ] All 3 product template forms (add + edit)
- [ ] Customer: full cart → checkout → order placed flow
- [ ] Order status updates seller → visible to customer in real-time
- [ ] Admin: toggle feature flag → customer immediately loses/gains feature
- [ ] Admin: create tenant → seller can login under that tenant
- [ ] Promo code: apply at checkout → correct discount applied
- [ ] Delivery agent assigned → shows on customer tracking screen
- [ ] Windows app: full offline mode works without errors

---

## 🚀 Build Order (Recommended)

```
PHASE 0:  F-000 → F-001 → F-002 → F-003 → F-004 → F-005
PHASE 1:  F-010 → F-011 → F-012 → F-013 → F-014
PHASE 2:  F-020 → F-021 → F-022 → F-023 → F-024 → F-025 → F-026 → F-027 → F-028
PHASE 3:  F-030 → F-031 → F-032 → F-033 → F-034 → F-035 → F-036 → F-037 → F-038 → F-039 → F-040 → F-041
PHASE 4:  F-050 → F-051 → F-052 → F-053 → F-054 → F-055 → F-056 → F-057 → F-058 → F-059 → F-060 → F-061 → F-062
PHASE 5:  F-070 → F-071 → F-072
PHASE 6:  F-080 → F-081 → F-082 → F-083 → F-084
```

---

## 💬 How to Prompt AI for Each Feature

Use this exact prompt template when starting a new feature:

```
Read the IMPLEMENTATION_PLAN.md file in this project.

Tech stack: Expo React Native (TypeScript), Expo Router, Zustand, Supabase, expo-sqlite.

Completed features: [list the F-0XX codes you've finished, e.g. F-000, F-001, F-002]

Now implement F-0XX — [Feature Name].

Follow the spec exactly as written in the plan. Use the folder structure, 
database schema, and tech stack defined in the file. 
Write clean TypeScript with proper types.
```

---

*Last updated: Initial version*
*Total features: 43*
*Status: 0/43 complete*
