# FOMULAR 1 - Cloudflare Setup

Your app is the same design. It now stores all users and requests on Cloudflare,
so every phone sees the same data.

You need: a free Cloudflare account and Node.js installed (nodejs.org).
Open a terminal inside this folder and run these four commands, in order.

1. Sign in to Cloudflare (opens your browser once):

       npx wrangler login

2. Create the shared database:

       npx wrangler d1 create fomular1

   The output shows a "database_id". Copy it and paste it into wrangler.toml,
   replacing the zeros in: database_id = "00000000-0000-0000-0000-000000000000"

3. Create the tables:

       npx wrangler d1 execute fomular1 --remote --file=schema.sql

4. Publish the app:

       npx wrangler deploy

Wrangler prints your live link, like https://fomular-1.<your-subdomain>.workers.dev
Open it on any phone. Accounts and requests appear for everyone.

Admin login: phone 0758878297 with the admin password set in the app
(register that account first on the live site).

Notes
- Passwords are stored as salted hashes on the server and are never sent to phones.
- To update the app later, change the files and run "npx wrangler deploy" again.
- The data is kept in your Cloudflare D1 database.
