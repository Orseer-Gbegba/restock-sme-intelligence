# ReStock — Smart Financial & Inventory Intelligence for SMEs

A responsive React + Vite prototype for product-based small businesses. It includes inventory, sales, purchases, expenses, financial summaries, stock alerts, expiry watch and explainable restock recommendations.

## What works in this prototype
- Responsive dashboard and navigation.
- Add products, record sales, purchases and operating expenses.
- Sales reduce stock; purchases increase stock.
- Revenue, COGS, gross profit, gross margin, operating expenses and estimated net profit calculations.
- Low-stock, expiry-risk and slow-moving inventory signals.
- Local persistence in the browser using `localStorage`.
- Supabase email/password sign-up and sign-in screens (when credentials are configured).\n- Business profile onboarding and cloud profile storage.\n- Supabase client configuration and SQL schema with Row Level Security policies.

## Important prototype limitations
- The workspace starts with illustrative sample records. These are not actual business records.
- Without Supabase credentials, the app runs in local demo mode and stores data in the current browser only.
- The authentication and business profile foundation is included. Stock changes are currently client-side and should be hardened with secured database RPCs before real customer deployment.
- Recommendations are transparent rules, not a trained machine-learning model.
- Sustainability indicators are risk signals. They do not prove waste reduction or environmental impact.
- For a real deployment, stock changes and transaction inserts should be handled atomically in secured database functions/RPCs to prevent race conditions and overselling.

## Requirements
- Node.js 20 or later recommended
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite.

## Build
```bash
npm run build
npm run preview
```

## Connect Supabase
1. Create a Supabase project.
2. In Supabase Dashboard → SQL Editor, run `supabase/schema.sql`.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from Project Settings → API.
5. Restart the Vite dev server.

Do not put a Supabase service-role key in the frontend. Only the anon/publishable key belongs in a browser app. RLS policies in the supplied SQL restrict rows to the authenticated user.

### Current cloud integration note
The UI is usable without an account. Cloud reads/writes are activated only when Supabase is configured and the browser has an authenticated Supabase user. Email/password authentication is included. Sign-up may require email confirmation depending on Supabase Auth settings.

## Main calculations
- Revenue = sum of recorded sales totals.
- COGS = sum of sold quantity × captured unit cost.
- Gross profit = revenue − COGS.
- Estimated net profit = gross profit − recorded operating expenses.
- Gross margin = gross profit ÷ revenue × 100.
- Inventory value = current stock × unit cost.

These are simplified MVP calculations. They do not yet include tax, returns, discounts, depreciation, payroll accruals, supplier credit, or full accounting treatment.

## Project structure
```text
src/
  App.jsx          Main application and screens
  data.js          Clearly illustrative starter data
  main.jsx         React entry point
  supabase.js      Supabase client configuration
  styles.css       Responsive UI
supabase/
  schema.sql       Database schema and RLS policies
```

## Suggested next milestones
1. Supabase Auth (sign-up, login, password reset) and business onboarding.
2. Database-backed CRUD for all screens with robust error/loading states.
3. Atomic inventory transaction RPCs, audit log and stock adjustments.
4. CSV/Excel import and export.
5. Date filters, per-period profit reporting and dashboard validation.
6. Test suite, accessibility pass, deployment and public demo data reset.


## Authentication and business onboarding (v0.2)
The sign-up form captures business name, owner name, sector and location. It stores the profile in `business_profiles`. Sign-in uses Supabase email/password authentication. The supplied SQL enables RLS for the profile table as well as business records.


## v0.3 database migration (important)

The v0.3 app records sales and purchases through PostgreSQL functions so the transaction row and stock change happen atomically. After updating the app files, open Supabase → SQL Editor, paste and run `supabase/migrations/20261128_atomic_inventory_transactions.sql`. Do not expose a service-role/secret key in the browser.

## Environment variables

Create `.env` in the project root from `.env.example` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the Supabase publishable key is accepted in this variable). Never commit `.env`.
