/* 骨格推定（MediaPipe Pose Landmarker）— すべて利用者の端末内で実行。動画はどこにも送信しない */
import { CONFIG } from '../../config.js';

let landmarkerP = null;
let modelName = null;

export async function getLandmarker(quality = 'full') {
  if (landmarkerP && modelName === quality) return landmarkerP;
  modelName = quality;
  landmarkerP = (async () => {
    const vision = await import(CONFIG.CDN.mediapipe);
    const fileset = await vision.FilesetResolver.forVisionTasks(CONFIG.CDN.mediapipeWasm);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: quality === 'lite' ? CONFIG.CDN.poseModelLite : CONFIG.CDN.poseModelFull, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { return await vision.PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
    catch { return vision.PoseLandmarker.createFromOptions(fileset, opts('CPU')); }
  })();
  landmarkerP.catch(() => { landmarkerP = null; });
  return landmarkerP;
}

const once = (el, ev) => new Promise((res, rej) => {
  const ok = () => { cleanup(); res(); };
  const ng = () => { cleanup(); rej(new Error('動画を読み込めませんでした（MP4 / MOV を推奨）')); };
  const cleanup = () => { el.removeEventListener(ev, ok); el.removeEventListener('error', ng); };
  el.addEventListener(ev, ok); el.addEventListener('error', ng);
});

export async function loadVideo(file) {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.src = URL.createObjectURL(file);
  await once(video, 'loadedmetadata');
  if (!Number.isFinite(video.duration)) { // 一部ブラウザの録画ファイル対策
    video.currentTime = 1e9; await once(video, 'seeked'); video.currentTime = 0; await once(video, 'seeked');
  }
  return video;
}

async function seek(video, t) {
  if (Math.abs(video.currentTime - t) < 1e-4) return;
  const p = once(video, 'seeked');
  video.currentTime = t;
  await p;
}

/**
 * 動画の [start, end] 秒を fps で解析して骨格の時系列を返す
 * 返り値 { fps, width, height, frames:[{t, lm:[[x,y,z,vis]...33] | null}], keyImages? }
 */
export async function extractPose(video, { start = 0, end, fps = 30, quality = 'full', onProgress } = {}) {
  const lm = await getLandmarker(quality);
  end = Math.min(end ?? video.duration, video.duration);
  const step = 1 / fps;
  const frames = [];
  const total = Math.max(1, Math.floor((end - start) / step));
  let lastTs = -1;
  for (let i = 0; i <= total; i++) {
    const t = start + i * step;
    if (t > end) break;
    await seek(video, Math.min(t, video.duration - 0.001));
    let ts = Math.round(t * 1000);
    if (ts <= lastTs) ts = lastTs + 1; // タイムスタンプは単調増加が必須
    lastTs = ts;
    const res = lm.detectForVideo(video, ts);
    const p = res?.landmarks?.[0];
    frames.push({ t: +(t - start).toFixed(4), lm: p ? p.map((q) => [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +(q.visibility ?? 1).toFixed(2)]) : null });
    if (i % 3 === 0) onProgress?.(i / total);
    if (i % 10 === 0) await new Promise((r) => setTimeout(r)); // 画面を固めない
  }
  onProgress?.(1);
  return { fps, start, width: video.videoWidth, height: video.videoHeight, frames };
}

/** 指定時刻の静止画（JPEG dataURL・長辺 maxPx） */
export async function grabFrame(video, t, maxPx = 640) {
  await seek(video, Math.min(Math.max(0, t), video.duration - 0.001));
  const r = Math.min(1, maxPx / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(video.videoWidth * r); c.height = Math.round(video.videoHeight * r);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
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
