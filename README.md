# Formula One — Cloudflare D1 rebuild

This rebuild removes Firebase entirely. The UI is served by Cloudflare Workers Static Assets and all account data is stored in the `formula` D1 database.

## Deploy from Termux

1. Install dependencies once: `npm install -g wrangler`
2. From this folder, authenticate: `npx wrangler login`
3. Apply the database schema: `npx wrangler d1 migrations apply formula --remote`
4. Deploy: `npx wrangler deploy`

The configured D1 database ID is `6705629c-a0df-4fc8-b42b-c0bc8e6db125`.

## Create the first administrator

Register your own account through the website, then run this command with your exact phone number:

`npx wrangler d1 execute formula --remote --command "UPDATE users SET role='admin' WHERE phone='YOUR_PHONE_NUMBER'"`

Do not put your admin password in source code. Admin privileges are stored server-side in D1.

## API

- `POST /api/register`, `POST /api/login`, `GET /api/me`, `POST /api/logout`
- `POST /api/buy`, `POST /api/deposit`, `POST /api/withdraw`
- `GET /api/admin/queue`, `POST /api/admin/decision`

## Important scope notes

- Deposits are submitted for manual review; this does not integrate a mobile-money payment gateway.
- Withdrawals are requests for an operator to process; approval marks them paid but does not send money automatically.
- This first migration does not yet implement referral commission payouts, VIP rewards, password reset, or legacy Firebase-data import.
- The scheduled daily-income routine is included but must be validated against the actual business rules before real-money use. The existing package income figures may represent investment returns; verify all legal, financial and consumer-protection requirements before accepting funds.
- Existing Firebase data is not imported. Back up and export it before switching production traffic.
# Formula-1
# Formula-1
