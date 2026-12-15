const reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches;

let observer: IntersectionObserver | undefined;
let controller: AbortController | undefined;

function cleanup() {
  observer?.disconnect();
  observer = undefined;
  controller?.abort();
  controller = undefined;
}

function initReveals() {
  cleanup();
  const root = document.documentElement;
  root.dataset.motionReady = '';

  const targets = Array.from(
    document.querySelectorAll<HTMLElement>('[data-reveal]'),
  );
  if (reducedMotion || !root.hasAttribute('data-animate')) {
    targets.forEach((el) => el.setAttribute('data-reveal', 'visible'));
    return;
  }

  root.classList.add('motion');
  if (!targets.length) return;

  controller = new AbortController();
  const { signal } = controller;

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        el.setAttribute('data-reveal', 'visible');
        observer?.unobserve(el);
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.01 },
  );

  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      el.setAttribute('data-reveal', 'visible');
      return;
    }
    observer?.observe(el);
    el.addEventListener(
      'focusin',
      () => {
        el.setAttribute('data-reveal', 'visible');
        observer?.unobserve(el);
      },
      { once: true, signal },
    );
  });
}

document.addEventListener('astro:page-load', initReveals);
document.addEventListener('astro:before-swap', cleanup);

export {};
