# Nimantran Studio — Development Roadmap After Phase 2

## Built in Phase 1

- Original homepage, 5 invitation templates and live editor.
- Full guest invitation and RSVP, interactive envelope opening, countdown and events.
- Browser draft, compressed couple photo, optional audio and venue directions.

## Built in Phase 2 (this ZIP)

- Local email/password signup and login, salted scrypt hashes, HttpOnly session cookies.
- SQLite persistence with linked users → invitations → RSVPs.
- Account-scoped invitation editing and dashboard, CSV export.
- Automatic old JSON migration and explicit per-invitation legacy owner-key claim.
- Non-looping SVG Shaadi Express arrival animation, stable after stopping.

## Next: Phase 3 — Cloud & production-grade identity

1. Move frontend into Next.js App Router, TypeScript and reusable invitation components.
2. Managed Postgres/Supabase with row-level security, environment variables and migrations.
3. User verification, recovery emails, managed sessions, email provider and error logging.
4. External media object storage, signed uploads, virus/mime checks, usage quotas and cleanup jobs.
5. Event/guest permissions and invitation privacy; owner-driven deletion/retention controls.
6. Server backup, rate limiting, monitoring, CI tests, mobile accessibility and deployment to a real HTTPS domain.

## Phase 4 — Commercial features (not yet implemented)

- **Razorpay**: authenticated server-created orders, idempotent webhook processing and server-verified payment signatures before publication.
- Payment receipts/invoices, refund handling, subscription/one-time plan rules, price config and admin reporting.
- Per-invitation shareable public URLs, optional custom domains, Open Graph previews and QR links.
- Guest groups and event-specific viewing; better RSVP controls, CSV, reminders and event schedule imports.

## Phase 5 — Signature animation and creative studio

- Premium illustrated layouts and 3D-style opening effects: royal gate, vintage train, scroll invitation, scratch reveal and boarding pass.
- Template configuration schema, cloneable template versions, motion controls and reduced-motion fallbacks.
- Two separate couple-photo slots and reliable face-image crops; mobile video and soundtrack compression.
- Hindi/English UI, multi-occasion support (wedding, engagement, birthday, housewarming).

## Phase 6 — Admin, analytics and public launch

- Role-based admin, template approvals, customer/transaction analytics and moderation.
- Performance, accessibility and security audits; privacy policy / terms, regional compliance.
- Reliable deployment workflow, database migrations, backups and account deletion support.

## Current schema

```sql
users (id, email, name, pass_salt, pass_hash, created_at)
sessions (token_hash, user_id, expires_at)
invitations (slug, owner_id, legacy_owner_hash, payload, created_at, updated_at)
rsvps (id, slug, guest, attending, guests, note, created_at)
```

Current invitation payload is JSON text, acceptable for this prototype; the production version should normalize events, template versions, assets, orders and responses.

## Public launch criteria

- Invites and RSVPs work across networks on a real HTTPS domain.
- Email verification, password reset, account deletion and published invitation privacy.
- No unverified payment can publish paid products.
- Customers cannot access or alter other customers' records even with guessed URLs.
- Database backups, restore drill, logging, abuse protections and file upload security.
- 320px, 375px, 768px and desktop UI and motion testing; good WCAG accessibility and Core Web Vitals.
