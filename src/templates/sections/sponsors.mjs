import { sponsors } from "../../data/sponsors.mjs";
import { site } from "../../data/site.mjs";
import { esc } from "../../lib/render.mjs";

function sponsorTile(sponsor) {
  const inner = `
      <span class="sponsor-tile__logo">
        <img src="${esc(sponsor.logo || "/images/placeholders/sponsor-logo.svg")}" alt="SPONSOR_LOGO — ${esc(sponsor.name)}" loading="lazy" decoding="async" width="240" height="120" />
      </span>`;

  return sponsor.url
    ? `<li class="sponsor-tile"><a href="${esc(sponsor.url)}" target="_blank" rel="noopener noreferrer">${inner}</a></li>`
    : `<li class="sponsor-tile"><span class="sponsor-tile__static">${inner}</span></li>`;
}

function mainSponsorBlock(sponsor) {
  const inner = `
    <span class="sponsor-main__badge">MAIN SPONSOR</span>
    <span class="sponsor-main__logo">
      <img src="${esc(sponsor.logo || "/images/placeholders/sponsor-logo.svg")}" alt="MAIN_SPONSOR_LOGO — ${esc(sponsor.name)}" loading="lazy" decoding="async" width="400" height="200" />
    </span>`;

  return sponsor.url
    ? `<a class="sponsor-main reveal" data-reveal href="${esc(sponsor.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
    : `<div class="sponsor-main reveal" data-reveal>${inner}</div>`;
}

export function renderSponsors() {
  const mainSponsor = sponsors.find((s) => s.isMain);
  const otherSponsors = sponsors.filter((s) => !s.isMain);
  const hasOtherSponsors = otherSponsors.length > 0;

  return `
<section class="section section--alt" id="sponsors">
  <div class="container">
    <p class="eyebrow reveal" data-reveal>SPONSORS</p>
    <h2 class="h2 reveal" data-reveal data-reveal-delay="1">スポンサー企業</h2>
    ${
      site.tournamentEnded
        ? `<p class="sponsor-thanks reveal" data-reveal data-reveal-delay="1">今回ご協力いただいたスポンサー企業様、誠にありがとうございました。</p>`
        : ""
    }

    ${mainSponsor ? mainSponsorBlock(mainSponsor) : ""}

    ${
      hasOtherSponsors
        ? `<ul class="sponsor-grid reveal" data-reveal data-reveal-delay="2">${otherSponsors.map(sponsorTile).join("")}</ul>`
        : !mainSponsor
          ? `<p class="sponsor-grid__empty reveal" data-reveal data-reveal-delay="2">募集中</p>`
          : ""
    }

    <div class="sponsor-cta reveal" data-reveal>
      ${
        site.tournamentEnded
          ? `
      <p class="sponsor-cta__title">${esc(site.nextEdition.label)}のスポンサー・協賛企業も募集予定です</p>
      <p class="sponsor-cta__desc">来年開催予定の${esc(site.nextEdition.label)}についても、共に盛り上げていただけるスポンサー・協賛企業様を募集する予定です。ご興味のある企業様はお気軽にお問い合わせください。</p>`
          : `
      <p class="sponsor-cta__title">スポンサー・協賛企業募集中</p>
      <p class="sponsor-cta__desc">${esc(site.nameJa)} を共に盛り上げていただけるスポンサー・協賛企業様を募集しております。</p>`
      }
      <a href="#contact" class="btn btn--secondary" data-contact-topic="sponsor">スポンサーについて問い合わせる</a>
    </div>
  </div>
</section>`;
}
