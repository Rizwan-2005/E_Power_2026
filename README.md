<<<<<<< HEAD
# E_Power_2026
localEpower is a hyperlocal shopping and delivery platform that connects customers with nearby stores. Customers can browse products, place orders, make payments, and track deliveries. Vendors manage products and orders, while delivery partners handle deliveries, supporting local businesses through convenient online shopping.
=======
# localEpower — Multi-Vendor E-Commerce & Smart Local Delivery Platform

A production-style neighborhood marketplace connecting customers, local stores, delivery partners, and platform administrators under strict backend-enforced RBAC.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Inter (`@fontsource/inter`), React Router (lazy code-split), Axios (in-memory JWT + HttpOnly refresh queue), React Hook Form, Zod, Lucide React, Recharts, Leaflet / React Leaflet (Geoapify + OSM tiles), Vitest + React Testing Library
- **Backend:** Python 3.12, Django 5.1, Django REST Framework, SimpleJWT (rotation & blacklist), Django Channels (Daphne ASGI), Celery, drf-spectacular (OpenAPI/Swagger), Geoapify Location Proxy (geocoding, autocomplete, reverse geocoding, routing)
- **Data & Infrastructure:** MySQL 8.0, Redis 7, Nginx 1.27, Docker & Docker Compose
- **Design System:** White / Light Grey / Deep Green (`#0F5132`), `Inter` typography, rounded cards, subtle borders & shadows

## Documentation

- [Deployment & Operations Guide](docs/DEPLOYMENT.md) — local setup, `MySQL80` cutover, Docker prod launch, HTTPS/TLS, migrations, backups
- [Security Verification Checklist](docs/SECURITY_CHECKLIST.md) — auth, RBAC, IDOR, payments, inventory locks, uploads, WebSockets

## Quick Start

```bash
# 1. Configure environment
cp .env.example .env

# 2. Docker Compose (MySQL 8, Redis 7, Django ASGI, Celery Worker/Beat, Vite)
docker compose up --build

# 3. Production Docker Compose (with Nginx reverse proxy)
docker compose -f docker-compose.prod.yml up -d --build
```

### Local Verification Commands
```bash
# Backend lint, check, and full regression suite
cd backend
$env:DB_ENGINE="sqlite"; $env:USE_IN_MEMORY_CHANNELS="True"
.\.venv\Scripts\ruff.exe check config common apps tests
.\.venv\Scripts\pytest.exe

# Seed sample development data (requires explicit password)
.\.venv\Scripts\python.exe manage.py seed_hyperlocal --password "<dev-seed-password>"

# Frontend tests and production build
cd frontend
npm test
npm run build
```

## Endpoints

- Storefront / App: `http://localhost:5173`
- Health Check: `http://localhost:8000/api/health/`
- OpenAPI Schema: `http://localhost:8000/api/schema/`
- Swagger UI: `http://localhost:8000/api/docs/`

## Completed Roadmap (Phase 0 – Phase 12)

- [x] **Phase 0** — Architecture, Database Schema, ERD, API Spec & Design System
- [x] **Phase 1** — Project Initialization (Django, DRF, Vite, Tailwind, Docker Compose, Health Checks)
- [x] **Phase 2** — Authentication & Role Management (Custom User, JWT HttpOnly cookie, RBAC, Admin Approvals, Audit Logs)
- [x] **Phase 3** — Vendor & Store Management (Store registration, location, operating hours, open/close, approvals, categories)
- [x] **Phase 4** — Product & Inventory Management (Products, images, non-negative stock, movements, vendor UI)
- [x] **Phase 5** — Customer Storefront (Homepage, location, search/filters, stores, products, cart, profile, addresses)
- [x] **Phase 6** — Checkout & Payment (Coupons, backend totals, Razorpay Test Mode, webhooks, COD, idempotency)
- [x] **Phase 7** — Order Management & State Machine (Strict transitions, history, vendor queue, customer tracking, stock restore)
- [x] **Phase 8** — Delivery Partner Module (Mobile-first UI, proximity assignment, GPS consent, earnings)
- [x] **Phase 9** — Real-Time Tracking & Notifications (Channels WebSockets, JWT auth, reconnect, inbox, GPS broadcast)
- [x] **Phase 10** — Admin Dashboard & Analytics (Real-DB Recharts analytics, orders dispatch, payments, coupons, commissions, settings)
- [x] **Phase 11** — Testing & Security Hardening (Full regression suite, warning cleanup, lazy code-splitting, security checklist)
- [x] **Phase 12** — Deployment & Finalization (Prod Dockerfiles, Nginx reverse proxy, `seed_hyperlocal`, deployment & ops docs)
>>>>>>> a940879 (Initial localEpower project)
