-- Migration: Add discount_pct to clothes_details
ALTER TABLE clothes_details ADD COLUMN discount_pct NUMERIC DEFAULT 0;
