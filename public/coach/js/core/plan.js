/* 料金プランと利用回数（すべて端末内） */
import { CONFIG } from '../config.js';
import { db } from './db.js';
import { verifyLicense } from './license.js';

const monthKey = () => new Date().toISOString().slice(0, 7);

export const plan = {
  current: 'free',
  license: null,

  async load() {
    const lic = await db.kvGet('license');
    this.current = 'free'; this.license = null;
    if (lic?.code) {
      try {
        const p = await verifyLicense(lic.code);
        this.current = p.plan; this.license = { ...p, code: lic.code };
      } catch { /* 期限切れなど → フリーに戻す（データは残る） */ }
    }
    return this.current;
  },
  get info() { return CONFIG.PLANS[this.current]; },
  can(feature) { return !!this.info[feature]; },

  async activate(code) {
    const p = await verifyLicense(code);
    await db.kvSet('license', { code: code.trim(), activatedAt: new Date().toISOString() });
    await this.load();
    return p;
  },
  async deactivate() { await db.kvSet('license', null); await this.load(); },

  async usage() {
    const u = await db.kvGet('usage', {});
    return u.month === monthKey() ? u : { month: monthKey(), swing: 0, cloudAi: 0 };
  },
  async count(kind) {
    const u = await this.usage();
    u[kind] = (u[kind] || 0) + 1;
    await db.kvSet('usage', u);
    return u[kind];
  },
  async remaining(kind) {
    const limit = kind === 'swing' ? this.info.swingPerMonth : this.info.cloudAiPerMonth;
    if (limit === Infinity) return Infinity;
    const u = await this.usage();
    return Math.max(0, limit - (u[kind] || 0));
  },
};
