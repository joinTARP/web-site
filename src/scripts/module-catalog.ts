let controller: AbortController | undefined;

document.addEventListener('astro:page-load', () => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  document
    .querySelectorAll<HTMLAnchorElement>('[data-module-import]')
    .forEach((link) => {
      link.addEventListener(
        'click',
        () => {
          const article = link.closest('article');
          const help = article?.querySelector<HTMLElement>(
            '[data-module-import-help]',
          );
          if (help) help.hidden = false;
        },
        { signal },
      );
    });

  document
    .querySelectorAll<HTMLButtonElement>('[data-copy-repository]')
    .forEach((button) => {
      button.addEventListener(
        'click',
        async () => {
          const result = button
            .closest('[data-module-import-help]')
            ?.querySelector('[data-module-copy-result]');
          try {
            await navigator.clipboard.writeText(button.dataset.copyRepository!);
            if (result)
              result.textContent = '已复制，可在桌面端“导入模组 → Git”中粘贴。';
          } catch {
            if (result)
              result.textContent = `请手动复制：${button.dataset.copyRepository}`;
          }
        },
        { signal },
      );
    });

  document
    .querySelectorAll<HTMLImageElement>(
      '[data-module-cover], [data-module-avatar]',
    )
    .forEach((image) => {
      const fallback = () => {
        image.hidden = true;
      };
      image.addEventListener('error', fallback, { signal });
      if (image.complete && image.naturalWidth === 0) fallback();
    });

  const filterButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-module-filter]'),
  );
  const cards = Array.from(
    document.querySelectorAll<HTMLElement>('[data-module-card]'),
  );
  const countEl = document.querySelector<HTMLElement>('[data-module-count]');

  if (filterButtons.length > 0 && cards.length > 0) {
    filterButtons.forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          const selected = button.dataset.moduleFilter ?? '';
          filterButtons.forEach((other) => {
            other.setAttribute('aria-pressed', String(other === button));
          });
          let visibleCount = 0;
          cards.forEach((card) => {
            const matched =
              !selected || (card.dataset.moduleSystem ?? '') === selected;
            card.hidden = !matched;
            if (matched) visibleCount += 1;
          });
          if (countEl) countEl.textContent = String(visibleCount);
        },
        { signal },
      );
    });
  }
});

document.addEventListener('astro:before-swap', () => {
  controller?.abort();
  controller = undefined;
});

export {};
