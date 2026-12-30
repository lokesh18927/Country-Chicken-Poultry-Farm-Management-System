-- Module 4 enhancement: Track bird sex (male/female/mixed/chick) on bird sales invoices

ALTER TABLE sales_invoices
  ADD COLUMN bird_sex_category TEXT CHECK (
    bird_sex_category IS NULL OR bird_sex_category IN ('mixed', 'female', 'male', 'chick')
  );
