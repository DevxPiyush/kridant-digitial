(() => {
  const overlay = document.querySelector(".page-transition");
  if (!overlay) return;

  const storageKey = "kridant-page-transition";
  const stripCount = 8;
  for (let index = 0; index < stripCount; index++) {
    const strip = document.createElement("div");
    strip.className = "transition-strip";
    strip.setAttribute("aria-hidden", "true");
    strip.style.left = `${(index * 100) / stripCount}%`;
    strip.style.width = `calc(${100 / stripCount}% + 1px)`;
    strip.style.setProperty("--delay", `${index * 35}ms`);
    overlay.prepend(strip);
  }
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const departureMs = 1895;
  let destination;

  function showTransition(phase, elapsed = 0) {
    overlay.style.setProperty("--elapsed", `-${elapsed}ms`);
    overlay.classList.add("is-active", phase);
    overlay.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-transitioning");
  }

  function finishArrival() {
    destination = null;
    overlay.classList.remove("is-active", "is-arriving", "is-leaving");
    overlay.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-transitioning");
  }

  overlay.addEventListener("animationend", (event) => {
    if (event.target !== overlay) return;
    if (event.animationName === "transition-reveal") finishArrival();
    if (event.animationName === "transition-cover" && destination) {
      window.location.assign(destination.href);
    }
  });

  // Capture the last rendered flight position, including time spent waiting
  // for the next document. A wall clock can skip frames during a slow load.
  window.addEventListener("pagehide", () => {
    if (!destination || !overlay.classList.contains("is-leaving")) return;
    const flight = overlay.querySelector(".transition-bird-wrap").getAnimations()
      .find((animation) => animation.animationName === "courier-flight");
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        href: destination.href,
        elapsed: flight?.currentTime ?? departureMs,
      }));
    } catch {
      // Navigation is already in progress.
    }
  });

  try {
    const pending = sessionStorage.getItem(storageKey);
    if (pending) sessionStorage.removeItem(storageKey);
    if (pending && !reduceMotion) {
      const { href, elapsed } = JSON.parse(pending);
      if (href === location.href && Number.isFinite(elapsed)) {
        // Resume immediately, even while the page's other scripts are loading.
        showTransition("is-arriving", Math.max(departureMs, elapsed));
      }
    }
  } catch (error) {
    console.error("Could not read the page transition state.", error);
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) finishArrival();
  });

  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    ) {
      return;
    }

    const link = event.target.closest("a[href]");
    if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

    if (reduceMotion || overlay.classList.contains("is-active")) return;
    destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;

    const homeLink = document.querySelector('.brand-lockup[href*="index.html"]');
    if (homeLink && destination.pathname === homeLink.pathname) return;

    event.preventDefault();
    const preload = document.createElement("link");
    preload.rel = "prefetch";
    preload.href = destination.href;
    document.head.append(preload);
    showTransition("is-leaving");
  });
})();
