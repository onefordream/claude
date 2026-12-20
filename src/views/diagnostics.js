import { layout, escapeHtml, nl2br, icon } from './layout.js';
import { renderAbilityRadar } from './chart.js';
import { jstToday } from '../lib/date.js';
import { DIAGNOSTIC_DRILLS, DIAGNOSTIC_MAX_SCORE, diagnosticRadarItems } from '../lib/diagnostics.js';

function dueBannerHtml(dueInfo) {
  if (dueInfo.firstTime) {
    return `
      <div class="card diagnostic-due-banner">
        <h2>${icon('clipboard', { size: 20 })}まだ診断テストを受けていません</h2>
        <p class="muted">定期的にドリルの成果をチェックすると、上達が数字で見えてモチベーションが続きやすくなります。まずは一度受けてみましょう。</p>
        <a href="/diagnostics/new" class="btn btn-primary">${icon('plus', { size: 16 })}診断テストを受ける</a>
      </div>`;
  }
  if (dueInfo.due) {
    return `
      <div class="card diagnostic-due-banner">
        <h2>${icon('clipboard', { size: 20 })}そろそろ診断テストの時期です</h2>
        <p class="muted">前回の診断から${dueInfo.daysSinceLast}日経ちました。今の実力をチェックしてみましょう。</p>
        <a href="/diagnostics/new" class="btn btn-primary">${icon('plus', { size: 16 })}診断テストを受ける</a>
      </div>`;
  }
  return `
    <div class="card diagnostic-due-banner diagnostic-due-banner-ok">
      <p class="muted">前回の診断から${dueInfo.daysSinceLast}日経過(次回の目安まであと${dueInfo.daysUntilNext}日)。</p>
      <a href="/diagnostics/new" class="btn btn-secondary">${icon('plus', { size: 16 })}今すぐ受ける</a>
    </div>`;
}

export function diagnosticsPage({ user, flash, tests, dueInfo }) {
  const latest = tests[0];
  const latestRadarHtml = latest
    ? (() => {
        const items = diagnosticRadarItems(latest.scores);
        return items.length
          ? `<div class="card"><h2>最新の診断結果(${escapeHtml(latest.test_date)})</h2>${renderAbilityRadar(items)}</div>`
          : '';
      })()
    : '';

  const historyHtml = tests.length
    ? `
      <div class="card">
        <h2>これまでの診断結果</h2>
        <div class="diagnostic-history">
          ${tests
            .map(
              (t) => `
            <div class="diagnostic-history-row">
              <div class="diagnostic-history-date">${escapeHtml(t.test_date)}</div>
              <div class="diagnostic-history-scores">
                ${DIAGNOSTIC_DRILLS.map(
                  (d) =>
                    `<span class="diagnostic-score-chip" title="${escapeHtml(d.label)}">${escapeHtml(d.label)} ${
                      t.scores[d.key] ?? '-'
                    }/${DIAGNOSTIC_MAX_SCORE}</span>`
                ).join('')}
              </div>
              ${t.notes ? `<p class="muted diagnostic-history-notes">${nl2br(t.notes)}</p>` : ''}
            </div>`
            )
            .join('')}
        </div>
      </div>`
    : `<div class="card"><p class="muted">まだ診断テストの記録がありません。</p></div>`;

  return layout({
    title: '診断テスト',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>診断テスト</h1>
        <a href="/dashboard" class="back-link">${icon('chevronLeft', { size: 14 })}<span>ホームに戻る</span></a>
      </div>
      <p class="muted">決まったドリルを一定のペースでこなし、結果を記録することで、感覚ではなく数字で上達を振り返れるようにします。</p>

      ${dueBannerHtml(dueInfo)}
      ${latestRadarHtml}
      ${historyHtml}
    `,
  });
}

export function newDiagnosticPage({ user, flash, values = {} }) {
  const today = jstToday();
  return layout({
    title: '診断テストを受ける',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>診断テストを受ける</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>
      <p class="muted">それぞれのドリルを10球ずつ行い、成功した本数を入力してください。できる範囲で構いません。</p>

      <form method="post" action="/diagnostics" class="form card">
        <label>実施日
          <input type="date" name="test_date" required max="${today}" value="${escapeHtml(values.test_date || today)}">
        </label>

        ${DIAGNOSTIC_DRILLS.map(
          (d) => `
        <label>${escapeHtml(d.label)}(0〜${DIAGNOSTIC_MAX_SCORE})
          <input type="number" name="score_${d.key}" min="0" max="${DIAGNOSTIC_MAX_SCORE}" required
            value="${escapeHtml(values[`score_${d.key}`] ?? '')}" placeholder="例）7">
          <span class="field-hint muted">${escapeHtml(d.description)}</span>
        </label>`
        ).join('')}

        <label>メモ(任意)
          <textarea name="notes" rows="3" placeholder="気づいたこと・次回に向けての課題など">${escapeHtml(values.notes || '')}</textarea>
        </label>

        <button type="submit" class="btn btn-primary">結果を記録する</button>
      </form>
    `,
  });
}
