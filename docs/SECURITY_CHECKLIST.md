# localEpower — Security Verification Checklist

This checklist tracks concrete security controls implemented and verified through **Phase 11 – Testing and Security**.

## Authentication & Session Security
- [x] Secure password hashing via Django password hashers + validators (min 8 chars, common/numeric/similarity checks).
- [x] Short-lived JWT access tokens held strictly **in memory** in React (never `localStorage`).
- [x] Refresh tokens stored in **HttpOnly, `SameSite=Lax`** cookies scoped to `/api/v1/auth/` (`Secure=True` enforced in `prod.py`).
- [x] Refresh token rotation & blacklisting on refresh and logout; replay of old tokens returns `401`.
- [x] Non-enumerating password reset endpoint (`POST /api/v1/auth/password-reset/`).
- [x] Deactivated accounts blocked from login (`403`) and refresh (`401`).
- [x] `/auth/me/` `PATCH` allowlists `full_name` and `phone` — privilege escalation (`role`, `is_staff`, `is_active`, `approval_status`) is impossible.

## Authorization & Tenant Isolation
- [x] Deny-by-default DRF `IsAuthenticated` permission policy.
- [x] Backend role & approval checks (`IsCustomer`, `IsApprovedVendor`, `IsVerifiedDeliveryPartner`, `IsPlatformAdmin`).
- [x] Vendors and Delivery Partners strictly start as `PENDING` and require Admin approval/verification.
- [x] Pending, rejected, and suspended stores & their products are strictly excluded from public discovery endpoints (`404` on detail).
- [x] Cross-tenant IDOR protection: Vendor A cannot read/edit/delete Vendor B's stores, products, inventory, or orders; Rider A cannot read/update Rider B's deliveries; Customers cannot read other customers' addresses, carts, orders, or notifications.
- [x] Admin cannot deactivate their own account.

## Payments, Inventory & Order Integrity
- [x] Server-only checkout calculation (`subtotal`, `tax_amount`, `discount_amount`, `delivery_fee`, `total_amount`).
- [x] Immutable `OrderItem` price/SKU/tax snapshots and JSON `delivery_address_snapshot`.
- [x] Deterministic `select_for_update()` row locking on `Inventory` + DB `CHECK` constraints (`stock_quantity >= 0`, `reserved_quantity >= 0`, `reserved_quantity <= stock_quantity`).
- [x] Razorpay secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) stay exclusively on the backend.
- [x] Constant-time HMAC-SHA256 verification (`hmac.compare_digest`) for both checkout callback verification and webhooks.
- [x] Idempotency guards: `Order.idempotency_key`, `Payment.gateway_order_id`, `Payment.gateway_payment_id`, and `PaymentWebhookEvent.event_id`.
- [x] Unpaid `PENDING_PAYMENT` orders are hidden from vendors until server-verified.
- [x] Strict order state machine blocking illegal jumps (e.g., `DELIVERED` before `PICKED_UP` → `409 Conflict`).
- [x] `UNIQUE(order_id)` on `Delivery` + `select_for_update()` preventing double delivery assignment.

## Uploads, Network, WebSockets & Observability
- [x] Image upload validation: extension allowlist (`.jpg`, `.jpeg`, `.png`, `.webp`), MIME check, Pillow `verify()`, 5 MB max, UUID filenames.
- [x] Parameterized Django ORM queries everywhere (zero raw interpolated SQL).
- [x] Scoped DRF throttling (`anon`, `user`, `auth_login`, `auth_register`, `auth_password_reset`, `location_search`, `location_route`).
- [x] Geoapify server key (`GEOAPIFY_API_KEY`) kept exclusively on the Django backend with SHA-256 caching, daily credit limit tracking, and strict order/delivery route authorization; browser tile key (`VITE_GEOAPIFY_TILE_KEY`) is optional and falls back to OpenStreetMap tiles.
- [x] Strict `CORS_ALLOWED_ORIGINS` and production security headers (`HSTS`, `SECURE_SSL_REDIRECT`, `X_FRAME_OPTIONS=DENY`, `nosniff`).
- [x] WebSocket JWT authentication in ASGI handshake (`4401` unauthenticated, `4403` unauthorized role/owner).
- [x] GPS location pings require explicit `location_consent=True`.
- [x] Immutable `AuditLog` tracking auth, approvals, suspensions, store/product/inventory mutations, order transitions, commissions, coupons, and settings.
- [x] Custom DRF exception handler strips stack traces when `DEBUG=False`; `.env` is gitignored and never committed.

## Pre-Production Follow-ups
- [ ] Run `npm audit` remediation / upgrade `recharts` 2.x → 3.x and verify chart compatibility.
- [ ] Connect real MySQL 8.0 credentials in `.env` and run `migrate` + `pytest` against MySQL 8 & Redis before launch.
- [ ] Enable HTTPS/TLS termination and strict Content-Security-Policy header at Nginx edge (Phase 12).
- [ ] Configure real Razorpay Test Mode & SMTP credentials in deployment secrets store.
