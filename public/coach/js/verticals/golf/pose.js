/* 骨格推定（MediaPipe Pose Landmarker）— すべて利用者の端末内で実行。動画はどこにも送信しない */
import { CONFIG } from '../../config.js';

let landmarkerP = null;
let modelName = null;

const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

export async function getLandmarker(quality = 'full', onStage) {
  if (landmarkerP && modelName === quality) return landmarkerP;
  modelName = quality;
  landmarkerP = (async () => {
    onStage?.('解析エンジンを読み込み中…');
    let vision;
    try { vision = await withTimeout(import(CONFIG.CDN.mediapipe), 60000, 'timeout'); }
    catch (e) { throw new Error(`解析エンジンを読み込めませんでした（通信環境を確認してください：${e.message}）`); }
    let fileset;
    try { fileset = await withTimeout(vision.FilesetResolver.forVisionTasks(CONFIG.CDN.mediapipeWasm), 60000, 'timeout'); }
    catch (e) { throw new Error(`解析エンジン（WASM）を準備できませんでした：${e.message}`); }
    onStage?.('骨格推定モデルを準備中…（初回は数十秒かかることがあります）');
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: quality === 'lite' ? CONFIG.CDN.poseModelLite : CONFIG.CDN.poseModelFull, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { return await withTimeout(vision.PoseLandmarker.createFromOptions(fileset, opts('GPU')), 90000, 'timeout'); }
    catch {
      try { return await withTimeout(vision.PoseLandmarker.createFromOptions(fileset, opts('CPU')), 90000, 'timeout'); }
      catch (e) { throw new Error(`骨格推定モデルを読み込めませんでした：${e.message}`); }
    }
  })();
  landmarkerP.catch(() => { landmarkerP = null; });
  return landmarkerP;
}

/** イベントを待つ（タイムアウトつき。timeoutOk=true なら時間切れでも先へ進む） */
const once = (el, ev, ms = 15000, timeoutOk = false) => new Promise((res, rej) => {
  const ok = () => { cleanup(); res(true); };
  const ng = () => { cleanup(); rej(new Error(`動画を読み込めませんでした（${el.error?.message || '形式に未対応の可能性'}）。MP4 / MOV で、10秒以内の動画をお試しください`)); };
  const tm = setTimeout(() => { cleanup(); timeoutOk ? res(false) : rej(new Error('動画の読み込みに時間がかかりすぎています。短い動画（10秒以内）でお試しください')); }, ms);
  const cleanup = () => { clearTimeout(tm); el.removeEventListener(ev, ok); el.removeEventListener('error', ng); };
  el.addEventListener(ev, ok); el.addEventListener('error', ng);
});

let holder = null;
/** 動画を読み込む。iPhone(Safari) では画面上にない動画はコマを描画しないことがあるため、見えない形で画面に置く */
export async function loadVideo(file) {
  if (!holder) {
    holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(holder);
  }
  holder.innerHTML = '';
  const video = document.createElement('video');
  video.muted = true; video.defaultMuted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  video.preload = 'auto';
  video.style.cssText = 'width:320px;height:auto';
  holder.appendChild(video);
  video.src = URL.createObjectURL(file);
  video.load();
  // ファイル選択の操作中に一瞬再生して、iPhone でもデコードを始めさせる
  try { const p = video.play(); if (p) await withTimeout(p.catch(() => {}), 3000, 'x').catch(() => {}); video.pause(); } catch {}
  if (video.readyState < 1) await once(video, 'loadedmetadata');
  if (video.readyState < 2) await once(video, 'loadeddata', 15000, true);
  if (!Number.isFinite(video.duration)) { // 一部ブラウザの録画ファイル対策
    video.currentTime = 1e9; await once(video, 'seeked', 5000, true); video.currentTime = 0; await once(video, 'seeked', 5000, true);
  }
  if (!video.videoWidth) throw new Error('動画の映像を読み取れませんでした（音声のみ・未対応形式の可能性）');
  video.pause();
  return video;
}

async function seek(video, t) {
  if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return;
  const p = once(video, 'seeked', 4000, true);
  video.currentTime = t;
  await p;
  if (video.readyState < 2) await once(video, 'canplay', 2000, true);
}

let frameCanvas = null;
/** 動画の今のコマをキャンバスへ写す（動画を直接渡すより多くの環境で安定） */
function snapshot(video) {
  const maxPx = 640;
  const r = Math.min(1, maxPx / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * r), h = Math.round(video.videoHeight * r);
  frameCanvas ||= document.createElement('canvas');
  if (frameCanvas.width !== w || frameCanvas.height !== h) { frameCanvas.width = w; frameCanvas.height = h; }
  frameCanvas.getContext('2d', { willReadFrequently: false }).drawImage(video, 0, 0, w, h);
  return frameCanvas;
}

/**
 * 動画の [start, end] 秒を fps で解析して骨格の時系列を返す
 * 返り値 { fps, width, height, frames:[{t, lm:[[x,y,z,vis]...33] | null}] }
 */
export async function extractPose(video, { start = 0, end, fps = 30, quality = 'full', onProgress, onStage } = {}) {
  const lm = await getLandmarker(quality, onStage);
  onStage?.('骨格を解析中…');
  end = Math.min(end ?? video.duration, video.duration);
  const step = 1 / fps;
  const frames = [];
  const total = Math.max(1, Math.floor((end - start) / step));
  let lastTs = -1, found = 0;
  for (let i = 0; i <= total; i++) {
    const t = start + i * step;
    if (t > end) break;
    await seek(video, Math.min(t, video.duration - 0.001));
    let ts = Math.round(t * 1000);
    if (ts <= lastTs) ts = lastTs + 1; // タイムスタンプは単調増加が必須
    lastTs = ts;
    const res = lm.detectForVideo(snapshot(video), ts);
    const p = res?.landmarks?.[0];
    if (p) found++;
    frames.push({ t: +(t - start).toFixed(4), lm: p ? p.map((q) => [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +(q.visibility ?? 1).toFixed(2)]) : null });
    if (i % 3 === 0) onProgress?.(i / total, found);
    if (i % 5 === 0) await new Promise((r) => setTimeout(r)); // 画面を固めない
    if (i === 20 && found === 0) {
      throw new Error('人物を検出できませんでした。全身（頭から足元まで）が映るように撮影した動画でお試しください');
    }
  }
  onProgress?.(1, found);
  return { fps, start, width: video.videoWidth, height: video.videoHeight, frames };
}

/** 指定時刻の静止画（JPEG dataURL・長辺 maxPx） */
export async function grabFrame(video, t, maxPx = 640) {
  await seek(video, Math.min(Math.max(0, t), video.duration - 0.001));
  const r = Math.min(1, maxPx / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(video.videoWidth * r); c.height = Math.round(video.videoHeight * r);
  try { c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.78); } catch { return null; }
}

export const LM = {
  nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
  lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32,
};
export const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32],
];

/** 骨格を描く（canvas は動画と同じアスペクト） */
export function drawSkeleton(ctx, lm, w, h, { color = '#2fd27a', trail = null, plane = null } = {}) {
  if (trail?.length > 1) {
    ctx.lineWidth = Math.max(2, w / 300); ctx.strokeStyle = 'rgba(255,214,10,.9)';
    ctx.beginPath(); trail.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h))); ctx.stroke();
  }
  if (plane) {
    ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(plane[0][0] * w, plane[0][1] * h); ctx.lineTo(plane[1][0] * w, plane[1][1] * h); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (!lm) return;
  ctx.lineWidth = Math.max(2, w / 220); ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    if (lm[a][3] < 0.3 || lm[b][3] < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(lm[a][0] * w, lm[a][1] * h); ctx.lineTo(lm[b][0] * w, lm[b][1] * h); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if (lm[i][3] < 0.3) continue;
    ctx.beginPath(); ctx.arc(lm[i][0] * w, lm[i][1] * h, Math.max(2.5, w / 260), 0, Math.PI * 2); ctx.fill();
  }
}
