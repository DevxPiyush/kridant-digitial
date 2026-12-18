(() => {
  const root = document.documentElement;
  const browser = matchMedia("(prefers-color-scheme: dark)");
  const key = "kridant-theme";
  let toggle;
  let preference;

  function applyTheme() {
    const dark = preference ? preference === "dark" : browser.matches;
    root.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0e1120" : "#faf8f5";
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(dark));
      toggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
    }
  }

  function revealTheme() {
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      applyTheme();
      return;
    }

    const { left, top, width, height } = toggle.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    // The farthest corner determines the radius on both portrait and wide screens.
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty("--bubble-center", `${x}px ${y}px`);
    root.style.setProperty("--bubble-radius", `${Math.ceil(radius)}px`);
    document.startViewTransition(applyTheme);
  }

  function syncTheme() {
    try {
      preference = localStorage.getItem(key);
    } catch {
      // Keep the in-memory selection when storage is unavailable.
    }
    applyTheme();
  }

  syncTheme();
  browser.addEventListener("change", applyTheme);
  window.addEventListener("pageshow", syncTheme);
  window.addEventListener("storage", syncTheme);

  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "theme-toggle";
    toggle.setAttribute("aria-label", "Dark mode");
    toggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
      <path class="moon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>
      <g class="sun"><circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g>
    </svg>`;
    document.querySelector("#nav .nav-toggle").before(toggle);
    applyTheme();
    toggle.addEventListener("click", () => {
      preference = (preference || root.dataset.theme) === "dark" ? "light" : "dark";
      revealTheme();
      try {
        localStorage.setItem(key, preference);
      } catch {
        // Switching still works for this page.
      }
    });
  });
})();
