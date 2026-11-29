/* Vertical module: Golf
 * The app shell (core) only uses the "tabs / routes / home cards / summary for AI" that this module returns.
 * To add another industry or sport, create a folder with the same shape and register it in verticals/registry.js.
 */
import { esc, fmtDate, pct } from '../../core/ui.js';
import { swingList, swingNew, swingDetail } from './views-swing.js';
import { roundList, roundEdit, roundDetail } from './views-round.js';
import { planView, practiceForm } from './views-plan.js';
import { roundStats, roundInsights, aggregateRounds } from './round-stats.js';

export default {
  id: 'golf',
  name: 'ゴルフ',
  coachName: 'ゴルフ専属コーチ',
  icon: '⛳',
  tabs: [
    { path: 'swing', label: 'スイング', icon: '🏌️' },
    { path: 'round', label: 'ラウンド', icon: '⛳' },
    { path: 'plan', label: '目標・練習', icon: '🎯' },
  ],
  routes: {
    'swing': (ctx) => swingList(ctx),
    'swing/new': (ctx) => swingNew(ctx),
    'swing/:id': (ctx, id) => swingDetail(ctx, id),
    'round': (ctx) => roundList(ctx),
    'round/new': (ctx) => roundEdit(ctx, null),
    'round/edit/:id': (ctx, id) => roundEdit(ctx, id),
    'round/:id': (ctx, id) => roundDetail(ctx, id),
    'plan': (ctx) => planView(ctx),
  },
  quickActions: [
    { label: 'スイングを解析', href: '#/swing/new', icon: '🎥' },
    { label: 'スコアを入力', href: '#/round/new', icon: '📝' },
    { label: '練習を記録', action: 'practice', icon: '✅' },
  ],
  actions: { practice: (ctx) => practiceForm(ctx) },

  entryView(e) {
    if (e.type === 'swing') return { icon: '🏌️', title: `スイング解析 ${e.analysis?.score ?? ''}点`, sub: e.report?.issues?.[0]?.title || '大きな課題なし', href: `#/swing/${e.id}` };
    if (e.type === 'round') { const s = roundStats(e); return { icon: '⛳', title: `${e.course || 'ラウンド'} ${s.score}`, sub: `パット${s.putts}・FW ${pct(s.fwPct)}・パーオン ${pct(s.girPct)}${e.status === 'draft' ? '（入力途中）' : ''}`, href: e.status === 'draft' ? `#/round/edit/${e.id}` : `#/round/${e.id}` }; }
    if (e.type === 'practice') return { icon: '✅', title: `練習 ${e.minutes}分（${e.place || ''}）`, sub: e.text || '' };
    return null;
  },

  /** Home screen "Current issues" */
  async currentIssues(ctx) {
    const out = [];
    const swing = (await ctx.db.list({ type: 'swing', vertical: 'golf' }))[0];
    if (swing?.report?.issues?.length) {
      swing.report.issues.slice(0, 2).forEach((i) => out.push({ kind: 'スイング', title: i.title, sub: i.fix, href: `#/swing/${swing.id}` }));
    }
    const rounds = (await ctx.db.list({ type: 'round', vertical: 'golf' })).filter((r) => r.status !== 'draft');
    if (rounds.length) {
      const goal = await ctx.getGoal();
      const ins = roundInsights(roundStats(rounds[0]), { target: goal?.target });
      const w = ins.weaknesses[0];
      if (w) out.push({ kind: 'ラウンド', title: `${w.catLabel}（約${w.gain.toFixed(1)}打縮む）`, sub: `${w.label} を改善`, href: `#/round/${rounds[0].id}` });
    }
    return out;
  },

  async homeStats(ctx) {
    const rounds = (await ctx.db.list({ type: 'round', vertical: 'golf' })).filter((r) => r.status !== 'draft');
    const agg = aggregateRounds(rounds.slice(0, 5));
    const swings = await ctx.db.list({ type: 'swing', vertical: 'golf' });
    return [
      { label: '平均スコア', value: agg ? agg.avgScore.toFixed(1) : '—' },
      { label: 'ベスト', value: agg ? agg.best : '—' },
      { label: 'スイング', value: swings[0]?.analysis?.score ?? '—', suffix: swings[0] ? '点' : '' },
      { label: 'パット', value: agg ? agg.putts.toFixed(1) : '—' },
    ];
  },

  /** Summary of past records passed to the AI */
  async roundSummary(ctx) {
    const rounds = (await ctx.db.list({ type: 'round', vertical: 'golf' })).filter((r) => r.status !== 'draft').slice(0, 5);
    const agg = aggregateRounds(rounds);
    if (!agg) return null;
    return `直近${agg.rounds}R平均 ${agg.avgScore.toFixed(1)} / FW ${pct(agg.fwPct)} / パーオン ${pct(agg.girPct)} / パット ${agg.putts.toFixed(1)} / 3パット ${agg.three.toFixed(1)} / OB・罰打 ${agg.pens.toFixed(1)} / 失点内訳(18H) ${Object.entries(agg.lost).map(([k, v]) => `${k}:${v?.toFixed(1)}`).join(' ')}`;
  },
  async swingSummary(ctx) {
    const s = (await ctx.db.list({ type: 'swing', vertical: 'golf' }))[0];
    if (!s) return null;
    return `${s.date} 総合${s.analysis.score}点 / 課題: ${s.report.issues.map((i) => i.title).join('、') || 'なし'} / ${s.analysis.metrics.filter((m) => m.status !== 'na').map((m) => `${m.label}=${m.display}`).join(' / ')}`;
  },
  async consultContext(ctx) {
    const parts = [];
    parts.push(`プロフィール: ${JSON.stringify(ctx.profile)}`);
    const g = await ctx.getGoal(); if (g) parts.push(`目標: ${JSON.stringify(g)}`);
    const sw = await this.swingSummary(ctx); if (sw) parts.push(`最新スイング: ${sw}`);
    const rs = await this.roundSummary(ctx); if (rs) parts.push(`ラウンド: ${rs}`);
    const pr = (await ctx.db.list({ type: 'practice', vertical: 'golf' })).slice(0, 5);
    if (pr.length) parts.push(`最近の練習: ${pr.map((p) => `${p.date} ${p.minutes}分 ${p.text || ''}`).join(' / ')}`);
    const notes = (await ctx.db.list({ type: 'note', vertical: 'golf' })).filter((n) => !n.auto).slice(0, 5);
    if (notes.length) parts.push(`メモ: ${notes.map((n) => `${n.date} ${n.title || ''} ${n.text || ''}`).join(' / ')}`);
    return parts.join('\n');
  },
  goalKey: 'golf:goal',
  profileFields: [
    { key: 'heightCm', label: '身長（cm）', type: 'number', placeholder: '170', hint: 'スイングの距離・スピードの換算に使います' },
    { key: 'handed', label: '利き', type: 'select', options: [['R', '右打ち'], ['L', '左打ち']] },
    { key: 'avgScore', label: '現在の平均スコア', type: 'number', placeholder: '100' },
    { key: 'years', label: 'ゴルフ歴（年）', type: 'number', placeholder: '3' },
    { key: 'roundsPerMonth', label: '月のラウンド数', type: 'number', placeholder: '1' },
    { key: 'concern', label: '一番の悩み', type: 'text', placeholder: '例：スライスが止まらない' },
  ],
};

export { esc, fmtDate };
