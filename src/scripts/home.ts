const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const supportsFineHover = () =>
  window.matchMedia('(hover: hover) and (pointer: fine)').matches;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

let spotlightDispose: (() => void) | undefined;
let companionDispose: (() => void) | undefined;

function initHeroSpotlight() {
  spotlightDispose?.();
  spotlightDispose = undefined;

  if (prefersReducedMotion() || !supportsFineHover()) return;

  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const light = hero?.querySelector<HTMLElement>('[data-hero-light]');
  const ambient = hero?.querySelector<HTMLElement>('[data-hero-ambient]');
  if (!hero || !light || !ambient) return;

  const controller = new AbortController();
  const { signal } = controller;

  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let frame = 0;

  const tick = () => {
    currentX += (targetX - currentX) * 0.09;
    currentY += (targetY - currentY) * 0.09;

    light.style.transform = `translate3d(${currentX * 0.75}px, calc(-50% + ${currentY * 0.6}px), 0)`;
    ambient.style.transform = `translate3d(${currentX * 0.06}px, ${currentY * 0.035}px, 0)`;

    if (
      Math.abs(targetX - currentX) > 0.25 ||
      Math.abs(targetY - currentY) > 0.25
    ) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const reset = () => {
    targetX = 0;
    targetY = 0;
    schedule();
  };

  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const rect = hero.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientY > rect.bottom) {
      reset();
      return;
    }
    targetX = event.clientX - rect.left - rect.width * 0.5;
    targetY = event.clientY - rect.top - rect.height * 0.35;
    schedule();
  };

  window.addEventListener('pointermove', move, { passive: true, signal });
  document.documentElement.addEventListener('pointerleave', reset, { signal });
  window.addEventListener('blur', reset, { signal });
  window.addEventListener('resize', reset, { signal });

  spotlightDispose = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    controller.abort();
  };
}

function parseDialogueLines(el: HTMLElement): string[] {
  const raw = el.dataset.dialogueLines;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length > 0 &&
        parsed.every((item): item is string => typeof item === 'string')
      ) {
        return parsed;
      }
    } catch {
      /* 台词序列化异常时回退到单条文本 */
    }
  }
  const fallback = el.dataset.dialogueText || el.textContent?.trim() || '';
  return fallback ? [fallback] : [];
}

function initCompanionStage() {
  companionDispose?.();
  companionDispose = undefined;

  const assembly = document.querySelector<HTMLElement>(
    '[data-companion-assembly]',
  );
  if (!assembly) return;

  const visual = assembly.querySelector<HTMLElement>('[data-companion-visual]');
  const quote = assembly.querySelector<HTMLElement>('[data-companion-quote]');
  const dialogue = assembly.querySelector<HTMLElement>(
    '[data-companion-dialogue]',
  );
  const srText = assembly.querySelector<HTMLElement>('[data-companion-sr]');
  const pingBtn = assembly.querySelector<HTMLButtonElement>(
    '[data-companion-ping]',
  );

  const reduced = prefersReducedMotion();
  const canAnimate =
    !reduced && document.documentElement.hasAttribute('data-animate');
  const lines = dialogue ? parseDialogueLines(dialogue) : [];

  const controller = new AbortController();
  const { signal } = controller;

  let observer: IntersectionObserver | undefined;
  let delayTimer = 0;
  let thinkTimer = 0;
  let typeTimer = 0;
  let pingTimer = 0;
  let parallaxFrame = 0;
  let lineIndex = 0;
  let entered = false;

  const clearDialogueTimers = () => {
    window.clearTimeout(delayTimer);
    window.clearTimeout(thinkTimer);
    window.clearTimeout(typeTimer);
    delayTimer = 0;
    thinkTimer = 0;
    typeTimer = 0;
  };

  const stopTypingState = () => {
    quote?.removeAttribute('data-state');
    quote?.removeAttribute('data-typing');
    dialogue?.removeAttribute('data-typing');
  };

  const showDialogue = (index: number, withThinking: boolean) => {
    if (!dialogue || !quote || lines.length === 0) return;

    const line = lines[index] ?? lines[0];
    clearDialogueTimers();

    if (srText) srText.textContent = line.replace('\n', '');

    if (reduced) {
      stopTypingState();
      dialogue.textContent = line;
      return;
    }

    const startTyping = () => {
      quote.removeAttribute('data-state');
      quote.setAttribute('data-typing', '');
      dialogue.setAttribute('data-typing', '');

      const characters = Array.from(line);
      let cursor = 0;

      const step = () => {
        const ch = characters[cursor++];
        dialogue.textContent = characters.slice(0, cursor).join('');
        if (cursor >= characters.length) {
          stopTypingState();
          return;
        }
        typeTimer = window.setTimeout(
          step,
          /[，。！？、：；]/.test(ch) ? 170 : 58,
        );
      };

      step();
    };

    if (withThinking) {
      quote.dataset.state = 'thinking';
      quote.removeAttribute('data-typing');
      dialogue.removeAttribute('data-typing');
      dialogue.textContent = '';
      thinkTimer = window.setTimeout(startTyping, 420);
    } else {
      startTyping();
    }
  };

  const enterStage = (triggerInitialDialogue = true) => {
    if (entered) return;
    entered = true;
    observer?.disconnect();
    observer = undefined;
    assembly.dataset.companionReady = 'true';

    if (!canAnimate) {
      if (dialogue && lines[lineIndex]) {
        stopTypingState();
        dialogue.textContent = lines[lineIndex];
      }
      return;
    }

    if (triggerInitialDialogue) {
      delayTimer = window.setTimeout(() => {
        showDialogue(lineIndex, true);
      }, 320);
    }
  };

  if (!canAnimate) {
    enterStage(false);
  } else {
    if (dialogue) dialogue.textContent = '';

    const rect = assembly.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
      enterStage(true);
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            enterStage(true);
          }
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
      );
      observer.observe(assembly);

      assembly.addEventListener(
        'focusin',
        () => {
          enterStage(true);
        },
        { once: true, signal },
      );
    }
  }

  if (pingBtn && lines.length > 0) {
    pingBtn.addEventListener(
      'click',
      () => {
        if (!entered) enterStage(false);
        lineIndex = (lineIndex + 1) % lines.length;

        pingBtn.dataset.pinging = '';
        window.clearTimeout(pingTimer);
        pingTimer = window.setTimeout(() => {
          pingBtn.removeAttribute('data-pinging');
          pingTimer = 0;
        }, 220);

        showDialogue(lineIndex, !reduced);
      },
      { signal },
    );
  }

  if (visual && !reduced && supportsFineHover()) {
    let pendingPx = 0;
    let pendingPy = 0;

    const flushParallax = () => {
      parallaxFrame = 0;
      visual.style.setProperty('--px', pendingPx.toFixed(3));
      visual.style.setProperty('--py', pendingPy.toFixed(3));
    };

    const handleMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const rect = visual.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      pendingPx = clamp(
        ((event.clientX - rect.left) / rect.width - 0.5) * 2,
        -1,
        1,
      );
      pendingPy = clamp(
        ((event.clientY - rect.top) / rect.height - 0.5) * 2,
        -1,
        1,
      );
      visual.dataset.parallaxActive = '';

      if (!parallaxFrame) {
        parallaxFrame = requestAnimationFrame(flushParallax);
      }
    };

    const resetParallax = () => {
      cancelAnimationFrame(parallaxFrame);
      parallaxFrame = 0;
      visual.removeAttribute('data-parallax-active');
      visual.style.setProperty('--px', '0');
      visual.style.setProperty('--py', '0');
    };

    visual.addEventListener('pointermove', handleMove, {
      passive: true,
      signal,
    });
    visual.addEventListener('pointerleave', resetParallax, { signal });
    window.addEventListener('blur', resetParallax, { signal });
  }

  companionDispose = () => {
    clearDialogueTimers();
    window.clearTimeout(pingTimer);
    pingTimer = 0;
    cancelAnimationFrame(parallaxFrame);
    parallaxFrame = 0;
    observer?.disconnect();
    observer = undefined;
    controller.abort();
    pingBtn?.removeAttribute('data-pinging');
    visual?.removeAttribute('data-parallax-active');
  };
}

function initHome() {
  initHeroSpotlight();
  initCompanionStage();
}

function cleanupHome() {
  spotlightDispose?.();
  spotlightDispose = undefined;
  companionDispose?.();
  companionDispose = undefined;
}

document.addEventListener('astro:page-load', initHome);
document.addEventListener('astro:before-swap', cleanupHome);

export {};
