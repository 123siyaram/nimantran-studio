# Nimantran Studio — Railway Deployment Preview (Phase 2)

**Important:** This is a cloud-deployable staging variant of the existing Phase 2 local prototype, NOT an approved paying-customer production release. Its original features, data model, and security limitations remain. Do NOT upload actual sensitive customer data or charge payments until production upgrades.

## Prepare

1. Extract the ZIP and open the nested `Nimantran_Studio_Railway_Staging` folder. Its `package.json`, `server.mjs`, and `index.html` should be directly in the GitHub repository ROOT.
2. Create a **private GitHub repository**. Upload the project files via `Add file > Upload files` or `git push`. Never upload `.sqlite`, `.sqlite-wal`, `.sqlite-shm`, `.env`, passwords or actual customer info. `.gitignore` protects Git-based pushes, but GitHub web uploads must still be reviewed manually.
3. Go to https://railway.com/ and connect GitHub. `New Project > Deploy from GitHub repo > select repo`.
4. Railway should detect Node. In the web-service **Settings / Deploy**, set Start Command to `npm start` if not autodetected.
5. In **Variables**, add:

   | Key | Value |
   |---|---|
   | `HOST` | `0.0.0.0` |
   | `COOKIE_SECURE` | `true` |
   | `NODE_ENV` | `production` |

   Do not manually override `PORT`: Railway provides it.
6. **Before publishing invitation data**, attach a **Railway Volume** to this service. Mount path: `/app/data`. This patch detects `RAILWAY_VOLUME_MOUNT_PATH` automatically and stores `nimantran.sqlite` there. Verify the volume exists at runtime. A missing volume means data can disappear on redeploy.
7. In Service Settings / Deploy set Healthcheck Path to `/api/health`, and in **Settings > Networking** select **Generate Domain**. The browser should show your site at `https://...up.railway.app`.
8. Open `/api/health` and verify `{ "ok": true, ... }`. Test signup, invitation create, guest RSVP from a different device and owner dashboard; redeploy, test data still exists.
9. Under the volume's **Backups** tab enable scheduled daily backups and periodically verify restore. Set usage/spending limits/alerts in Railway.
10. Add a domain (e.g. `yourdomain.in`) in **Settings > Networking > Custom Domain**, then add the DNS records exactly as Railway provides at your domain registrar. Wait for DNS/HTTPS issuance before sharing.

## Technical changes in this ZIP

- Database location can use `DATA_DIR` or Railway's `RAILWAY_VOLUME_MOUNT_PATH`, rather than a fixed source folder.
- Same local default binding (`127.0.0.1`) for normal PC use; cloud hosting requires `HOST=0.0.0.0`.
- Secure cookies enabled when `COOKIE_SECURE=true`.
- `.gitignore` protects development DB and local secrets from Git commits.
- No deprecated Railway `railway.json` config-as-code file — configure through the current dashboard.

## Features NOT yet production-ready

- Verified email delivery, password recovery, email verification, account deletion and consent controls.
- Managed/authenticated object storage for customer images, music and videos; currently photos can be embedded in SQLite; music is URL-only.
- Distributed rate limiting, CSRF policy hardening, anti-bot, abuse detection, comprehensive security and penetration testing.
- Robust observability, SLOs, production-grade database migration/backup drills, multi-instance scaling.
- Razorpay orders/webhooks/verification, refunds, admin roles, payment flow, launch compliance and published privacy/terms.

For actual paying customers, finish these, preferably with managed Postgres/Supabase and hosted object storage. Current SQLite-on-volume approach is suitable for a small single-instance demo only.

## Troubleshooting

- **Application failed to respond**: Ensure `HOST=0.0.0.0`, `npm start`, and the injected PORT is used. Check logs.
- **Database gone after a redeploy**: Check attached volume and its mount path. No persistence without it. Stop before inviting customers.
- **Can't log in**: Set `COOKIE_SECURE=true`, access via the HTTPS Railway domain, not HTTP or file://.
- **GitHub build failure**: `package.json`, `server.mjs` and `index.html` must be in repository root. Railway should use Node version `>=22.13`. The `.node-version` file pins a tested Node 22.x series.
- **Custom domain**: DNS propagation may take time; use the exact records displayed by Railway, not an invented IP.

Docs checked: https://docs.railway.com/quick-start ; https://docs.railway.com/volumes ; https://docs.railway.com/volumes/backups ; https://docs.railway.com/deployments/healthchecks
