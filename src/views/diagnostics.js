import { layout, escapeHtml, icon } from './layout.js';
import { DIAGNOSTIC_CATEGORIES } from '../lib/diagnostics.js';

function scoreText(latest) {
  return latest ? `${latest.score}/${latest.max_score}` : '未受診';
}

export function diagnosticsTopPage({ user, flash, hasBaseline, baselineIds = [], custom, categories }) {
  const initialCard = hasBaseline
    ? `
      <a href="/diagnostics/result?ids=${baselineIds.join(',')}" class="card diagnostic-wide-card diagnostic-initial-card">
        <div class="diagnostic-wide-head">
          ${icon('clipboard', { size: 22 })}
          <div>
            <h2>初回診断</h2>
            <p class="muted">受診済みです。タップすると初回診断の結果を振り返れます。</p>
          </div>
        </div>
      </a>`
    : `
      <a href="/diagnostics/session?mode=initial" class="card diagnostic-wide-card diagnostic-initial-card">
        <div class="diagnostic-wide-head">
          ${icon('clipboard', { size: 22 })}
          <div>
            <h2>初回診断</h2>
            <p class="muted">入会時点での実力を測定し、今後の成長を比べるための基準を作ります。ドライバー・アイアン・アプローチ・パターを順番に診断します。</p>
          </div>
        </div>
        <span class="btn btn-primary diagnostic-wide-cta">${icon('plus', { size: 16 })}初回診断を始める</span>
      </a>`;

  const customCard = custom
    ? `
      <a href="/diagnostics/session?mode=custom&category=${encodeURIComponent(custom.category.key)}" class="card diagnostic-wide-card diagnostic-custom-card">
        <div class="diagnostic-wide-head">
          ${icon('sparkle', { size: 22 })}
          <div>
            <h2>Myオリジナル診断</h2>
            <p class="muted">今のあなたに合わせてAIが提案するテストです。</p>
          </div>
        </div>
        <div class="diagnostic-custom-reason">
          <p class="diagnostic-custom-label">現在の課題</p>
          <p>${escapeHtml(custom.category.label)}のスコアが${custom.row.score}/${custom.row.max_score}と、他のカテゴリーより伸びしろがあります。</p>
          <p class="diagnostic-custom-label">診断内容</p>
          <p>${escapeHtml(custom.category.criteria)}</p>
        </div>
        <span class="btn btn-primary diagnostic-wide-cta">${icon('plus', { size: 16 })}このテストを受ける</span>
      </a>`
    : `
      <div class="card diagnostic-wide-card diagnostic-custom-card diagnostic-wide-card-locked">
        <div class="diagnostic-wide-head">
          ${icon('sparkle', { size: 22 })}
          <div>
            <h2>Myオリジナル診断</h2>
            <p class="muted">初回診断を完了すると、あなたに合わせたオリジナル診断が表示されます。</p>
          </div>
        </div>
      </div>`;

  const categoryGrid = `
    <div class="diagnostic-category-grid">
      ${categories
        .map(
          (c) => `
        <a href="/diagnostics/session?mode=category&category=${encodeURIComponent(c.def.key)}" class="card diagnostic-category-card">
          ${icon('target', { size: 26 })}
          <div class="diagnostic-category-name">${escapeHtml(c.def.label)}</div>
          <div class="diagnostic-category-score">${scoreText(c.latest)}</div>
        </a>`
        )
        .join('')}
    </div>`;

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
      <p class="muted">定期的にドリルの成果をチェックして、感覚ではなく数字で成長を振り返りましょう。</p>

      ${initialCard}
      ${customCard}

      <h2 class="diagnostic-section-title">項目別診断</h2>
      ${categoryGrid}
    `,
  });
}

function categoryJson(categories) {
  return JSON.stringify(
    categories.map((c) => ({
      key: c.key,
      label: c.label,
      shots: c.shots,
      title: c.title,
      successLabel: c.successLabel,
      criteria: c.criteria,
    }))
  );
}

export function diagnosticSessionPage({ user, flash, categories, isBaseline, source }) {
  return layout({
    title: '診断テスト',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>診断テスト</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>

      <script type="application/json" id="diagnostic-session-data">${categoryJson(categories).replace(/</g, '\\u003c')}</script>
      <div id="diagnostic-session-root" data-is-baseline="${isBaseline ? '1' : '0'}" data-source="${escapeHtml(source)}"></div>
    `,
  });
}

function comparisonLine(label, diff) {
  if (diff == null) return '';
  const sign = diff > 0 ? '+' : '';
  const cls = diff > 0 ? 'diagnostic-diff-up' : diff < 0 ? 'diagnostic-diff-down' : 'diagnostic-diff-flat';
  return `<div class="diagnostic-compare-row"><span>${label}</span><span class="${cls}">${sign}${diff}</span></div>`;
}

function resultCardHtml(r) {
  const header = r.isBaseline
    ? `<p class="muted diagnostic-baseline-note">今回が基準(初回診断)として記録されました。</p>`
    : `${comparisonLine('初回診断との比較', r.vsBaseline)}${comparisonLine('前回診断との比較', r.vsPrevious)}`;

  return `
    <div class="card diagnostic-result-card">
      <div class="diagnostic-result-head">
        <h2>${escapeHtml(r.label)}診断</h2>
        <span class="diagnostic-level-badge">${escapeHtml(r.level)}</span>
      </div>
      <div class="diagnostic-result-score">${r.score}<span class="diagnostic-result-score-max">/${r.maxScore}</span></div>
      ${header}
      <div class="diagnostic-next-goal">${icon('flag', { size: 15 })}<span>次回の目標: ${r.nextGoal}/${r.maxScore}</span></div>
    </div>`;
}

function growthAndChallengeHtml(results) {
  const improved = results.filter((r) => !r.isBaseline && r.vsPrevious != null && r.vsPrevious > 0);
  const challenges = results.filter((r) => !r.isBaseline && r.vsPrevious != null && r.vsPrevious <= 0);
  const lowest = [...results].sort((a, b) => a.score - b.score)[0];

  const growthHtml = improved.length
    ? `<ul>${improved.map((r) => `<li>${escapeHtml(r.label)}が前回より${r.vsPrevious}本アップしました。</li>`).join('')}</ul>`
    : `<p class="muted">今回の結果を基準に、次回からの伸びを記録していきましょう。</p>`;

  const challengeHtml = challenges.length
    ? `<ul>${challenges.map((r) => `<li>${escapeHtml(r.label)}はまだ伸びしろがあります(今回 ${r.score}/${r.maxScore})。</li>`).join('')}</ul>`
    : lowest
      ? `<ul><li>${escapeHtml(lowest.label)}を中心に、引き続き伸ばしていきましょう(今回 ${lowest.score}/${lowest.maxScore})。</li></ul>`
      : '';

  return `
    <div class="card">
      <h2>${icon('sparkle', { size: 18 })}成長したポイント</h2>
      ${growthHtml}
    </div>
    <div class="card">
      <h2>現在の課題</h2>
      ${challengeHtml}
    </div>`;
}

export function diagnosticResultPage({ user, flash, results }) {
  return layout({
    title: '診断結果',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>診断結果</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>

      ${results.map(resultCardHtml).join('')}
      ${growthAndChallengeHtml(results)}

      <a href="/diagnostics" class="btn btn-secondary diagnostic-back-btn">診断テスト一覧に戻る</a>
    `,
  });
}

export { DIAGNOSTIC_CATEGORIES };
