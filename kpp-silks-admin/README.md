# KPP Silks — E-Commerce Storefront & Integrated ERP Platform

Production-ready Next.js App Router + TypeScript + Neon PostgreSQL platform uniting the KPP Silks customer storefront with full manufacturing, raw-material, weaver payroll, POS billing, GST, and accounting ERP operations.

## Architecture

- **Framework:** Next.js App Router (React 19 + TypeScript)
- **Database, Auth & Storage:** Neon PostgreSQL (`@neondatabase/serverless` + Transactional RPCs), Cookie Session Auth (`kpp_users`), Postgres Media Storage (`kpp_media_files`)
- **Hosting:** Render Web Service (`render.yaml`)

## Key Documentation

- [Legacy Admin Audit](docs/LEGACY_AUDIT.md) — Complete inventory of original static pages, fields, Supabase calls, and resolved gaps.
- [Database Schema & Legacy Data Mapping](docs/SCHEMA_AND_MAPPING.md) — Normalized schema, additive migrations, `kpp_*` mapping, and accounting invariants.
- [Setup, Deployment & Operations Guide](docs/DEPLOYMENT_AND_OPERATIONS.md) — Environment variables, migration order, initial owner grant, GST configuration, Render deployment, and SOPs.

## Local Development

```bash
cp .env.example .env.local
# Fill DATABASE_URL=postgresql://... (from Neon Connect -> Pooled connection)
npm install
npm run dev
```

Visit:
- Storefront: `http://localhost:3000`
- Catalog Discovery: `http://localhost:3000/shop`
- Customer Account: `http://localhost:3000/account`
- Admin ERP Console: `http://localhost:3000/admin`
