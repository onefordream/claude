/* Swing analysis — computes golf-specific metrics from the skeleton time series
 *
 * Analyzes 2D video from one smartphone, so every value is an "estimate". Accuracy depends on camera position and frame rate.
 *  - Down-the-line (DTL / behind): posture, early extension, swing path (hand path), vertical head movement, knee
 *  - Face-on (front): weight shift, hip and head sway, shoulder and hip turn (rotation difference)
 * Face angle, launch angle, and ball speed are not visible in the video, so they are evaluated from the ball flight you enter (or launch monitor values).
 */
import { LM } from './pose.js';

const deg = (r) => (r * 180) / Math.PI;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2];
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export const CLUBS = {
  driver: { label: 'ドライバー', ratio: 4.6, launch: [11, 16], carryK: 5.2 },
  wood: { label: 'フェアウェイウッド', ratio: 4.4, launch: [10, 15], carryK: 4.7 },
  ut: { label: 'ユーティリティ', ratio: 4.2, launch: [12, 17], carryK: 4.3 },
  iron: { label: 'アイアン（5〜7I）', ratio: 4.0, launch: [14, 20], carryK: 3.9 },
  short: { label: 'ショートアイアン（8〜9I）', ratio: 3.9, launch: [18, 24], carryK: 3.5 },
  wedge: { label: 'ウェッジ', ratio: 3.7, launch: [24, 34], carryK: 2.9 },
};

export const SHAPES = {
  straight: { label: 'ストレート', face: 0, curve: 0 },
  draw: { label: 'ドロー', face: -1, curve: -1 },
  fade: { label: 'フェード', face: 1, curve: 1 },
  hook: { label: 'フック（大きく左へ曲がる）', face: -2, curve: -2 },
  slice: { label: 'スライス（大きく右へ曲がる）', face: 2, curve: 2 },
  push: { label: 'プッシュ（右へ真っすぐ）', face: 2, curve: 0 },
  pull: { label: 'プル（左へ真っすぐ）', face: -2, curve: 0 },
  pushslice: { label: 'プッシュスライス', face: 2, curve: 2 },
  pullhook: { label: 'チーピン（引っかけフック）', face: -2, curve: -2 },
};
// The above is for right-handed golfers. For left-handed golfers, left and right are flipped automatically (direction words are swapped in the UI)

/* ---------- Pre-processing: interpolation and smoothing ---------- */
function prepare(pose) {
  const W = pose.width || 1, H = pose.height || 1;
  const n = pose.frames.length;
  const raw = pose.frames.map((f) => (f.lm ? f.lm.map((p) => [p[0] * W, p[1] * H, p[2] * W, p[3]]) : null));
  // Linear interpolation for missing frames
  for (let i = 0; i < n; i++) {
    if (raw[i]) continue;
    let a = i - 1; while (a >= 0 && !raw[a]) a--;
    let b = i + 1; while (b < n && !raw[b]) b++;
    if (a < 0 && b >= n) continue;
    if (a < 0) raw[i] = raw[b]; else if (b >= n) raw[i] = raw[a];
    else { const k = (i - a) / (b - a); raw[i] = raw[a].map((p, j) => p.map((v, c) => v + (raw[b][j][c] - v) * k)); }
  }
  // Moving average (3 frames)
  const sm = raw.map((fr, i) => {
    if (!fr) return null;
    const win = [raw[i - 1], fr, raw[i + 1]].filter(Boolean);
    return fr.map((_, j) => [0, 1, 2, 3].map((c) => avg(win.map((w) => w[j][c]))));
  });
  return { W, H, n, f: sm, dt: 1 / pose.fps, times: pose.frames.map((f) => f.t) };
}

/* ---------- Scoring: 100 in the ideal range, 50-75 in the caution range, lower beyond that ---------- */
function band(v, [gl, gh], [wl, wh]) {
  if (v == null || Number.isNaN(v)) return { score: null, status: 'na' };
  if (v >= gl && v <= gh) return { score: 100 - 10 * Math.min(Math.abs(v - (gl + gh) / 2) / ((gh - gl) / 2 || 1), 1), status: 'good' };
  if (v >= wl && v <= wh) {
    const edge = v < gl ? (gl - v) / (gl - wl || 1) : (v - gh) / (wh - gh || 1);
    return { score: 75 - 25 * edge, status: 'warn' };
  }
  const over = v < wl ? (wl - v) / ((gh - gl) || 1) : (v - wh) / ((gh - gl) || 1);
  return { score: Math.max(5, 45 - 40 * Math.min(over, 1)), status: 'bad' };
}

/* ---------- Main ---------- */
export function analyzeSwing(pose, { view = 'dtl', club = 'driver', handed = 'R', heightCm = 170, ballFlight = null } = {}) {
  const P = prepare(pose);
  const warnings = [];
  const valid = pose.frames.filter((f) => f.lm).length;
  if (valid < 15) throw new Error('人物の骨格を検出できませんでした。全身が映る位置から撮影してください');
  if (valid / pose.frames.length < 0.7) warnings.push('骨格を検出できないコマが多く、精度が下がっています（明るさ・服の色・全身が映っているかを確認）');

  const lead = handed === 'R' ? { sh: LM.lSh, hip: LM.lHip, wr: LM.lWr, an: LM.lAn, kn: LM.lKn } : { sh: LM.rSh, hip: LM.rHip, wr: LM.rWr, an: LM.rAn, kn: LM.rKn };
  const trail = handed === 'R' ? { sh: LM.rSh, hip: LM.rHip, wr: LM.rWr, an: LM.rAn, kn: LM.rKn } : { sh: LM.lSh, hip: LM.lHip, wr: LM.lWr, an: LM.lAn, kn: LM.lKn };
  const g = (i, j) => P.f[i]?.[j] || [NaN, NaN, NaN, 0];
  const hands = (i) => mid(g(i, LM.lWr), g(i, LM.rWr));
  const hipMid = (i) => mid(g(i, LM.lHip), g(i, LM.rHip));
  const shMid = (i) => mid(g(i, LM.lSh), g(i, LM.rSh));
  const ankleMid = (i) => mid(g(i, LM.lAn), g(i, LM.rAn));

  /* --- Hand speed --- */
  const n = P.n;
  const v = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (!P.f[i - 1] || !P.f[i + 1]) continue;
    v[i] = dist(hands(i + 1), hands(i - 1)) / (2 * P.dt);
  }
  let peak = 2;
  for (let i = 2; i < n - 2; i++) if (v[i] > v[peak]) peak = i;
  const vPeak = v[peak];
  if (!vPeak) throw new Error('スイングの動きを検出できませんでした');

  /* --- Phase detection --- */
  const sec = (s) => Math.max(1, Math.round(s / P.dt));
  let top = peak;
  for (let i = Math.max(0, peak - sec(1.6)); i < peak; i++) if (hands(i)[1] < hands(top)[1]) top = i;
  let address = 0;
  for (let i = top - 1; i >= 2; i--) {
    if (v[i] < vPeak * 0.1 && v[i - 1] < vPeak * 0.1 && v[i - 2] < vPeak * 0.1) { address = i; break; }
  }
  const bodyPx = dist(g(address, LM.nose), ankleMid(address)) || P.H * 0.6;
  const addrHandsY = hands(address)[1];
  let impact = -1;
  const impEnd = Math.min(n - 1, peak + sec(0.25));
  for (let i = top + 1; i <= impEnd; i++) if (hands(i)[1] >= addrHandsY - bodyPx * 0.03) { impact = i; break; }
  if (impact < 0) { impact = top + 1; for (let i = top + 1; i <= impEnd; i++) if (hands(i)[1] > hands(impact)[1]) impact = i; }
  let finish = n - 1;
  for (let i = impact + sec(0.2); i < n - 2; i++) {
    if (v[i] < vPeak * 0.12 && v[i + 1] < vPeak * 0.12 && v[i + 2] < vPeak * 0.12) { finish = i; break; }
  }
  const lift = hands(address)[1] - hands(top)[1];
  if (lift < bodyPx * 0.25) throw new Error('スイングの動きを検出できませんでした。クラブを振っている場面（アドレス〜フィニッシュ）が入るように範囲を選んでください');
  const tb = (top - address) * P.dt, td = (impact - top) * P.dt;
  if (top <= address || impact <= top) throw new Error('アドレス〜トップ〜インパクトを判別できませんでした。スイングの前後1秒以上を含めて撮影してください');
  if (td < 0.12 || td > 0.7 || tb < 0.35 || tb > 2.2) warnings.push('スイングの区切りの判定に自信がありません（素振りや複数回のスイングが入っていないか確認）');
  if (pose.fps < 50) warnings.push('30fps の動画のため、スピードは低めに出ます。60fps 以上での撮影がおすすめです');

  /* --- Scale (px → cm) --- */
  const pxPerM = bodyPx / ((heightCm / 100) * 0.82);
  const cm = (px) => (px / pxPerM) * 100;

  /* --- Directions --- */
  const targetDir = Math.sign(g(address, lead.an)[0] - g(address, trail.an)[0]) || 1; // Target direction (front view)
  const ballDir = Math.sign(hands(address)[0] - hipMid(address)[0]) || 1;              // Ball direction (behind view)

  const M = [];
  const add = (m) => { M.push({ conf: 'mid', ...m }); };

  /* --- Tempo (both views) --- */
  const tempo = tb / td;
  add({ key: 'tempo', group: 'rhythm', label: 'テンポ（バックスイング：ダウンスイング）', value: tempo, display: `${tempo.toFixed(1)} : 1`,
    ideal: '3 : 1 前後（2.6〜3.4）', detail: `バックスイング ${tb.toFixed(2)}秒 / ダウンスイング ${td.toFixed(2)}秒`, ...band(tempo, [2.6, 3.4], [2.2, 3.9]) });
  add({ key: 'swingTime', group: 'rhythm', label: 'スイング時間（始動〜インパクト）', value: tb + td, display: `${(tb + td).toFixed(2)} 秒`,
    ideal: '0.9〜1.3 秒', ...band(tb + td, [0.85, 1.35], [0.7, 1.7]) });

  /* --- Rotation --- */
  const rotZ = (i, a, b) => deg(Math.atan2(g(i, a)[2] - g(i, b)[2], g(i, a)[0] - g(i, b)[0]));
  const unwrap = (d) => ((d + 540) % 360) - 180;
  function rotation(i, a, b) {
    if (view === 'face') {
      const w0 = Math.abs(g(address, a)[0] - g(address, b)[0]);
      const w = Math.abs(g(i, a)[0] - g(i, b)[0]);
      return deg(Math.acos(Math.max(0, Math.min(1, w / (w0 || 1)))));
    }
    return Math.abs(unwrap(rotZ(i, a, b) - rotZ(address, a, b)));
  }
  const shTurn = rotation(top, LM.lSh, LM.rSh);
  const hipTurn = rotation(top, LM.lHip, LM.rHip);
  const xf = shTurn - hipTurn;
  const rotConf = view === 'face' ? 'mid' : 'low';
  add({ key: 'shoulderTurn', group: 'rotation', label: '肩の回転（トップ）', value: shTurn, display: `${Math.round(shTurn)}°`, ideal: '80〜95°', conf: rotConf, ...band(shTurn, [80, 95], [65, 105]) });
  add({ key: 'hipTurn', group: 'rotation', label: '腰の回転（トップ）', value: hipTurn, display: `${Math.round(hipTurn)}°`, ideal: '35〜50°', conf: rotConf, ...band(hipTurn, [35, 50], [25, 60]) });
  add({ key: 'xFactor', group: 'rotation', label: '捻転差（肩と腰の回転差）', value: xf, display: `${Math.round(xf)}°`, ideal: '35〜55°', conf: rotConf, ...band(xf, [35, 55], [25, 62]) });

  /* --- Kinematic sequence (order of hips → shoulders → hands) --- */
  const angSpeed = (a, b) => {
    const s = [];
    for (let i = top + 1; i <= Math.min(n - 2, impact + 2); i++) s.push({ i, w: Math.abs(rotation(i + 1, a, b) - rotation(i - 1, a, b)) / (2 * P.dt) });
    return s.reduce((m, x) => (x.w > m.w ? x : m), { i: top, w: 0 }).i;
  };
  const pkHip = angSpeed(LM.lHip, LM.rHip), pkSh = angSpeed(LM.lSh, LM.rSh);
  const seqOk = pkHip <= pkSh && pkSh <= peak + 1;
  const seqScore = seqOk ? 90 : pkHip <= peak ? 60 : 35;
  add({ key: 'sequence', group: 'speed', label: '切り返しの順番（腰→肩→腕）', value: seqOk ? 1 : 0,
    display: seqOk ? '下半身から正しく連動' : (pkSh < pkHip ? '上半身が先に回っている' : '腕が先行している'),
    ideal: '腰 → 肩 → 腕・手 の順に加速', conf: 'low', score: seqScore, status: seqScore >= 75 ? 'good' : seqScore >= 50 ? 'warn' : 'bad' });

  /* --- Speed buildup (timing of peak hand speed) --- */
  const timing = (peak - top) / (impact - top || 1);
  add({ key: 'speedTiming', group: 'speed', label: 'スピードの乗せ方（加速のピーク位置）', value: timing, display: `ダウンの ${Math.round(timing * 100)}% 地点`,
    ideal: 'ダウンスイングの 60〜90% 地点で最大（後半に加速）', ...band(timing, [0.6, 0.92], [0.45, 1.0]) });

  /* --- Speed (estimate) --- */
  const handMs = vPeak / pxPerM;
  const C = CLUBS[club] || CLUBS.driver;
  let headSpeed = handMs * C.ratio, hsSource = '推定';
  if (ballFlight?.monitor?.headSpeed) { headSpeed = +ballFlight.monitor.headSpeed; hsSource = '計測器'; }
  add({ key: 'headSpeed', group: 'speed', label: `ヘッドスピード（${hsSource}）`, value: headSpeed, display: `${headSpeed.toFixed(1)} m/s`,
    detail: `手元の最大速度 ${handMs.toFixed(1)} m/s から換算`, ideal: club === 'driver' ? '一般男性 40 m/s 前後 / 女性 33 m/s 前後' : '—', info: true, conf: hsSource === '計測器' ? 'high' : 'low', score: null, status: 'na' });
  const carry = headSpeed * C.carryK;
  add({ key: 'carry', group: 'speed', label: '推定キャリー（芯で当たった場合）', value: carry, display: `${Math.round(carry / 0.9144)} ヤード`, info: true, conf: 'low', score: null, status: 'na', ideal: '—' });

  /* --- Hand path (shape of the path) --- */
  const handsTrail = [];
  for (let i = address; i <= finish; i++) { const h = hands(i); handsTrail.push([h[0] / P.W, h[1] / P.H]); }
  let plane = null;
  if (view === 'dtl') {
    const levels = [0.15, 0.3, 0.45, 0.6];
    const yA = hands(address)[1], yT = hands(top)[1];
    const crossX = (from, to, y) => {
      const s = Math.sign(to - from);
      for (let i = from; i !== to; i += s) {
        const y1 = hands(i)[1], y2 = hands(i + s)[1];
        if ((y1 - y) * (y2 - y) <= 0 && y1 !== y2) { const k = (y - y1) / (y2 - y1); return hands(i)[0] + (hands(i + s)[0] - hands(i)[0]) * k; }
      }
      return null;
    };
    const diffs = levels.map((f) => {
      const y = yA + f * (yT - yA);
      const xb = crossX(address, top, y), xd = crossX(top, impact, y);
      return xb == null || xd == null ? null : cm((xd - xb) * ballDir);
    }).filter((d) => d != null);
    const path = avg(diffs);
    add({ key: 'handPath', group: 'path', label: 'スイング軌道（切り返し後の手元の通り道）', value: path,
      display: path == null ? '—' : path > 3 ? `外側から ${Math.round(path)}cm（アウトサイドイン傾向）` : path < -12 ? `内側すぎ ${Math.round(-path)}cm（インサイドアウト過多）` : `適正（${path >= 0 ? '+' : ''}${Math.round(path)}cm）`,
      ideal: 'バックスイングより少し内側（−10〜+2cm）', ...band(path, [-10, 2], [-16, 6]) });
    const sh = shMid(address), hd = hands(address);
    plane = [[hd[0] / P.W, hd[1] / P.H], [(hd[0] + (sh[0] - hd[0]) * 1.6) / P.W, (hd[1] + (sh[1] - hd[1]) * 1.6) / P.H]];

    /* --- Spine angle and posture retention --- */
    const spine = (i) => { const a = hipMid(i), b = shMid(i); return deg(Math.atan2(Math.abs(b[0] - a[0]), a[1] - b[1])); };
    const sA = spine(address), sI = spine(impact), sT = spine(top);
    add({ key: 'spineAngle', group: 'posture', label: '前傾角度（アドレス）', value: sA, display: `${Math.round(sA)}°`, ideal: '30〜45°', ...band(sA, [30, 45], [24, 52]) });
    const keep = Math.max(Math.abs(sI - sA), Math.abs(sT - sA) * 0.7);
    add({ key: 'postureKeep', group: 'posture', label: '前傾角度のキープ（ズレ）', value: keep, display: `${sI < sA ? '起き上がり' : '深くなる'} ${Math.round(Math.abs(sI - sA))}°`,
      detail: `アドレス ${Math.round(sA)}° → トップ ${Math.round(sT)}° → インパクト ${Math.round(sI)}°`, ideal: 'ズレ 5° 以内', ...band(keep, [0, 5], [0, 9]) });
    const ee = cm((hipMid(impact)[0] - hipMid(address)[0]) * ballDir);
    add({ key: 'earlyExt', group: 'posture', label: '腰の前への突っ込み（アーリーエクステンション）', value: ee, display: `${ee >= 0 ? 'ボール側へ' : '後方へ'} ${Math.abs(Math.round(ee))}cm`,
      ideal: 'ボール側へ 4cm 以内', ...band(ee, [-6, 4], [-10, 8]) });
    const headV = cm(Math.max(Math.abs(g(top, LM.nose)[1] - g(address, LM.nose)[1]), Math.abs(g(impact, LM.nose)[1] - g(address, LM.nose)[1])));
    const headD = cm((g(impact, LM.nose)[0] - g(address, LM.nose)[0]) * ballDir);
    const axis = Math.max(headV, Math.abs(headD));
    add({ key: 'axis', group: 'axis', label: '軸のブレ（頭の上下・前後）', value: axis, display: `最大 ${Math.round(axis)}cm`,
      detail: `上下 ${Math.round(headV)}cm / 前後 ${Math.round(headD)}cm`, ideal: '5cm 以内', ...band(axis, [0, 5], [0, 9]) });
    const knee = (i, s) => { const a = g(i, s.hip), b = g(i, s.kn), c = g(i, s.an); const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]]; return deg(Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1))); };
    const kneeD = knee(top, trail) - knee(address, trail);
    add({ key: 'kneeFlex', group: 'axis', label: `${handed === 'R' ? '右' : '左'}ひざの粘り（トップで伸びないか）`, value: kneeD, display: kneeD > 0 ? `${Math.round(kneeD)}° 伸びた` : 'キープ',
      ideal: '伸び 8° 以内', ...band(kneeD, [-8, 8], [-14, 15]) });
  }

  if (view === 'face') {
    /* --- Axis sway (head and hips moving side to side) --- */
    const headL = cm((g(top, LM.nose)[0] - g(address, LM.nose)[0]) * -targetDir);
    const headI = cm((g(impact, LM.nose)[0] - g(address, LM.nose)[0]) * targetDir);
    const axis = Math.max(Math.abs(headL), Math.max(0, headI));
    add({ key: 'axis', group: 'axis', label: '軸のブレ（頭の左右）', value: axis, display: `最大 ${Math.round(axis)}cm`,
      detail: `トップで右へ ${Math.round(headL)}cm / インパクトで左へ ${Math.round(headI)}cm`, ideal: '6cm 以内', ...band(axis, [0, 6], [0, 10]) });
    const sway = cm((hipMid(top)[0] - hipMid(address)[0]) * -targetDir);
    add({ key: 'hipSway', group: 'axis', label: '腰の横ズレ（スウェー）', value: sway, display: `${sway >= 0 ? '右へ' : '左へ'} ${Math.abs(Math.round(sway))}cm`,
      ideal: 'トップで右へ 0〜6cm', ...band(sway, [-2, 6], [-5, 10]) });
    const tilt = deg(Math.atan2((shMid(address)[0] - hipMid(address)[0]) * -targetDir, hipMid(address)[1] - shMid(address)[1]));
    add({ key: 'spineTilt', group: 'posture', label: '背骨の傾き（アドレス・正面）', value: tilt, display: `右へ ${Math.round(tilt)}°`, ideal: '右へ 4〜12°', ...band(tilt, [4, 12], [0, 16]) });

    /* --- Weight shift (estimated from center of gravity) --- */
    const aL = g(address, lead.an)[0], aT = g(address, trail.an)[0];
    const com = (i) => 0.6 * hipMid(i)[0] + 0.4 * shMid(i)[0];
    const raw = (i) => (com(i) - aT) / ((aL - aT) || 1);
    const base = raw(address);
    const leadPct = (i) => Math.max(0, Math.min(100, 50 + (raw(i) - base) * 160));
    const wT = leadPct(top), wI = leadPct(impact), wF = leadPct(finish);
    add({ key: 'weightTop', group: 'weight', label: '体重配分（トップ・左足）', value: wT, display: `左 ${Math.round(wT)} : 右 ${Math.round(100 - wT)}`, ideal: '左 25〜45 : 右 55〜75', conf: 'low', ...band(wT, [25, 45], [15, 52]) });
    add({ key: 'weightImpact', group: 'weight', label: '体重配分（インパクト・左足）', value: wI, display: `左 ${Math.round(wI)} : 右 ${Math.round(100 - wI)}`, ideal: '左 65〜85', conf: 'low', ...band(wI, [65, 88], [52, 95]) });
    add({ key: 'weightFinish', group: 'weight', label: '体重移動（フィニッシュ・左足）', value: wF, display: `左 ${Math.round(wF)}%`, ideal: '左 85% 以上', conf: 'low', ...band(wF, [85, 100], [70, 100]) });
    add({ key: 'weightShift', group: 'weight', label: '体重移動の量（トップ→インパクト）', value: wI - wT, display: `${Math.round(wI - wT)}% 移動`, ideal: '30〜55%', conf: 'low', ...band(wI - wT, [30, 58], [18, 70]) });
  }

  /* --- Ball flight, face, launch (input values) --- */
  addBallFlight(add, ballFlight, club, handed);

  /* --- Overall --- */
  const weights = { tempo: 1.2, postureKeep: 1.3, earlyExt: 1.1, axis: 1.2, hipSway: 1, xFactor: 1.2, handPath: 1.4, weightImpact: 1.2, weightShift: 1, faceControl: 1.4, sequence: 0.8, speedTiming: 0.9 };
  const scored = M.filter((m) => m.score != null);
  const total = scored.reduce((a, m) => a + m.score * (weights[m.key] || 0.7), 0) / (scored.reduce((a, m) => a + (weights[m.key] || 0.7), 0) || 1);

  const T = (i) => +(P.times[i] ?? 0).toFixed(3);
  return {
    view, club, handed, heightCm, fps: pose.fps,
    phases: { address: { i: address, t: T(address) }, top: { i: top, t: T(top) }, impact: { i: impact, t: T(impact) }, finish: { i: finish, t: T(finish) } },
    metrics: M, score: Math.round(total), warnings,
    overlay: { handsTrail, plane, trailStart: address },
  };
}

function addBallFlight(add, bf, club, handed) {
  if (!bf) {
    add({ key: 'faceControl', group: 'ball', label: 'フェースの向き（球筋から判定）', value: null, display: '球筋を入力すると判定', ideal: 'フェースと軌道のズレ ±2° 以内', score: null, status: 'na' });
    return;
  }
  const mon = bf.monitor || {};
  const R = handed === 'L' ? -1 : 1;
  let f2p = null, src = '球筋';
  if (mon.faceAngle != null && mon.clubPath != null && mon.faceAngle !== '' && mon.clubPath !== '') { f2p = (+mon.faceAngle - +mon.clubPath); src = '計測器'; }
  const sh = SHAPES[bf.shape];
  if (f2p != null) {
    const a = Math.abs(f2p);
    add({ key: 'faceControl', group: 'ball', label: `フェースの向き（軌道とのズレ・${src}）`, value: f2p, display: `${f2p > 0 ? '開き' : f2p < 0 ? '閉じ' : 'スクエア'} ${a.toFixed(1)}°`,
      detail: `フェース ${(+mon.faceAngle).toFixed(1)}° / 軌道 ${(+mon.clubPath).toFixed(1)}°`, ideal: '±2° 以内', conf: 'high', faceDir: Math.sign(f2p) * R, ...band(a, [0, 2], [0, 5]) });
  } else if (sh) {
    const s = Math.abs(sh.face) + Math.abs(sh.curve);
    const status = s === 0 || (Math.abs(sh.face) === 1) ? 'good' : s <= 2 ? 'warn' : 'bad';
    add({ key: 'faceControl', group: 'ball', label: 'フェースの向き（球筋から判定）', value: sh.face, display: `${sh.label}${sh.face > 0 ? '：フェースが開き気味' : sh.face < 0 ? '：フェースが閉じ気味' : ''}`,
      ideal: 'ストレート〜軽いドロー／フェード', conf: 'mid', faceDir: Math.sign(sh.face), curve: sh.curve, shape: bf.shape,
      score: status === 'good' ? 90 : status === 'warn' ? 60 : 35, status });
  }
  const C = CLUBS[club] || CLUBS.driver;
  if (mon.launchAngle != null && mon.launchAngle !== '') {
    const la = +mon.launchAngle;
    add({ key: 'launch', group: 'ball', label: '打ち出し角（計測器）', value: la, display: `${la.toFixed(1)}°`, ideal: `${C.launch[0]}〜${C.launch[1]}°`, conf: 'high', ...band(la, C.launch, [C.launch[0] - 4, C.launch[1] + 4]) });
  } else if (bf.launch) {
    const map = { high: [55, 'warn', '高すぎる'], mid: [92, 'good', '適正'], low: [45, 'bad', '低い'] };
    const [score, status, txt] = map[bf.launch];
    add({ key: 'launch', group: 'ball', label: '打ち出しの高さ（自己申告）', value: bf.launch, display: txt, ideal: '適正', conf: 'mid', score, status, launchLevel: bf.launch });
  }
  if (mon.ballSpeed && mon.headSpeed) {
    const smash = +mon.ballSpeed / +mon.headSpeed;
    const ideal = club === 'driver' ? [1.44, 1.52] : club === 'wedge' ? [1.1, 1.25] : [1.3, 1.42];
    add({ key: 'smash', group: 'ball', label: 'ミート率（ボール初速÷ヘッドスピード）', value: smash, display: smash.toFixed(2), ideal: `${ideal[0]}〜${ideal[1]}`, conf: 'high', ...band(smash, ideal, [ideal[0] - 0.08, ideal[1] + 0.05]) });
  }
  if (bf.contact && bf.contact !== 'good') {
    const map = { thin: 'トップ（薄い当たり）', fat: 'ダフリ', toe: 'トゥ寄り', heel: 'ヒール寄り' };
    add({ key: 'contact', group: 'ball', label: '芯で打てているか（自己申告）', value: bf.contact, display: map[bf.contact] || bf.contact, ideal: '芯', conf: 'mid', score: 45, status: 'bad', contact: bf.contact });
  } else if (bf.contact === 'good') {
    add({ key: 'contact', group: 'ball', label: '芯で打てているか（自己申告）', value: 'good', display: '芯で打てている', ideal: '芯', conf: 'mid', score: 95, status: 'good', contact: 'good' });
  }
}

export const GROUPS = {
  rhythm: 'リズム・テンポ', posture: '前傾・姿勢', axis: '軸の安定', rotation: '捻転', weight: '体重移動',
  path: 'スイング軌道', speed: 'スピード', ball: '球筋・フェース・打ち出し',
};
