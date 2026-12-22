let pageController: AbortController | undefined;
let pendingFrame = 0;
const buttonTimers = new Map<HTMLButtonElement, number>();

const HEADING_ANCHOR_CLASS =
  'ml-2 inline-flex h-6 min-w-6 cursor-pointer select-none items-center justify-center rounded-md px-1.5 align-middle font-mono text-xs leading-none font-medium text-subtle opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-surface-active/70 hover:text-accent focus-visible:opacity-100 group-hover/heading:opacity-100 data-[copied]:bg-success/12 data-[copied]:text-success data-[copied]:opacity-100 [@media(hover:none)]:opacity-60 motion-reduce:transition-none';

function resetAnchorButton(button: HTMLButtonElement) {
  button.textContent = '#';
  delete button.dataset.copied;
  button.setAttribute(
    'aria-label',
    button.dataset.defaultLabel ?? '复制段落链接',
  );
}

function resetReadingProgress() {
  const progressBar = document.querySelector<HTMLElement>(
    '[data-reading-progress]',
  );
  if (progressBar) progressBar.style.transform = 'scaleX(0)';
}

function cleanup() {
  pageController?.abort();
  cancelAnimationFrame(pendingFrame);
  pendingFrame = 0;
  for (const [button, timer] of buttonTimers) {
    window.clearTimeout(timer);
    resetAnchorButton(button);
  }
  buttonTimers.clear();
}

function enhanceMarkdown() {
  cleanup();
  pageController = new AbortController();
  const { signal } = pageController;

  document
    .querySelectorAll<HTMLTableElement>('.doc-prose table')
    .forEach((table) => {
      if (table.parentElement?.classList.contains('doc-table-scroll')) return;
      const wrapper = document.createElement('div');
      wrapper.className =
        'doc-table-scroll my-6 max-w-full overflow-x-auto rounded-md border border-line [scrollbar-width:thin] [scrollbar-color:var(--color-line)_transparent]';
      wrapper.tabIndex = 0;
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', '表格，可横向滚动');
      table.before(wrapper);
      wrapper.append(table);
      table.dataset.scrollWrapped = '';
    });

  const prose = document.querySelector<HTMLElement>('.doc-prose');
  if (prose) {
    prose
      .querySelectorAll<HTMLElement>(':is(h2, h3)[id]')
      .forEach((heading) => {
        heading.classList.add('group/heading', 'relative', 'scroll-mt-24');
        if (heading.querySelector('[data-heading-anchor]')) return;

        const headingTitle = heading.textContent?.trim() ?? '';
        const defaultLabel = headingTitle
          ? `复制「${headingTitle}」段落链接`
          : '复制段落链接';

        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.headingAnchor = '';
        button.dataset.headingId = heading.id;
        button.dataset.defaultLabel = defaultLabel;
        button.className = HEADING_ANCHOR_CLASS;
        button.setAttribute('aria-label', defaultLabel);
        button.title = defaultLabel;
        button.textContent = '#';
        heading.append(button);
      });

    prose.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>(
          '[data-heading-anchor]',
        );
        if (!button) return;

        const headingId = button.dataset.headingId;
        if (!headingId) return;

        const url = new URL(window.location.href);
        url.hash = headingId;
        history.replaceState(null, '', `#${headingId}`);

        if (!navigator.clipboard?.writeText) return;
        void navigator.clipboard
          .writeText(url.toString())
          .then(() => {
            if (signal.aborted || !button.isConnected) return;
            const prevTimer = buttonTimers.get(button);
            if (prevTimer !== undefined) window.clearTimeout(prevTimer);

            button.textContent = '已复制';
            button.dataset.copied = '';
            button.setAttribute('aria-label', '已复制段落链接');

            const timer = window.setTimeout(() => {
              buttonTimers.delete(button);
              resetAnchorButton(button);
            }, 1600);
            buttonTimers.set(button, timer);
          })
          .catch(() => {});
      },
      { signal },
    );
  }

  const progressBar = document.querySelector<HTMLElement>(
    '[data-reading-progress]',
  );
  const hasReadingProgress = Boolean(prose && progressBar);
  if (!hasReadingProgress && progressBar) {
    progressBar.style.transform = 'scaleX(0)';
  }

  const headings = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.doc-prose :is(h2, h3)[id], [data-doc-heading]',
    ),
  );
  const links = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('[data-docs-outline] a'),
  );
  const hasOutline = headings.length > 0 && links.length > 0;
  if (!hasOutline && !hasReadingProgress) return;

  const syncScrollState = () => {
    pendingFrame = 0;

    if (hasReadingProgress && progressBar) {
      const scrollable = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
      progressBar.style.transform = `scaleX(${ratio})`;
    }

    if (!hasOutline) return;

    let current = headings[0];
    const atEnd =
      window.scrollY > 0 &&
      Math.ceil(window.scrollY + window.innerHeight) >=
        document.documentElement.scrollHeight - 4;
    if (atEnd) {
      current = headings[headings.length - 1];
    } else {
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > 112) break;
        current = heading;
      }
    }
    for (const link of links) {
      if (decodeURIComponent(link.hash.slice(1)) === current.id)
        link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  };
  const queueSync = () => {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(syncScrollState);
  };
  window.addEventListener('scroll', queueSync, { passive: true, signal });
  window.addEventListener('resize', queueSync, { passive: true, signal });
  syncScrollState();
}

enhanceMarkdown();
document.addEventListener('astro:page-load', enhanceMarkdown);
document.addEventListener('astro:before-swap', () => {
  cleanup();
  resetReadingProgress();
});

export {};
