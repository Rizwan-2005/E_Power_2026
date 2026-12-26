# localEpower — Deployment & Operations Guide

## 1. Local Setup (Windows / Linux / macOS)

### A. Copy Environment Template
```bash
cp .env.example .env
```
Populate `DJANGO_SECRET_KEY`, `DB_PASSWORD`, and `DB_ROOT_PASSWORD` with strong random values. Never commit `.env`.

### B. Connecting Local `MySQL80` Service
1. Create the database and dedicated user:
   ```sql
   CREATE DATABASE hyperlocal_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'hyperlocal_user'@'localhost' IDENTIFIED BY '<your-strong-password>';
   GRANT ALL PRIVILEGES ON hyperlocal_db.* TO 'hyperlocal_user'@'localhost';
   FLUSH PRIVILEGES;
   ```
2. Set in `.env`:
   ```env
   DB_ENGINE=mysql
   DB_NAME=hyperlocal_db
   DB_USER=hyperlocal_user
   DB_PASSWORD=<your-strong-password>
   DB_HOST=127.0.0.1
   DB_PORT=3306
   USE_IN_MEMORY_CHANNELS=True   # Set False once Redis is running
   ```
3. Run migrations & create admin / sample dev data:
   ```bash
   cd backend
   .\.venv\Scripts\python.exe manage.py migrate
   .\.venv\Scripts\python.exe manage.py create_platform_admin --email admin@hyperlocal.local --password "<strong-password>"
   .\.venv\Scripts\python.exe manage.py seed_hyperlocal --password "<dev-seed-password>"
   ```
4. Start backend & frontend:
   ```bash
   # Backend (ASGI w/ WebSockets)
   cd backend && .\.venv\Scripts\daphne.exe -b 0.0.0.0 -p 8000 config.asgi:application

   # Frontend
   cd frontend && npm run dev
   ```

---

## 2. Full Stack Development with Docker Compose
```bash
cp .env.example .env
docker compose up --build
```
Services started: **MySQL 8.0**, **Redis 7**, **Django ASGI (Daphne)**, **Celery Worker**, **Celery Beat**, **Vite Frontend**.

- Storefront: `http://localhost:5173`
- Health Check: `http://localhost:8000/api/health/`
- OpenAPI Schema: `http://localhost:8000/api/schema/`
- Swagger UI: `http://localhost:8000/api/docs/`

---

## 3. Production Deployment (`docker-compose.prod.yml`)

### Required Production Environment Variables
Set in your server's `.env` or secret manager (never commit):
- `DJANGO_ENV=prod`, `DJANGO_DEBUG=False`
- `DJANGO_SECRET_KEY` (50+ cryptographically random chars)
- `DJANGO_ALLOWED_HOSTS=yourdomain.com,www.yourdomain.com`
- `CORS_ALLOWED_ORIGINS=https://yourdomain.com`
- `CSRF_TRUSTED_ORIGINS=https://yourdomain.com`
- `JWT_COOKIE_SECURE=True`, `SECURE_SSL_REDIRECT=True`
- `DB_ENGINE=mysql`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `VITE_RAZORPAY_KEY_ID`
- `GEOAPIFY_API_KEY` (backend only), `VITE_GEOAPIFY_TILE_KEY` (optional restricted browser tile key), `VITE_WS_BASE_URL=wss://yourdomain.com/ws`
- `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`

### Launch
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

### HTTPS / TLS Termination
Mount Let's Encrypt / Certbot certificates into the `nginx` container on port `443`, redirect HTTP `80 → 443`, and add `Strict-Transport-Security` header (already enabled in Django `prod.py`). Configure Razorpay webhook URL to:
`https://yourdomain.com/api/v1/payments/webhooks/razorpay/`

---

## 4. Database Migration Strategy
- Always apply migrations via `python manage.py migrate --noinput` before rolling traffic to new containers.
- Keep migrations additive (add nullable columns / indexes before removing legacy fields in a subsequent release).
- Verify migrations against a staging MySQL 8 clone before production rollouts.

## 5. Backup & Restore Strategy (MySQL 8)
```bash
# Automated nightly dump (cron / host scheduler)
docker exec <mysql_container> mysqldump -u root -p"$DB_ROOT_PASSWORD" \
  --single-transaction --routines --triggers "$DB_NAME" \
  | gzip > /backups/hyperlocal_$(date +%F_%H%M).sql.gz

# Restore verification
gunzip -c /backups/hyperlocal_YYYY-MM-DD_HHMM.sql.gz \
  | docker exec -i <mysql_container> mysql -u root -p"$DB_ROOT_PASSWORD" "$DB_NAME"
```
Retain encrypted off-site backups (e.g., S3 / GCS) for at least 30 days and test restores monthly.

## 6. Health Checks & Structured Logging
- Production settings output **JSON logs** with automatic redaction of sensitive keys (`password`, `secret`, `token`, `authorization`).
- Poll `GET /api/health/` (returns HTTP `200` when MySQL + Redis are reachable, `503` otherwise).
- Monitor Celery worker queues and Beat scheduler logs for `release_expired_payment_reservations`.
