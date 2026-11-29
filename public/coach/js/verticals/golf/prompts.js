/* Prompts and output formats for the AI coach (Claude) */

const SYS_BASE = `あなたは「AI MY COACH」のゴルフ専属コーチです。利用者専用の伴走型コーチとして、日本語で、具体的に、前向きに指導します。
原則:
- 数値はスマホ1台の2D動画からの推定値で誤差があります。断定しすぎず、確度（conf: high/mid/low）が低い数値は「目安」として扱ってください。
- 「何を」「どう変えれば」「どんなショットになり」「どんな結果（飛距離・方向・スコア）が見込めるか」「どれくらいの期間・頻度で練習すればよいか」を必ずセットで示します。
- 課題は多くても3つに絞り、優先順位をつけます。一度に直すのは1つが基本です。
- 練習ドリルは、自宅でできるもの・練習場でできるものを明記し、回数や時間を数字で示します。
- 過去の記録があれば、前回からの変化（良くなった点・残っている課題）に触れます。
- けがの痛みがある場合などは医療機関への相談を勧めます。`;

const drillSchema = {
  type: 'object', additionalProperties: false, required: ['name', 'how', 'volume', 'where'],
  properties: { name: { type: 'string' }, how: { type: 'string' }, volume: { type: 'string' }, where: { type: 'string' } },
};
const planSchema = {
  type: 'object', additionalProperties: false, required: ['weeks', 'sessionsPerWeek', 'minutesPerSession', 'menu'],
  properties: {
    weeks: { type: 'integer' }, sessionsPerWeek: { type: 'integer' }, minutesPerSession: { type: 'integer' },
    menu: { type: 'array', items: { type: 'string' } },
  },
};

export const SWING_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['summary', 'strengths', 'issues', 'visualNotes', 'practicePlan', 'expectedOutcome', 'nextCheck', 'message'],
  properties: {
    summary: { type: 'string', description: '全体の診断を2〜3文で' },
    strengths: { type: 'array', items: { type: 'string' } },
    issues: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['priority', 'title', 'cause', 'effect', 'fix', 'expected', 'drills', 'weeks'],
        properties: {
          priority: { type: 'integer' }, title: { type: 'string' }, cause: { type: 'string' }, effect: { type: 'string' },
          fix: { type: 'string' }, expected: { type: 'string' }, drills: { type: 'array', items: drillSchema }, weeks: { type: 'integer' },
        },
      },
    },
    visualNotes: { type: 'string', description: '静止画から読み取れたこと（グリップ・フェースの向き・トップの形など）。画像がなければ空文字' },
    practicePlan: planSchema,
    expectedOutcome: { type: 'string' },
    nextCheck: { type: 'string', description: '次に撮影して確認すべきポイント' },
    message: { type: 'string', description: '励ましの一言' },
  },
};

export function swingPrompt({ analysis, report, profile, history, goal, roundSummary, hasImages }) {
  const metrics = analysis.metrics.map((m) => ({ key: m.key, label: m.label, value: m.display, ideal: m.ideal, status: m.status, conf: m.conf, detail: m.detail }));
  const text = `# スイング解析データ
撮影方向: ${analysis.view === 'dtl' ? '後方（飛球線後方）' : '正面'} / クラブ: ${analysis.club} / 利き: ${analysis.handed === 'R' ? '右打ち' : '左打ち'} / 動画 ${analysis.fps}fps
総合スコア(端末内計算): ${analysis.score}/100
計測値:
${JSON.stringify(metrics, null, 1)}
注意事項: ${analysis.warnings.join(' / ') || 'なし'}

# 端末内コーチの下書き（参考）
${report.issues.map((i, n) => `${n + 1}. ${i.title}`).join('\n') || '大きな課題なし'}

# 利用者プロフィール
${JSON.stringify(profile || {})}

# 目標
${goal ? JSON.stringify(goal) : '未設定'}

# 過去のスイング記録（新しい順・最大5件）
${history?.length ? history.map((h) => `${h.date}: 総合${h.score} / 課題: ${h.issues.join('、') || 'なし'}`).join('\n') : 'なし（初回）'}

# 直近のラウンド傾向
${roundSummary || 'データなし'}

${hasImages ? '添付画像は順に「アドレス」「トップ」「インパクト」「フィニッシュ」の静止画です。数値では分からない点（グリップ、フェースの向き、トップでの手首の形、構え）も見てください。' : ''}
この人専用のコーチとして、レッスン1回分に相当する具体的なアドバイスをください。`;
  return { system: SYS_BASE, text };
}

export const ROUND_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'weaknesses', 'strategy', 'practicePlan', 'message'],
  properties: {
    summary: { type: 'string' },
    weaknesses: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['area', 'evidence', 'fix', 'practice', 'strokesSaved'],
        properties: { area: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' }, practice: { type: 'string' }, strokesSaved: { type: 'number' } },
      },
    },
    strategy: { type: 'array', items: { type: 'string' }, description: '次のラウンドで実行するコースマネジメント' },
    practicePlan: planSchema,
    message: { type: 'string' },
  },
};

export function roundPrompt({ round, stats, insights, profile, goal, swingSummary, aggregate }) {
  const holes = stats.holes.map((h) => `${h.no}H par${h.par} ${h.strokes}打 ${h.putts}パット ティー:${h.tee || '-'} ${h.gir ? 'パーオン' : ''}`).join('\n');
  const text = `# ラウンド
${round.course || 'コース名なし'} / ${round.date} / ${stats.n}ホール / スコア ${stats.score}（${stats.toPar >= 0 ? '+' : ''}${stats.toPar}）
FWキープ ${fmt(stats.fwPct)} / パーオン ${fmt(stats.girPct)} / パット ${stats.putts}（3パット${stats.three}回） / リカバリー ${fmt(stats.scrPct)} / バンカーセーブ ${fmt(stats.sandPct)} / OB・ペナルティ ${stats.pens}打
失った打数の内訳(推定): ${JSON.stringify(stats.lost)}
ホール別:
${holes}

# 端末内の分析
${insights.notes.join('\n')}
伸びしろ（目標 ${insights.goal} の平均値との差）: ${insights.gaps.map((g) => `${g.label} 現在${g.fmt === 'pct' ? fmt(g.cur) : g.cur.toFixed(1)} → 目安${g.fmt === 'pct' ? fmt(g.tgt) : g.tgt.toFixed(1)}（約${g.gain.toFixed(1)}打）`).join(' / ')}

# 過去ラウンドの平均
${aggregate ? JSON.stringify(aggregate) : 'なし'}

# スイングの課題（最新の解析）
${swingSummary || 'データなし'}

# プロフィール・目標
${JSON.stringify(profile || {})} / ${goal ? JSON.stringify(goal) : '目標未設定'}

どこでスコアを崩しているかを明確にし、次のラウンドまでの練習と、ラウンド中の具体的な戦略を教えてください。`;
  return { system: SYS_BASE, text };
}

export const SCORECARD_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['course', 'date', 'holes'],
  properties: {
    course: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD。不明なら空文字' },
    holes: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['no', 'par', 'strokes', 'putts'],
        properties: { no: { type: 'integer' }, par: { type: 'integer' }, strokes: { type: 'integer', description: '不明なら0' }, putts: { type: 'integer', description: '不明なら0' } },
      },
    },
  },
};
export const SCORECARD_PROMPT = {
  system: 'あなたはゴルフのスコアカードを正確に読み取るアシスタントです。読み取れない値は推測せず0にしてください。',
  text: 'この画像のスコアカードから、本人（1行目、または記入が最も多い行）の各ホールのパー・打数・パット数を読み取ってください。パット数が別に書かれていない場合は0にしてください。',
};

export const CONSULT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['answer', 'actions'],
  properties: { answer: { type: 'string' }, actions: { type: 'array', items: { type: 'string' }, description: '今日から実行すること（最大3つ）' } },
};
export function consultPrompt({ question, context }) {
  return { system: SYS_BASE, text: `# これまでの記録（要約）\n${context}\n\n# 相談内容\n${question}` };
}

function fmt(v) { return v == null ? '—' : `${Math.round(v * 100)}%`; }
