const ADMIN_PHONE = "0758878297";
const MIN_DEPOSIT = 30000;
const MIN_WITHDRAW = 1000;
const VIP_MILESTONES = [
  { count: 5, reward: 15000 }, { count: 10, reward: 35000 },
  { count: 15, reward: 78000 }, { count: 30, reward: 100000 },
  { count: 35, reward: 240000 }, { count: 40, reward: 500000 }
];
const COMM_RATES = [0.35, 0.03, 0.02];
const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS"
  }
});
const hex = b => Array.from(b).map(x => x.toString(16).padStart(2, "0")).join("");
const unhex = h => Uint8Array.from(h.match(/.{2}/g), x => parseInt(x, 16));
async function hashPw(pw, saltHex = null) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, k, 256);
  return { hash: hex(new Uint8Array(bits)), salt: hex(salt) };
}
const verifyPw = async (pw, h, s) => (await hashPw(pw, s)).hash === h;
const makeRef = p => "F1" + p.slice(-4) + hex(crypto.getRandomValues(new Uint8Array(2))).toUpperCase();
const todayUTC = () => new Date().toISOString().slice(0, 10);

async function getUser(req, env) {
  const a = req.headers.get("Authorization") || "";
  const t = a.startsWith("Bearer ") ? a.slice(7).trim() : "";
  if (!t) return null;
  return env.DB.prepare(
    `SELECT u.id,u.phone,u.referral_code,u.referred_by,u.is_admin,u.balance,u.total_income,u.total_deposit,u.total_withdraw
     FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>datetime('now')`
  ).bind(t).first();
}
async function autoCredit(userId, env) {
  const today = todayUTC();
  const rows = await env.DB.prepare(`SELECT * FROM investments WHERE user_id=? AND status='active'`).bind(userId).all();
  for (const inv of rows.results || []) {
    if (inv.last_credited_date === today || inv.purchased_at.slice(0, 10) === today) continue;
    if (inv.is_locked_maturity === 1) {
      const elapsed = Math.floor((Date.parse(today) - Date.parse(inv.purchased_at.slice(0, 10))) / 86400000);
      if (elapsed >= inv.days) {
        const pay = inv.total_maturity_income || 0;
        await env.DB.batch([
          env.DB.prepare(`UPDATE investments SET status='completed',days_credited=?,last_credited_date=? WHERE id=?`).bind(inv.days, today, inv.id),
          env.DB.prepare(`UPDATE users SET balance=balance+?,total_income=total_income+? WHERE id=?`).bind(pay, pay, userId),
          env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'maturity',?,?)`).bind(userId, pay, `${inv.package_name} maturity`)
        ]);
      }
    } else {
      const nd = inv.days_credited + 1;
      const st = nd >= inv.days ? "completed" : "active";
      await env.DB.batch([
        env.DB.prepare(`UPDATE investments SET days_credited=?,status=?,last_credited_date=? WHERE id=?`).bind(nd, st, today, inv.id),
        env.DB.prepare(`UPDATE users SET balance=balance+?,total_income=total_income+? WHERE id=?`).bind(inv.daily_income, inv.daily_income, userId),
        env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'daily',?,?)`).bind(userId, inv.daily_income, `${inv.package_name} (${nd}/${inv.days})`)
      ]);
    }
  }
}
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (req.method === "OPTIONS") return json({ ok: true });
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      if (path === "/api/auth/register" && req.method === "POST") {
        const { phone, password, ref } = await req.json();
        const p = String(phone || "").trim();
        if (!p || String(password || "").length < 4) return json({ error: "Invalid credentials" }, 400);
        if (await env.DB.prepare(`SELECT id FROM users WHERE phone=?`).bind(p).first()) return json({ error: "Exists" }, 409);
        const { hash, salt } = await hashPw(String(password));
        const code = makeRef(p);
        const inv = ref ? await env.DB.prepare(`SELECT referral_code FROM users WHERE referral_code=?`).bind(String(ref).toUpperCase()).first() : null;
        const r = await env.DB.prepare(`INSERT INTO users (phone,password_hash,password_salt,referral_code,referred_by,is_admin) VALUES (?,?,?,?,?,?)`).bind(p, hash, salt, code, inv?.referral_code || null, p === ADMIN_PHONE ? 1 : 0).run();
        const tok = hex(crypto.getRandomValues(new Uint8Array(32)));
        await env.DB.prepare(`INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,datetime('now','+30 days'))`).bind(tok, r.meta.last_row_id).run();
        return json({ token: tok, user: { id: r.meta.last_row_id, phone: p, referral_code: code, is_admin: p === ADMIN_PHONE ? 1 : 0, balance: 0 } }, 201);
      }
      if (path === "/api/auth/login" && req.method === "POST") {
        const { phone, password } = await req.json();
        const u = await env.DB.prepare(`SELECT * FROM users WHERE phone=?`).bind(String(phone || "").trim()).first();
        if (!u || !(await verifyPw(String(password || ""), u.password_hash, u.password_salt))) return json({ error: "Invalid login" }, 401);
        const tok = hex(crypto.getRandomValues(new Uint8Array(32)));
        await env.DB.prepare(`INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,datetime('now','+30 days'))`).bind(tok, u.id).run();
        await autoCredit(u.id, env);
        return json({ token: tok, user: { id: u.id, phone: u.phone, referral_code: u.referral_code, is_admin: u.is_admin, balance: u.balance } });
      }
      if (path === "/api/packages") return json({ packages: (await env.DB.prepare(`SELECT * FROM packages ORDER BY price ASC`).all()).results || [] });
      if (path === "/api/announcements") return json({ announcements: (await env.DB.prepare(`SELECT * FROM announcements ORDER BY id DESC LIMIT 20`).all()).results || [] });
      const user = await getUser(req, env);
      if (!user) return json({ error: "Unauthorized" }, 401);

      if (path === "/api/me") {
        await autoCredit(user.id, env);
        return json({ user: await env.DB.prepare(`SELECT id,phone,referral_code,referred_by,is_admin,balance,total_income,total_deposit,total_withdraw FROM users WHERE id=?`).bind(user.id).first() });
      }
      if (path === "/api/me/password" && req.method === "POST") {
        const { currentPassword, newPassword } = await req.json();
        const row = await env.DB.prepare(`SELECT password_hash,password_salt FROM users WHERE id=?`).bind(user.id).first();
        if (!(await verifyPw(String(currentPassword || ""), row.password_hash, row.password_salt))) return json({ error: "Wrong password" }, 400);
        const { hash, salt } = await hashPw(String(newPassword || ""));
        await env.DB.prepare(`UPDATE users SET password_hash=?,password_salt=? WHERE id=?`).bind(hash, salt, user.id).run();
        return json({ ok: true });
      }
      if (path === "/api/investments") {
        await autoCredit(user.id, env);
        return json({ investments: (await env.DB.prepare(`SELECT * FROM investments WHERE user_id=? ORDER BY id DESC`).bind(user.id).all()).results || [] });
      }
      if (path === "/api/investments/buy" && req.method === "POST") {
        const { packageId } = await req.json();
        const pkg = await env.DB.prepare(`SELECT * FROM packages WHERE id=?`).bind(packageId).first();
        if (!pkg) return json({ error: "Not found" }, 404);
        if (pkg.limit_per_user) {
          const c = await env.DB.prepare(`SELECT COUNT(*) n FROM investments WHERE user_id=? AND package_id=?`).bind(user.id, pkg.id).first();
          if ((c?.n || 0) >= pkg.limit_per_user) return json({ error: "Limit reached" }, 400);
        }
        const fu = await env.DB.prepare(`SELECT balance,referred_by FROM users WHERE id=?`).bind(user.id).first();
        if (fu.balance < pkg.price) return json({ error: "Insufficient balance" }, 400);
        const ops = [
          env.DB.prepare(`UPDATE users SET balance=balance-? WHERE id=? AND balance>=?`).bind(pkg.price, user.id, pkg.price),
          env.DB.prepare(`INSERT INTO investments (user_id,package_id,package_name,price,daily_income,days,is_locked_maturity,total_maturity_income,last_credited_date) VALUES (?,?,?,?,?,?,?,?,?)`).bind(user.id, pkg.id, pkg.name, pkg.price, pkg.daily_income, pkg.days, pkg.is_locked_maturity, pkg.total_maturity_income, todayUTC()),
          env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'purchase',?,?)`).bind(user.id, -pkg.price, `Bought ${pkg.name}`)
        ];
        let ref = fu.referred_by;
        for (let i = 0; i < 3 && ref; i++) {
          const up = await env.DB.prepare(`SELECT id,referred_by FROM users WHERE referral_code=?`).bind(ref).first();
          if (!up) break;
          const b = Math.floor(pkg.price * COMM_RATES[i]);
          if (b > 0) ops.push(
            env.DB.prepare(`UPDATE users SET balance=balance+?,total_income=total_income+? WHERE id=?`).bind(b, b, up.id),
            env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'referral',?,?)`).bind(up.id, b, `L${i + 1} bonus from ${user.phone}`)
          );
          ref = up.referred_by;
        }
        await env.DB.batch(ops);
        return json({ ok: true });
      }
      if (path === "/api/deposits" && req.method === "GET") return json({ deposits: (await env.DB.prepare(`SELECT * FROM deposits WHERE user_id=? ORDER BY id DESC`).bind(user.id).all()).results || [] });
      if (path === "/api/deposits" && req.method === "POST") {
        const { amount, txRef, senderPhone } = await req.json();
        const a = parseInt(amount, 10);
        if (!a || a < MIN_DEPOSIT) return json({ error: "Min deposit 30,000" }, 400);
        await env.DB.prepare(`INSERT INTO deposits (user_id,amount,tx_ref,sender_phone) VALUES (?,?,?,?)`).bind(user.id, a, txRef || "", senderPhone || user.phone).run();
        return json({ ok: true }, 201);
      }
      if (path === "/api/withdrawals" && req.method === "GET") return json({ withdrawals: (await env.DB.prepare(`SELECT * FROM withdrawals WHERE user_id=? ORDER BY id DESC`).bind(user.id).all()).results || [] });
      if (path === "/api/withdrawals" && req.method === "POST") {
        const { amount, payoutPhone, payoutName } = await req.json();
        const a = parseInt(amount, 10);
        if (!a || a < MIN_WITHDRAW) return json({ error: "Min withdraw 1,000" }, 400);
        const fu = await env.DB.prepare(`SELECT balance FROM users WHERE id=?`).bind(user.id).first();
        if (fu.balance < a) return json({ error: "Insufficient balance" }, 400);
        await env.DB.batch([
          env.DB.prepare(`UPDATE users SET balance=balance-? WHERE id=? AND balance>=?`).bind(a, user.id, a),
          env.DB.prepare(`INSERT INTO withdrawals (user_id,amount,payout_phone,payout_name) VALUES (?,?,?,?)`).bind(user.id, a, payoutPhone || user.phone, payoutName || ""),
          env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'withdraw_request',?,'Withdraw request')`).bind(user.id, -a)
        ]);
        return json({ ok: true }, 201);
      }
      if (path === "/api/income-logs") return json({ logs: (await env.DB.prepare(`SELECT * FROM income_logs WHERE user_id=? ORDER BY id DESC LIMIT 50`).bind(user.id).all()).results || [] });
      if (path === "/api/team") {
        const l1 = (await env.DB.prepare(`SELECT phone,referral_code,created_at FROM users WHERE referred_by=?`).bind(user.referral_code).all()).results || [];
        const cl = (await env.DB.prepare(`SELECT milestone FROM vip_claims WHERE user_id=?`).bind(user.id).all()).results || [];
        return json({ referralCode: user.referral_code, directCount: l1.length, level1: l1, milestones: VIP_MILESTONES, claimed: cl.map(x => x.milestone) });
      }
      if (path === "/api/vip/claim" && req.method === "POST") {
        const { milestone } = await req.json();
        const m = VIP_MILESTONES.find(x => x.count === parseInt(milestone, 10));
        if (!m) return json({ error: "Invalid" }, 400);
        const c = await env.DB.prepare(`SELECT COUNT(*) n FROM users WHERE referred_by=?`).bind(user.referral_code).first();
        if ((c?.n || 0) < m.count) return json({ error: "Not enough invites" }, 400);
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO vip_claims (user_id,milestone,reward_amount) VALUES (?,?,?)`).bind(user.id, m.count, m.reward),
          env.DB.prepare(`UPDATE users SET balance=balance+?,total_income=total_income+? WHERE id=?`).bind(m.reward, m.reward, user.id),
          env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'vip_reward',?,?)`).bind(user.id, m.reward, `VIP ${m.count}`)
        ]);
        return json({ ok: true, reward: m.reward });
      }
      if (path.startsWith("/api/admin/")) {
        if (!user.is_admin) return json({ error: "Forbidden" }, 403);
        if (path === "/api/admin/overview") return json({
          users: (await env.DB.prepare(`SELECT id,phone,balance,total_deposit,total_withdraw,is_admin,created_at FROM users ORDER BY id DESC`).all()).results || [],
          deposits: (await env.DB.prepare(`SELECT d.*,u.phone FROM deposits d JOIN users u ON u.id=d.user_id ORDER BY d.id DESC`).all()).results || [],
          withdrawals: (await env.DB.prepare(`SELECT w.*,u.phone FROM withdrawals w JOIN users u ON u.id=w.user_id ORDER BY w.id DESC`).all()).results || []
        });
        if (path === "/api/admin/deposit/review" && req.method === "POST") {
          const { id, action } = await req.json();
          const d = await env.DB.prepare(`SELECT * FROM deposits WHERE id=? AND status='pending'`).bind(id).first();
          if (!d) return json({ error: "Missing" }, 404);
          if (action === "approve") await env.DB.batch([
            env.DB.prepare(`UPDATE deposits SET status='approved',reviewed_at=datetime('now') WHERE id=?`).bind(id),
            env.DB.prepare(`UPDATE users SET balance=balance+?,total_deposit=total_deposit+? WHERE id=?`).bind(d.amount, d.amount, d.user_id),
            env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'deposit',?,'Deposit approved')`).bind(d.user_id, d.amount)
          ]);
          else await env.DB.prepare(`UPDATE deposits SET status='rejected',reviewed_at=datetime('now') WHERE id=?`).bind(id).run();
          return json({ ok: true });
        }
        if (path === "/api/admin/withdraw/review" && req.method === "POST") {
          const { id, action } = await req.json();
          const w = await env.DB.prepare(`SELECT * FROM withdrawals WHERE id=? AND status='pending'`).bind(id).first();
          if (!w) return json({ error: "Missing" }, 404);
          if (action === "approve") await env.DB.batch([
            env.DB.prepare(`UPDATE withdrawals SET status='approved',reviewed_at=datetime('now') WHERE id=?`).bind(id),
            env.DB.prepare(`UPDATE users SET total_withdraw=total_withdraw+? WHERE id=?`).bind(w.amount, w.user_id)
          ]);
          else await env.DB.batch([
            env.DB.prepare(`UPDATE withdrawals SET status='rejected',reviewed_at=datetime('now') WHERE id=?`).bind(id),
            env.DB.prepare(`UPDATE users SET balance=balance+? WHERE id=?`).bind(w.amount, w.user_id),
            env.DB.prepare(`INSERT INTO income_logs (user_id,type,amount,description) VALUES (?,'refund',?,'Withdraw refunded')`).bind(w.user_id, w.amount)
          ]);
          return json({ ok: true });
        }
        if (path === "/api/admin/announcements" && req.method === "POST") {
          const { title, body } = await req.json();
          await env.DB.prepare(`INSERT INTO announcements (title,body) VALUES (?,?)`).bind(title, body).run();
          return json({ ok: true }, 201);
        }
        if (path.startsWith("/api/admin/announcements/") && req.method === "DELETE") {
          await env.DB.prepare(`DELETE FROM announcements WHERE id=?`).bind(path.split("/").pop()).run();
          return json({ ok: true });
        }
      }
      return json({ error: "Not found" }, 404);
    } catch (e) { return json({ error: e.message }, 500); }
  }
};
