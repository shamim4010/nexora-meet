# Deployment Guide

## Frontend (Vercel)
1. Import the GitHub repo. Root directory: repository root.
2. Environment variables:
   - `NEXT_PUBLIC_API_URL` = your backend URL (e.g. https://nexora-server.onrender.com)
   - `NEXT_PUBLIC_SOCKET_URL` = same backend URL
3. Deploy. Every push to `main` redeploys.

## Backend (Render free tier works)
1. New Web Service from the same repo. Root directory: `server`.
2. Build command: `npm install` — Start command: `npm start`.
3. Environment variables:
   - `JWT_SECRET` = long random value (32+ characters, required)
   - `CLIENT_URL` = your frontend URL (for CORS)
   - `CREDENTIALS_KEY` = 64 hex chars (required from Phase 2 for API-key encryption)
4. Note: free instances spin down when idle; the first request after idle can take ~50s.

## Database
- Local/free runs use SQLite at `server/data/nexora.db` (auto-created, auto-seeded on boot).
- Production: provision PostgreSQL, run the Prisma schema in `server/prisma/schema.prisma`,
  and port the data layer (table and column names are identical by design).

## Security checklist before real use
- Strong `JWT_SECRET` and `CREDENTIALS_KEY`, stored only in the host's env settings.
- HTTPS everywhere (Vercel/Render provide it by default).
- Create the Owner account immediately after first deploy — setup stays open until the
  first Owner exists.
