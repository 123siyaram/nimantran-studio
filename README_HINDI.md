# NIMANTRAN STUDIO — Phase 2 (Working Local Platform)

यह Wishlys-inspired, **original wedding invitation SaaS prototype** है। यह पिछले MVP का update है, अलग से बनाया गया unrelated project नहीं। इसमें login, account-wise dashboard और persistent SQLite database जोड़े गए हैं।

## Windows पर चलाने का तरीका

1. ZIP Extract करें (पुरानी ZIP के ऊपर overwrite करने के बजाय नई जगह रखें)।
2. **Node.js 22.13 या newer** install करें — https://nodejs.org/
3. Extracted `Nimantran_Studio_Platform` folder में `start.bat` double-click करें।
4. `http://localhost:3000` खोलें (browser न खुलने पर manually URL डालें)।
5. `Sign in → Create account` से अपना local demo account बनाएं। **कोई important/reused password न डालें।**
6. `Create invitation → customize → Publish invitation` करें।
7. Guest link को *इस कंप्यूटर पर* नए incognito/private browser में खोलकर RSVP दें। फिर owner account में dashboard पर response देखें।
8. `Edit`, `Copy guest link`, `Export CSV` buttons इस्तेमाल करें।

**Note:** `localhost` का shareable link दूसरे लोगों के फोन पर नहीं खुलेगा। Public internet launch के लिए hosting, production auth, backups, email verification, security review और domain सेटअप जरूरी हैं।

## Phase 2 में क्या नया है?

- Email + password से local signup/login/logout, passwords salted scrypt hashes के रूप में store होते हैं।
- HttpOnly / SameSite=Lax cookie-based sessions, 14-day expiry।
- Server-side SQLite database (`data/nimantran.sqlite`) — users, sessions, invitations, RSVPs।
- Owner account के जरिए editing, RSVP dashboard और CSV export।
- दो accounts एक दूसरे का private data नहीं देख सकते; guests published invitation देखकर RSVP भेज सकते हैं।
- पहले version की `data/invitations.json` से safe one-way import; old editing key इस्तेमाल करके account में **Import** button से claim कर सकते हैं।
- Improved SVG train engine + attached passenger coach. One-time cinematic arrival (forward only; no oscillation / loop), reduced-motion fallback।
- Original 5 templates (Royal Gulabi / The Palace / Celestial Night / Garden Vows / Shaadi Express), live editor, event schedule, Maps URL, countdown, music toggle and compressed image photo remain functional.
- No npm install required. Modern Node provides SQLite.

## Existing MVP से data transfer कैसे करें?

1. अगर पुराने version में invitations publish किए थे, **पुराने** folder की `data/invitations.json` को **नए** project folder की `data/invitations.json` के ऊपर copy करें, **पहली बार नए server को start करने से पहले**।
2. उसी browser profile / `http://localhost:3000` address में site खोलें जहां पुराने owner keys `ns_owned` localStorage में saved थे।
3. नया account बनाएं → `My dashboard` में **Import into this account** button दबाएं।
4. अब invitations account से जुड़े होंगे। भविष्य के लिए नए folder को use करें।

**Caution:** New server के start होने के बाद migration से पहले SQLite file already created है, तो automatic import अभी भी program start पर करता है, लेकिन data JSON में होना जरूरी है। `data/nimantran.sqlite` delete न करें जब तक backup ना लिया हो।

## Files

```text
Nimantran_Studio_Platform/
  index.html            Frontend, editor, guest page, accounts, dashboard
  server.mjs            Local Node HTTP API with SQLite and auth
  package.json          npm start
  start.bat             Windows local starter
  data/
    invitations.json    Legacy compatibility only (old MVP, optional)
    nimantran.sqlite    Created automatically on first run (NOT in ZIP)
  ARCHITECTURE.md       Future production migration
  README_HINDI.md       This guide
```

## Main API Endpoints

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Browser session |
| POST | `/api/auth/logout` | Browser session |
| GET | `/api/me/invitations` | Login required |
| POST | `/api/me/claim` | Login + legacy owner key |
| POST | `/api/invitations` | Login required |
| GET | `/api/invitations/:slug` | Public |
| PUT | `/api/invitations/:slug` | Invitation owner |
| GET | `/api/invitations/:slug/responses` | Invitation owner |
| POST | `/api/invitations/:slug/rsvp` | Public |

## Known gaps (IMPORTANT)

**यह prototype है, production service नहीं।** अभी real payment, password reset, email verification, cloud backup, consent/privacy flows, SMS OTP, admin roles, distributed rate limiting और audit logging नहीं हैं। Do not expose this local server directly to the internet, accept real customer payments, or use sensitive customer data. SQLite uses the experimental Node built-in module and is appropriate here for local testing; production migration to managed Postgres/Supabase is recommended.

### Testing

- API tests: signup/login, logout, unauthorized access, publish/edit, RSVP, dashboard, legacy import, cross-origin blocking — passed.
- Frontend JavaScript syntax: passed.
- Full GUI browser test was **not completed** because headless browser navigation is restricted in this execution environment; test the interactive UI on your PC.
