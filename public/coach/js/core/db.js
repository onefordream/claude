/* 端末内データベース（IndexedDB）
 *  entries : 記録ノートのすべての記録（swing / round / practice / note …）。vertical で業種を区別
 *  media   : 動画などの大きいデータ（任意保存）
 *  kv      : 設定・プロフィール・目標・利用回数など
 * 運営側のサーバーには一切送らない。バックアップは JSON の書き出し／読み込みで行う。
 */
const DB_NAME = 'aimycoach';
const DB_VER = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entries')) {
        const s = db.createObjectStore('entries', { keyPath: 'id' });
        s.createIndex('type', 'type');
        s.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const db = {
  async put(entry) {
    const e = { ...entry };
    e.id ||= uid();
    e.createdAt ||= new Date().toISOString();
    e.updatedAt = new Date().toISOString();
    e.date ||= e.createdAt.slice(0, 10);
    await tx('entries', 'readwrite', (s) => s.put(e));
    return e;
  },
  get: (id) => tx('entries', 'readonly', (s) => reqP(s.get(id))),
  del: (id) => tx('entries', 'readwrite', (s) => s.delete(id)),
  async list({ type, vertical } = {}) {
    const all = await tx('entries', 'readonly', (s) => reqP(type ? s.index('type').getAll(type) : s.getAll()));
    return all
      .filter((e) => !vertical || e.vertical === vertical)
      .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  },

  kvGet: (k, dflt = null) => tx('kv', 'readonly', (s) => reqP(s.get(k))).then((v) => (v === undefined ? dflt : v)),
  kvSet: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)),

  mediaPut: (id, blob) => tx('media', 'readwrite', (s) => s.put({ id, blob })),
  mediaGet: (id) => tx('media', 'readonly', (s) => reqP(s.get(id))).then((r) => r?.blob || null),
  mediaDel: (id) => tx('media', 'readwrite', (s) => s.delete(id)),

  async exportAll() {
    const entries = await tx('entries', 'readonly', (s) => reqP(s.getAll()));
    const keys = await tx('kv', 'readonly', (s) => reqP(s.getAllKeys()));
    const kv = {};
    for (const k of keys) if (k !== 'aiKey') kv[k] = await db.kvGet(k); // APIキーは書き出さない
    return { app: 'aimycoach', format: 1, exportedAt: new Date().toISOString(), entries, kv };
  },
  async importAll(data, { merge = true } = {}) {
    if (data?.app !== 'aimycoach') throw new Error('AI MY COACH のバックアップファイルではありません');
    if (!merge) await db.wipe({ keepKey: true });
    for (const e of data.entries || []) await tx('entries', 'readwrite', (s) => s.put(e));
    for (const [k, v] of Object.entries(data.kv || {})) await db.kvSet(k, v);
  },
  async wipe({ keepKey = false } = {}) {
    const key = keepKey ? await db.kvGet('aiKey') : null;
    await tx('entries', 'readwrite', (s) => s.clear());
    await tx('media', 'readwrite', (s) => s.clear());
    await tx('kv', 'readwrite', (s) => s.clear());
    if (key) await db.kvSet('aiKey', key);
  },
  async estimate() {
    try { return await navigator.storage?.estimate?.(); } catch { return null; }
  },
  async persist() {
    try { return await navigator.storage?.persist?.(); } catch { return false; }
  },
};
