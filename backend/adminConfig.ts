import crypto from 'crypto';
import type { Db } from './db.js';
import { generateSecret, verifyTotp } from './twofa.js';
import { sha256hex } from './security.js';

const SYS = { role: 'system' } as const;

interface TwoFa {
  secret: string;
  enabled: boolean;
  lastStep: number;
  backup: string[];
}
interface Cfg {
  twofa?: TwoFa;
  pending?: { secret: string; exp: number };
}

/**
 * The admin's 2-step-login state and the short-lived login challenges. In PostgreSQL (not in memory) so
 * that step 1 and step 2 of a login may be served by different replicas, and so a one-time code used on
 * one replica is refused on every other.
 */
export function createAdminConfig(db: Db) {
  const sha = sha256hex;

  /** Runs `fn` with the config row locked; saves whatever it returns as the new config (if not undefined). */
  async function mutate<T>(fn: (cfg: Cfg) => Promise<{ cfg?: Cfg; out: T }> | { cfg?: Cfg; out: T }): Promise<T> {
    return db.tx(SYS, async (c) => {
      await c.query(`INSERT INTO admin_config (id, data) VALUES (1, '{}') ON CONFLICT (id) DO NOTHING`);
      const r = await c.query('SELECT data FROM admin_config WHERE id = 1 FOR UPDATE');
      const { cfg, out } = await fn((r.rows[0]?.data || {}) as Cfg);
      if (cfg) await c.query('UPDATE admin_config SET data = $1::jsonb WHERE id = 1', [JSON.stringify(cfg)]);
      return out;
    });
  }
  const read = async (): Promise<Cfg> => ((await db.q(SYS, 'SELECT data FROM admin_config WHERE id = 1'))[0]?.data || {}) as Cfg;

  return {
    async enabled() {
      return !!(await read()).twofa?.enabled;
    },
    async status() {
      const t = (await read()).twofa;
      return { enabled: !!t?.enabled, backupLeft: t?.backup.length || 0 };
    },

    /** Accepts an authenticator code or a one-time backup code. A code works exactly once, on any replica. */
    async checkSecondFactor(input: unknown): Promise<boolean> {
      if (typeof input !== 'string') return false;
      const code = input.replace(/[\s-]/g, '').toLowerCase();
      return mutate((cfg) => {
        const tf = cfg.twofa;
        if (!tf || !tf.enabled) return { out: false };
        if (/^\d{6}$/.test(code)) {
          const step = verifyTotp(tf.secret, code, tf.lastStep);
          if (step === null) return { out: false };
          tf.lastStep = step;
          return { cfg, out: true };
        }
        const i = tf.backup.indexOf(sha(code));
        if (i === -1) return { out: false };
        tf.backup.splice(i, 1);
        return { cfg, out: true };
      });
    },

    async beginSetup(): Promise<{ secret: string } | { error: string }> {
      return mutate<{ secret: string } | { error: string }>((cfg) => {
        if (cfg.twofa?.enabled) return { out: { error: '2-step login is already on.' } };
        cfg.pending = { secret: generateSecret(), exp: Date.now() + 10 * 60 * 1000 };
        return { cfg, out: { secret: cfg.pending.secret } };
      });
    },

    async finishSetup(codeInput: unknown): Promise<{ backupCodes: string[] } | { error: string }> {
      const code = typeof codeInput === 'string' ? codeInput.replace(/\s/g, '') : '';
      return mutate<{ backupCodes: string[] } | { error: string }>((cfg) => {
        if (!cfg.pending || cfg.pending.exp < Date.now()) return { out: { error: 'Setup expired. Start again.' } };
        const step = verifyTotp(cfg.pending.secret, code, 0);
        if (step === null) return { out: { error: 'That code is not right. Check the 6 digits in your app.' } };
        const plain = Array.from({ length: 8 }, () => {
          const h = crypto.randomBytes(5).toString('hex');
          return h.slice(0, 5) + '-' + h.slice(5);
        });
        const next: Cfg = { twofa: { secret: cfg.pending.secret, enabled: true, lastStep: step, backup: plain.map((p) => sha(p.replace('-', ''))) } };
        return { cfg: next, out: { backupCodes: plain } };
      });
    },

    async disable(): Promise<void> {
      await mutate(() => ({ cfg: {}, out: undefined }));
    },

    /* ---- login challenge between password and 2FA code ---- */
    async newChallenge(): Promise<string> {
      const token = crypto.randomBytes(24).toString('hex');
      await db.tx(SYS, async (c) => {
        await c.query('DELETE FROM admin_challenges WHERE expires_at < now()');
        await c.query(`INSERT INTO admin_challenges (token_hash, expires_at) VALUES ($1, now() + interval '5 minutes')`, [sha(token)]);
      });
      return token;
    },
    async challengeValid(token: unknown): Promise<boolean> {
      if (typeof token !== 'string') return false;
      return (await db.q(SYS, 'SELECT 1 FROM admin_challenges WHERE token_hash = $1 AND expires_at > now()', [sha(token)])).length > 0;
    },
    /** Counts a wrong code; the challenge is destroyed after 5. */
    async challengeFailed(token: string): Promise<void> {
      await db.tx(SYS, async (c) => {
        const r = await c.query('UPDATE admin_challenges SET fails = fails + 1 WHERE token_hash = $1 RETURNING fails', [sha(token)]);
        if (r.rows[0] && r.rows[0].fails >= 5) await c.query('DELETE FROM admin_challenges WHERE token_hash = $1', [sha(token)]);
      });
    },
    async challengeDone(token: string): Promise<void> {
      await db.q(SYS, 'DELETE FROM admin_challenges WHERE token_hash = $1', [sha(token)]);
    }
  };
}
export type AdminConfig = ReturnType<typeof createAdminConfig>;
