import { layout, escapeHtml, icon } from './layout.js';
import { DIAGNOSTIC_CATEGORIES, toPercentScore, averageScore100, levelForScore } from '../lib/diagnostics.js';

const CATEGORY_ICON = { driver: 'flag', iron: 'target', approach: 'target', putter: 'target' };

function statusText(latest) {
  return latest ? `${toPercentScore(latest.score, latest.max_score)}/100` : '未測定';
}

export function diagnosticsTopPage({ user, flash, hasBaseline, baselineIds = [], categories }) {
  const initialCard = hasBaseline
    ? `
      <a href="/diagnostics/result?ids=${baselineIds.join(',')}" class="card diagnostic-hero-card diagnostic-hero-card-done">
        <h2>初回診断</h2>
        <p>受診済みです。タップすると初回診断の結果を振り返れます。</p>
      </a>`
    : `
      <a href="/diagnostics/initial" class="card diagnostic-hero-card">
        <span class="diagnostic-hero-badge">はじめての方はこちら</span>
        <h2>初回診断</h2>
        <p>4つのスキルを測定し、成長のスタート地点を記録しよう。</p>
        <span class="btn diagnostic-hero-cta">初回診断をはじめる${icon('chevronRight', { size: 14 })}</span>
      </a>`;

  const customCard = `
    <a href="/diagnostics/custom" class="card diagnostic-custom-card-top">
      <div class="diagnostic-custom-top-head">
        ${icon('sparkle', { size: 20 })}
        <div>
          <h2>Myオリジナル診断</h2>
          <p class="muted">あなた専用のAI診断テスト</p>
        </div>
      </div>
      <p class="muted">これまでの記録から、今の課題に合わせたテストをAIが作成します。</p>
      <div class="diagnostic-tag-row">
        <span class="diagnostic-tag">レッスン</span>
        <span class="diagnostic-tag">練習</span>
        <span class="diagnostic-tag">診断結果</span>
      </div>
      <span class="btn btn-primary diagnostic-wide-cta">Myオリジナル診断を見る${icon('chevronRight', { size: 14 })}</span>
    </a>`;

  const categoryGrid = `
    <div class="diagnostic-category-grid">
      ${categories
        .map(
          (c) => `
        <a href="/diagnostics/session?mode=category&category=${encodeURIComponent(c.def.key)}" class="card diagnostic-category-card">
          <div class="diagnostic-category-card-head">
            <span class="diagnostic-category-icon">${icon(CATEGORY_ICON[c.def.key], { size: 18 })}</span>
            ${icon('chevronRight', { size: 16, className: 'diagnostic-category-chevron' })}
          </div>
          <div class="diagnostic-category-name">${escapeHtml(c.def.label)}</div>
          <div class="diagnostic-category-sublabel">${escapeHtml(c.def.shortLabel)}</div>
          <div class="diagnostic-category-status">${statusText(c.latest)}</div>
        </a>`
        )
        .join('')}
    </div>`;

  return layout({
    title: 'ゴルフ診断テスト',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>ゴルフ診断テスト</h1>
        <a href="/dashboard" class="back-link">${icon('chevronLeft', { size: 14 })}<span>ホームに戻る</span></a>
      </div>
      <p class="muted">今の実力を知って、次のレベルへ。</p>

      ${initialCard}
      ${customCard}

      <div class="diagnostic-section-head">
        <h2 class="diagnostic-section-title">項目別診断</h2>
        <span class="muted">各10球</span>
      </div>
      ${categoryGrid}
    `,
  });
}

export function diagnosticInitialIntroPage({ user, flash }) {
  const rows = DIAGNOSTIC_CATEGORIES.map(
    (c) => `
    <li class="diagnostic-intro-row">
      <span class="diagnostic-intro-icon">${icon(CATEGORY_ICON[c.key], { size: 18 })}</span>
      <div class="diagnostic-intro-text">
        <div class="diagnostic-intro-name">${escapeHtml(c.label)}</div>
        <div class="muted">${escapeHtml(c.shortLabel)}</div>
      </div>
      <span class="diagnostic-intro-shots">${c.shots}球</span>
    </li>`
  ).join('');

  return layout({
    title: '初回診断',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>初回診断</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>
      <p class="muted">4項目・各10球の実技診断</p>

      <div class="card"><ul class="diagnostic-intro-list">${rows}</ul></div>

      <div class="card diagnostic-info-box">
        <p class="diagnostic-info-title">自分の成長を記録しよう</p>
        <p class="muted">今回の結果が今後の診断と比較する基準になります。</p>
      </div>

      <a href="/diagnostics/session?mode=initial" class="btn btn-primary diagnostic-full-btn">診断スタート</a>
    `,
  });
}

function contextRowHtml(iconName, label, snippet) {
  return `
    <div class="diagnostic-context-row">
      <span class="diagnostic-context-icon">${icon(iconName, { size: 16 })}</span>
      <div>
        <p class="diagnostic-context-label">${escapeHtml(label)}</p>
        <p class="muted">${escapeHtml(snippet)}</p>
      </div>
    </div>`;
}

export function diagnosticCustomPage({ user, flash, suggestion }) {
  if (!suggestion) {
    return layout({
      title: 'Myオリジナル診断',
      user,
      active: 'dashboard',
      flash,
      body: `
        <div class="page-header">
          <h1>Myオリジナル診断</h1>
          <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
        </div>
        <p class="muted">あなたの記録に合わせた専用チャレンジ</p>
        <div class="card">
          <p>まずは初回診断を受けると、あなた専用の診断テストが作成されます。</p>
          <a href="/diagnostics/initial" class="btn btn-primary diagnostic-full-btn">初回診断を受ける</a>
        </div>
      `,
    });
  }

  const { category, template, context } = suggestion;

  return layout({
    title: 'Myオリジナル診断',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>Myオリジナル診断</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>
      <p class="muted">あなたの記録に合わせた専用チャレンジ</p>

      <div class="card diagnostic-hero-card diagnostic-hero-card-static">
        <span class="diagnostic-hero-badge">今の優先課題</span>
        <h2>${escapeHtml(template.headline)}</h2>
        <p>${escapeHtml(template.description)}</p>
      </div>

      <div class="card">
        <h2>AIが参照した記録</h2>
        ${contextRowHtml('note', 'レッスン記録', context.lessonSnippet)}
        ${contextRowHtml('flag', '自主練習記録', context.practiceSnippet)}
        ${contextRowHtml('clipboard', '診断結果', context.diagnosticSnippet)}
      </div>

      <div class="diagnostic-section-head">
        <h2 class="diagnostic-section-title">あなた専用の診断テスト</h2>
      </div>
      <div class="card">
        <p class="diagnostic-custom-test-title">${escapeHtml(template.testTitle)}</p>
        <p class="muted">${escapeHtml(template.testDescription)}</p>
      </div>

      <a href="/diagnostics/session?mode=custom&category=${encodeURIComponent(category.key)}" class="btn btn-primary diagnostic-full-btn">オリジナル診断スタート</a>
    `,
  });
}

function categoryJson(categories) {
  return JSON.stringify(
    categories.map((c) => ({ key: c.key, label: c.label, shots: c.shots, title: c.title, shortLabel: c.shortLabel }))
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

function comparisonRowHtml(label, baseLabel, diff) {
  if (diff == null) return '';
  const sign = diff > 0 ? '+' : '';
  const cls = diff > 0 ? 'diagnostic-diff-up' : diff < 0 ? 'diagnostic-diff-down' : 'diagnostic-diff-flat';
  return `
    <div class="diagnostic-compare-row">
      <div><p class="diagnostic-compare-label">${label}</p><p class="muted">${baseLabel}</p></div>
      <span class="${cls}">${sign}${diff}点</span>
    </div>`;
}

// Screen for a single category/custom attempt: this time's score, level,
// comparisons against the baseline and the previous attempt, and a next goal.
function singleResultPage({ user, flash, result }) {
  const retryMode = result.source === 'custom' ? 'custom' : 'category';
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
      <p class="muted">${escapeHtml(result.label)}診断 完了</p>

      <div class="card diagnostic-score-card">
        <p class="diagnostic-score-card-label">今回のスコア</p>
        <div class="diagnostic-score-card-value">${result.score100}<span>/100</span></div>
        <span class="diagnostic-level-badge">LEVEL ${result.level}</span>
      </div>

      ${
        result.vsBaseline != null || result.vsPrevious != null
          ? `<div class="card">
              ${comparisonRowHtml('初回診断からの成長', `初回 ${result.baseline100}点`, result.vsBaseline)}
              ${comparisonRowHtml('前回診断からの成長', `前回 ${result.previous100}点`, result.vsPrevious)}
            </div>`
          : ''
      }

      <div class="card diagnostic-info-box">
        <p class="diagnostic-info-title">次の目標</p>
        <p class="muted">次回は${result.nextGoal}/${result.maxScore}球の成功を目指そう!</p>
      </div>

      <div class="diagnostic-result-actions">
        <a href="/diagnostics/session?mode=${retryMode}&category=${encodeURIComponent(result.category)}" class="btn btn-secondary">もう一度</a>
        <a href="/diagnostics" class="btn btn-primary">記録して戻る</a>
      </div>
    `,
  });
}

// Screen for the 初回診断 sweep: an overall average score across all
// categories, a per-category breakdown, and the single weakest category
// called out as the next thing to focus on.
function initialResultPage({ user, flash, results }) {
  const overall = averageScore100(results.map((r) => r.score100));
  const weakest = [...results].sort((a, b) => a.score100 - b.score100)[0];

  const breakdownHtml = results
    .map(
      (r) => `
      <div class="diagnostic-breakdown-row">
        <div class="diagnostic-breakdown-head"><span>${escapeHtml(r.label)}</span><span>${r.score100}点</span></div>
        <div class="diagnostic-progress-bar"><div class="diagnostic-progress-fill" style="width:${r.score100}%"></div></div>
      </div>`
    )
    .join('');

  return layout({
    title: '初回診断結果',
    user,
    active: 'dashboard',
    flash,
    body: `
      <div class="page-header">
        <h1>初回診断結果</h1>
        <a href="/diagnostics" class="back-link">${icon('chevronLeft', { size: 14 })}<span>診断テストに戻る</span></a>
      </div>
      <p class="muted">あなたの成長のスタート地点</p>

      <div class="card diagnostic-score-card">
        <p class="diagnostic-score-card-label">総合スコア</p>
        <div class="diagnostic-score-card-value">${overall}<span>/100</span></div>
        <span class="diagnostic-level-badge">LEVEL ${levelForScore(overall)}</span>
      </div>

      <div class="card">${breakdownHtml}</div>

      <div class="card diagnostic-info-box">
        <p class="diagnostic-info-title">次に伸ばすスキル</p>
        <p class="muted">${escapeHtml(weakest.label)}を重点的に練習しよう。</p>
      </div>

      <a href="/diagnostics" class="btn btn-primary diagnostic-full-btn">診断一覧へ</a>
    `,
  });
}

export function diagnosticResultPage({ user, flash, results }) {
  return results.length > 1 ? initialResultPage({ user, flash, results }) : singleResultPage({ user, flash, result: results[0] });
}
