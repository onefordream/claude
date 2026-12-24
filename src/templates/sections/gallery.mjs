import { currentTournamentGallery } from "../../data/gallery.mjs";
import { site } from "../../data/site.mjs";
import { esc } from "../../lib/render.mjs";

export function renderGallery() {
  const hasPhotos = currentTournamentGallery.length > 0;
  const hasExternalGallery = Boolean(site.photoGalleryUrl);

  return `
<section class="section section--alt" id="gallery">
  <div class="container">
    <p class="eyebrow reveal" data-reveal>GALLERY</p>
    <h2 class="h2 reveal" data-reveal data-reveal-delay="1">ギャラリー</h2>

    ${
      hasExternalGallery
        ? `
    <div class="gallery-external reveal" data-reveal data-reveal-delay="2">
      <p class="gallery-external__title">第2回大会 フォトギャラリー公開中</p>
      <p class="gallery-external__desc">大会当日にプロのカメラマンが撮影した写真を公開しました。ぜひご覧ください。</p>
      <a href="${esc(site.photoGalleryUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--secondary">フォトギャラリーを見る</a>
    </div>`
        : hasPhotos
          ? `
    <ul class="masonry reveal" data-reveal data-reveal-delay="2" data-lightbox-group="current">
      ${currentTournamentGallery
        .map(
          (img, i) => `
      <li class="masonry__item">
        <button type="button" class="masonry__trigger" data-lightbox-trigger data-lightbox-index="${i}">
          <img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy" decoding="async" width="600" height="450" />
        </button>
      </li>`
        )
        .join("")}
    </ul>`
          : `
    <div class="gallery-empty reveal" data-reveal data-reveal-delay="2">
      <p class="gallery-empty__rule" aria-hidden="true"></p>
      <p class="gallery-empty__title">大会の様子、近日公開予定</p>
      <p class="gallery-empty__desc">大会当日はプロのカメラマンに撮影していただきました。只今準備中ですので、公開までもうしばらくお楽しみに！</p>
    </div>`
    }

    <div class="gallery-youtube reveal" data-reveal data-reveal-delay="3">
      <p class="gallery-youtube__title">大会の様子を動画で公開中</p>
      <div class="gallery-youtube__frame">
        <iframe
          src="https://www.youtube-nocookie.com/embed/${esc(site.tournamentVideoId)}"
          title="SHADOW LADIES PRO-AM TOURNAMENT 第2回大会の様子"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      </div>
      <p class="gallery-youtube__desc">YouTube「ゴリゴルチャンネル」にて大会の様子を公開しました。ぜひチャンネル登録をお願いします！</p>
    </div>
  </div>
</section>`;
}
