(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const loader = document.querySelector("#loader");
  const cursor = document.querySelector(".custom-cursor");
  const revealItems = [...document.querySelectorAll(".reveal")];
  const scrollContainer = document.querySelector("[data-scroll-container]");
  let locomotiveScroll = null;

  function scrollToAnchor(scroll, target, immediate = false) {
    // Measure layout coordinates without the animated transforms on headings and sections.
    let y = 0;
    for (let element = target; element && element !== scrollContainer; element = element.offsetParent) {
      y += element.offsetTop;
    }
    const header = document.querySelector("#nav").offsetHeight + (document.querySelector(".chapters")?.offsetHeight || 0);
    scroll.scrollTo(target.id === "top" ? 0 : Math.max(0, y - header),
      immediate ? { duration: 0, disableLerp: true } : {});
  }

  function initializeLocomotiveScroll() {
    // Native scrolling already handles anchors and scroll-padding on phones and tablets.
    if (!scrollContainer || reduceMotion || typeof LocomotiveScroll === "undefined" ||
        matchMedia("(max-width: 1023px), (pointer: coarse)").matches) return null;

    const scroll = new LocomotiveScroll({
      el: scrollContainer,
      smooth: true,
      lerp: 0.14,
      multiplier: 1.25,
      getDirection: true,
      resetNativeScroll: true,
      scrollFromAnywhere: true,
      smartphone: { smooth: false },
      tablet: { smooth: false },
    });

    if (!document.documentElement.classList.contains("has-scroll-smooth")) {
      scroll.destroy();
      return null;
    }

    if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.scrollerProxy(scrollContainer, {
        scrollTop(value) {
          if (arguments.length) {
            scroll.scrollTo(value, { duration: 0, disableLerp: true });
          }
          return scroll.scroll.instance.scroll.y;
        },
        getBoundingClientRect() {
          return {
            top: 0,
            left: 0,
            width: window.innerWidth,
            height: window.innerHeight,
          };
        },
        pinType: scrollContainer.style.transform ? "transform" : "fixed",
      });
      ScrollTrigger.defaults({ scroller: scrollContainer });
      scroll.on("scroll", ScrollTrigger.update);
      ScrollTrigger.addEventListener("refresh", () => scroll.update());
    }

    window.addEventListener(
      "load",
      () => {
        requestAnimationFrame(() => {
          scroll.update();
          const target = document.getElementById(location.hash.slice(1));
          if (target && scrollContainer.contains(target)) scrollToAnchor(scroll, target, true);
        });
      },
      { once: true },
    );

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

      const link = event.target.closest('a[href^="#"]');
      const target = link && document.getElementById(link.hash.slice(1));
      if (!target || !scrollContainer.contains(target)) return;

      event.preventDefault();
      if (window.location.hash !== link.hash) {
        window.history.pushState(null, "", link.hash);
      }
      // Give Tab a starting point in the destination, as native fragment navigation does.
      const destination = target.id === "top" ? document.querySelector("#main") : target;
      if (!destination.hasAttribute("tabindex")) destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
      scrollToAnchor(scroll, target);
    });

    window.addEventListener("popstate", () => {
      const target = document.getElementById(location.hash.slice(1));
      if (!location.hash) scroll.scrollTo(0);
      else if (target && scrollContainer.contains(target)) scrollToAnchor(scroll, target);
    });

    // A transformed page cannot rely on the browser to scroll to an invalid field.
    scrollContainer.addEventListener("focusin", (event) => {
      const field = event.target;
      if (!field.matches("input, textarea, select")) return;
      const box = field.getBoundingClientRect();
      if (box.top < parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
          box.bottom > innerHeight) {
        scrollToAnchor(scroll, field.closest("label") || field, true);
      }
    });

    // Keep editor navigation and nested scrolling inside the field.
    scrollContainer.addEventListener("keydown", (event) => {
      if ((event.target.matches("input, textarea, select") &&
           ["Home", "End", "PageUp", "PageDown"].includes(event.key)) ||
          (event.target.matches("summary") && event.key === " ")) {
        event.stopPropagation();
      }
    });
    scrollContainer.addEventListener("wheel", (event) => {
      const field = event.target;
      if (!field.matches("textarea")) return;
      const canScroll = event.deltaY < 0 ? field.scrollTop > 0 :
        field.scrollTop + field.clientHeight < field.scrollHeight - 1;
      if (canScroll) event.stopPropagation();
    }, { passive: true });

    // Keep the scroll limit current after fonts, accordions and form responses resize the page.
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => scroll.update());
      observer.observe(scrollContainer);
    }

    return scroll;
  }

  locomotiveScroll = initializeLocomotiveScroll();

  if (document.querySelector(".chapters")) {
    const links = Array.from(document.querySelectorAll(".chapters a"));
    const chapters = links.map(link => document.querySelector(link.hash));
    let current;
    function updateChapter() {
      const active = chapters.filter(section => section.getBoundingClientRect().top <= innerHeight * 0.4).pop() || chapters[0];
      if (active === current) return;
      current = active;
      links.forEach((link, i) => {
        if (active === chapters[i]) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
    if (locomotiveScroll) locomotiveScroll.on("scroll", updateChapter);
    else window.addEventListener("scroll", updateChapter, { passive: true });
    window.addEventListener("resize", updateChapter);
    updateChapter();
  }

  function initializeMobileNavigation() {
    const nav = document.querySelector("#nav");
    const toggle = nav?.querySelector(".nav-toggle");
    const menu = nav?.querySelector("#nav-part2");
    if (!nav || !toggle || !menu) return;

    function setMenuOpen(isOpen) {
      nav.classList.toggle("nav-open", isOpen);
      document.body.classList.toggle("menu-open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
      if (locomotiveScroll) {
        if (isOpen) locomotiveScroll.stop();
        else locomotiveScroll.start();
      }
    }

    toggle.addEventListener("click", () => {
      const isOpen = toggle.getAttribute("aria-expanded") !== "true";
      setMenuOpen(isOpen);
      if (isOpen) menu.querySelector("a[href]")?.focus({ preventScroll: true });
    });

    menu.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("a[href]")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("click", (event) => {
      if (toggle.getAttribute("aria-expanded") === "true" && !nav.contains(event.target)) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenuOpen(false);
        toggle.focus();
      }
    });

    nav.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !nav.contains(event.relatedTarget) && nav.classList.contains("nav-open")) {
        setMenuOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760 && nav.classList.contains("nav-open")) setMenuOpen(false);
    });
  }

  initializeMobileNavigation();

  function startPageMotion() {
    if (reduceMotion || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
    gsap.registerPlugin(ScrollTrigger);
    document.body.classList.add("has-motion");

    gsap.to(".scroll-progress", {
      scaleX: 1,
      ease: "none",
      scrollTrigger: { start: 0, end: "max", scrub: 0.25 },
    });

    const fields = document.querySelectorAll(".contact-form label");
    if (fields.length) {
      gsap.from(fields, {
        y: 16, opacity: 0.65, duration: 0.48, stagger: 0.06, ease: "power3.out",
        scrollTrigger: { trigger: ".contact-form", start: "top 85%", once: true },
      });
    }
  }

  // Start the headline as the first strips lift, even on a slow document load.
  function heroDelay() {
    const curtain = document.querySelector(".page-transition.is-arriving");
    const elapsed = curtain?.getAnimations()[0]?.currentTime ?? 0;
    return curtain ? Math.max(0, 0.94 - elapsed / 1000) : 0;
  }

  function startLoader() {
    // The logo and footer links on inner pages both point to index.html#top.
    const section = document.getElementById(location.hash.slice(1));
    const enteringSection = section && section.id !== "top" && scrollContainer?.contains(section);
    if (typeof gsap === "undefined" || reduceMotion || enteringSection) {
      loader?.remove();
      return;
    }

    const stripCount = 8;
    const strips = Array.from({ length: stripCount }, (_, index) => {
      const strip = document.createElement("div");
      strip.className = "loader-strip";
      strip.setAttribute("aria-hidden", "true");
      strip.style.left = `${(index * 100) / stripCount}%`;
      strip.style.width = `calc(${100 / stripCount}% + 1px)`;
      loader.prepend(strip);
      return strip;
    });
    const brand = loader.querySelector(".loader-brand");
    const word = brand.textContent.trim();
    const symbols = "01#%&*+/<>{}[]!?@$";
    const count = loader.querySelector("#load-count");
    const status = loader.querySelector(".loader-status");
    const meter = document.createElement("span");
    meter.className = "loader-meter";
    loader.querySelector(".loader-bottom").prepend(meter);

    brand.replaceChildren();
    const cells = Array.from(word, (letter, index) => {
      const cell = document.createElement("span");
      cell.className = "loader-cell";
      cell.textContent = symbols[index];
      brand.append(cell);
      return cell;
    });

    // Measure the final typeset word so narrow letters like I close their gaps.
    const wordmark = document.createElement("span");
    wordmark.className = "loader-wordmark";
    wordmark.textContent = word;
    brand.append(wordmark);
    const range = document.createRange();
    const offsets = cells.map((cell, index) => {
      range.setStart(wordmark.firstChild, index);
      range.setEnd(wordmark.firstChild, index + 1);
      const glyph = range.getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return ((glyph.left + glyph.right - box.left - box.right) / 2) / box.width * 100;
    });

    loader.classList.add("loader-with-strips");
    const counter = { value: 0 };
    let lastTick = -1;
    gsap.set(".hero-title .hero", { clipPath: "inset(-15% -10% -15% -10%)" });
    const timeline = gsap.timeline({ onComplete: () => loader.remove() });
    timeline
      .from(cells, { yPercent: 45, opacity: 0, stagger: 0.035, duration: 0.28, ease: "power3.out" })
      .to(meter, { scaleX: 1, duration: 1.07, ease: "none" }, 0)
      .to(counter, {
        value: 100,
        duration: 1.07,
        ease: "none",
        onUpdate: () => {
          count.textContent = String(Math.floor(counter.value)).padStart(2, "0");
          // Scramble at a readable rate independently of the display refresh rate.
          const tick = Math.floor(counter.value / 6);
          if (tick === lastTick) return;
          lastTick = tick;
          cells.forEach((cell, index) => {
            if (cell.classList.contains("is-locked")) return;
            const symbol = symbols[(tick * 7 + index * 5) % symbols.length];
            cell.textContent = symbol;
            cell.dataset.hex = symbol.charCodeAt(0).toString(16).toUpperCase();
          });
        },
      }, 0);

    cells.forEach((cell, index) => {
      const lockTime = 0.28 + index * 0.08;
      timeline.call(() => {
        cell.textContent = word[index];
        cell.dataset.hex = word.charCodeAt(index).toString(16).toUpperCase();
        cell.classList.add("is-locked");
      }, [], lockTime)
        .fromTo(cell, { scale: 0.75 }, { scale: 1, duration: 0.22, ease: "back.out(2)", immediateRender: false }, lockTime);
    });

    timeline
      .to(cells, {
        xPercent: (index) => offsets[index],
        duration: 0.32,
        ease: "power3.inOut",
      }, 0.73)
      .call(() => {
        brand.replaceChildren(wordmark);
        brand.classList.add("is-decoded");
        status.textContent = "Ready";
      }, [], 1.05)
      .to(strips, {
        yPercent: -100,
        duration: 0.52,
        stagger: { each: 0.035, from: "start" },
        ease: "power4.inOut",
      }, 1.07)
      .to(brand, { yPercent: -42, opacity: 0, duration: 0.22, ease: "power2.in" }, 1.25)
      .to(loader.querySelectorAll(".loader-terminal, .loader-bottom"), {
        opacity: 0, duration: 0.16,
      }, 1.28)
      .from("#nav", { y: -25, opacity: 0, duration: 0.35, clearProps: "transform" }, "-=0.2")
      .from(
        ".hero-kicker",
        { opacity: 0, duration: 0.28, ease: "power3.out" },
        "-=0.3",
      )
      .from(
        ".hero-title .hero",
        {
          yPercent: 42,
          clipPath: "inset(0% -10% 105% -10%)",
          opacity: 0,
          clearProps: "clipPath,transform,opacity",
          stagger: 0.045,
          duration: 0.6,
          ease: "expo.out",
        },
        "-=0.22",
      )
      .from(".hero-foot", { y: 14, opacity: 0, duration: 0.28, ease: "power3.out" }, "-=0.28")
      .from(".hello-doodle", { xPercent: 85, opacity: 0, duration: 0.4, ease: "power3.out" }, "-=0.35");
  }

  function startScrollAnimations() {
    if (reduceMotion || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;

    gsap.registerPlugin(ScrollTrigger);
    const contactHero = document.querySelector(".contact-hero");
    if (contactHero) {
      gsap.fromTo(contactHero.children, { y: 32, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.76, stagger: 0.075, delay: heroDelay(), ease: "power4.out",
      });
    }

    // Animate only when the content enters the viewport. A missed trigger
    // must leave the original layout readable, including on anchor jumps.
    if (document.body.matches(".home-page, .brief-page")) {
      ScrollTrigger.batch("#main .reveal, #main .benefit", {
        start: "top bottom",
        once: true,
        batchMax: 4,
        onEnter: (items) => {
          const visible = items.filter((item) => item.getBoundingClientRect().bottom > 0);
          if (!visible.length) return;
          gsap.from(visible, {
            y: 24,
            opacity: 0.72,
            stagger: 0.05,
            duration: 0.55,
            ease: "power3.out",
            clearProps: "opacity",
          });
        },
      });
    } else {
      revealItems.filter((item) => !item.closest(".contact-hero")).forEach((element) => {
        gsap.from(element, {
          opacity: 0.7, duration: 0.48, ease: "power3.out",
          scrollTrigger: { trigger: element, start: "top 88%", once: true },
        });
      });
    }

    if (document.querySelector(".story-section")) {
      const storyTimeline = gsap.timeline({
        scrollTrigger: {
          trigger: ".story-section",
          start: "top 75%",
          end: "bottom 45%",
          scrub: 0.45,
        },
      });
      storyTimeline
        .to(".story-progress span", { scaleX: 1, ease: "none" }, 0)
        .to(".story-stamp", { rotation: 375, ease: "none" }, 0);
    }

    if (
      document.querySelector(".marquee-section") &&
      document.querySelector(".elem") &&
      document.querySelector(".elem2")
    ) {
      const forwardTicker = gsap.to(".elem", {
        xPercent: -50,
        duration: 40,
        ease: "none",
        repeat: -1,
      });
      const reverseTicker = gsap.fromTo(
        ".elem2",
        { xPercent: -50 },
        { xPercent: 0, duration: 44, ease: "none", repeat: -1 },
      );

      ScrollTrigger.create({
        trigger: ".marquee-section",
        start: "top bottom",
        end: "bottom top",
        onUpdate: (trigger) => {
          const speed = 1 + Math.min(Math.abs(trigger.getVelocity()) / 3000, 0.6);
          gsap.to([forwardTicker, reverseTicker], { timeScale: speed, duration: 0.25, overwrite: true });
        },
        onLeave: () => gsap.to([forwardTicker, reverseTicker], { timeScale: 1, duration: 0.35 }),
        onLeaveBack: () => gsap.to([forwardTicker, reverseTicker], { timeScale: 1, duration: 0.35 }),
      });
    }

    const brief = document.querySelector("#questions");
    if (brief) animateBrandBrief(brief);
  }

  function animateBrandBrief(brief) {
    function showQuestions(list) {
      gsap.fromTo(list.children, { x: -14, opacity: 0.25 }, {
        x: 0, opacity: 1, duration: 0.32, stagger: 0.045,
        ease: "power3.out", overwrite: "auto", clearProps: "transform,opacity",
      });
    }

    // Start each part on entry so deep links and fast scrolling keep their content.
    ScrollTrigger.batch(brief.querySelectorAll(".section-heading > *, summary, .process-note > *"), {
      start: "top 96%",
      once: true,
      onEnter: (items) => {
        gsap.from(items, {
          y: 22, opacity: 0.45, stagger: 0.065, duration: 0.52,
          ease: "power3.out", clearProps: "transform,opacity",
        });
      },
    });

    brief.querySelectorAll(".question-group").forEach((group) => {
      const summary = group.querySelector("summary");
      const list = group.querySelector("ol");
      let expanded = group.open;
      if (expanded) {
        ScrollTrigger.create({
          trigger: summary, start: "top 90%", once: true,
          onEnter: () => { if (expanded) showQuestions(list); },
        });
      }

      summary.addEventListener("click", (event) => {
        event.preventDefault();
        expanded = !expanded;
        // Reversing mid-animation should continue from the current height.
        const height = group.open ? list.getBoundingClientRect().height : 0;
        group.open = true;
        group.classList.toggle("is-closing", !expanded);
        if (expanded) showQuestions(list);
        gsap.fromTo(list, { height, overflow: "hidden" }, {
          height: expanded ? "auto" : 0,
          duration: expanded ? 0.46 : 0.32,
          ease: expanded ? "power3.out" : "power2.inOut",
          overwrite: true,
          onComplete: () => {
            group.open = expanded;
            group.classList.remove("is-closing");
            gsap.set(list, { clearProps: "height,overflow" });
            ScrollTrigger.refresh();
          },
        });
      });
    });
  }

  function startCursor() {
    if (!cursor || reduceMotion || typeof gsap === "undefined" ||
        !matchMedia("(any-pointer: fine)").matches) return;

    // Blend the pointer directly with the page, keeping the label independent.
    const pointer = cursor.querySelector(".cursor-symbol");
    pointer.setAttribute("aria-hidden", "true");
    pointer.innerHTML = `
      <svg viewBox="0 0 40 40" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round">
        <path class="cursor-frame" d="M4 13V9Q4 4 9 4H13M27 4H31Q36 4 36 9V13M36 27V31Q36 36 31 36H27M13 36H9Q4 36 4 31V27"/>
        <circle class="cursor-dot" cx="20" cy="20" r="3" fill="white"/>
        <path class="cursor-arrow" d="M13 27L27 13M15 13H27V25" stroke-width="3"/>
      </svg>`;
    cursor.after(pointer);

    gsap.set(cursor, { xPercent: -50, yPercent: -50 });
    const moveX = gsap.quickTo(cursor, "x", { duration: 0.085, ease: "power3.out" });
    const moveY = gsap.quickTo(cursor, "y", { duration: 0.085, ease: "power3.out" });
    const rotate = gsap.quickTo(cursor, "rotation", { duration: 0.22, ease: "power3.out" });
    let previousX = 0;
    let hasMoved = false;

    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || event.target.closest?.("input, textarea, select, [contenteditable=true]")) {
        document.body.classList.remove("has-custom-cursor");
        cursor.style.visibility = pointer.style.visibility = "hidden";
        hasMoved = false;
        return;
      }
      if (!hasMoved) {
        gsap.set(cursor, { x: event.clientX, y: event.clientY });
        document.body.classList.add("has-custom-cursor");
      }
      cursor.classList.toggle("flip-label", event.clientX > innerWidth - 155);
      cursor.classList.toggle("label-above", event.clientY > innerHeight - 85);
      const deltaX = hasMoved ? event.clientX - previousX : 0;
      previousX = event.clientX;
      hasMoved = true;
      moveX(event.clientX);
      moveY(event.clientY);
      pointer.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0) translate(-50%, -50%)`;
      rotate(Math.max(-10, Math.min(10, deltaX * 0.3)));
      cursor.style.visibility = pointer.style.visibility = "visible";
    });

    function hideCursor() {
      document.body.classList.remove("has-custom-cursor");
      pointer.classList.remove("is-pressed");
      hasMoved = false;
      cursor.style.visibility = pointer.style.visibility = "hidden";
      cursor.classList.remove("is-active", "is-card");
      gsap.to(cursor, { rotation: 0, scale: 1, duration: 0.25, ease: "power2.out" });
    }

    document.documentElement.addEventListener("pointerleave", hideCursor);
    window.addEventListener("blur", hideCursor);
    window.addEventListener("pointercancel", hideCursor);
    window.addEventListener("pointerdown", () => {
      pointer.classList.add("is-pressed");
      gsap.to(cursor, { scale: 0.78, duration: 0.12, ease: "power2.out" });
    });
    window.addEventListener("pointerup", () => {
      pointer.classList.remove("is-pressed");
      gsap.to(cursor, { scale: cursor.classList.contains("is-active") ? 1.08 : 1, duration: 0.2, ease: "back.out(2)" });
    });

    document.querySelectorAll("a, button, summary, [data-cursor]").forEach((element) => {
      element.addEventListener("pointerenter", () => {
        const isCard = element.matches(".service-card, .benefit");
        const label = element.getAttribute("data-cursor") ||
          (element.matches("summary") ? (element.parentElement.open ? "close" : "open") :
            element.matches(".theme-toggle") ? "theme" : isCard ? "explore" : "go ↗");
        const labelElement = cursor.querySelector(".cursor-label");
        if (labelElement) labelElement.textContent = label;
        cursor.classList.add("is-active");
        cursor.classList.toggle("is-card", isCard);
        gsap.to(cursor, { rotation: 0, scale: 1.08, duration: 0.24, ease: "back.out(2)" });
      });
      element.addEventListener("pointerleave", () => {
        cursor.classList.remove("is-active");
        cursor.classList.remove("is-card");
        gsap.to(cursor, { scale: 1, duration: 0.24, ease: "power2.out" });
      });
    });

    if (!finePointer) return;
    document.querySelectorAll("[data-bounce]").forEach((circle) => {
      circle.addEventListener("pointerenter", () => {
        gsap.killTweensOf(circle, "y");
        gsap
          .timeline()
          .to(circle, { y: 9, duration: 0.11, ease: "power2.in" })
          .to(circle, { y: -4, duration: 0.14, ease: "power3.out" })
          .to(circle, { y: 0, duration: 0.42, ease: "bounce.out" });
      });
    });

    document.querySelectorAll(".service-card").forEach((card) => {
      const tiltX = gsap.quickTo(card, "rotationX", { duration: 0.3, ease: "power3.out" });
      const tiltY = gsap.quickTo(card, "rotationY", { duration: 0.3, ease: "power3.out" });
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        const rotateY = ((event.clientX - rect.left) / rect.width - 0.5) * 7;
        const rotateX = ((event.clientY - rect.top) / rect.height - 0.5) * -7;
        tiltX(rotateX);
        tiltY(rotateY);
      });
      card.addEventListener("pointerleave", () => {
        tiltX(0);
        tiltY(0);
      });
    });

    document.querySelectorAll(".benefit, .story-beat").forEach((block, index) => {
      block.addEventListener("pointerenter", () => {
        gsap.to(block, {
          y: -7,
          rotation: index % 2 ? 0.8 : -0.8,
          scale: 1.015,
          duration: 0.2,
          ease: "power3.out",
        });
      });
      block.addEventListener("pointerleave", () => {
        gsap.to(block, {
          y: 0,
          rotation: 0,
          scale: 1,
          duration: 0.42,
          ease: "elastic.out(1, 0.55)",
        });
      });
    });

    document.querySelectorAll("[data-magnetic]").forEach((element) => {
      const followX = gsap.quickTo(element, "x", { duration: 0.36, ease: "power3.out" });
      const followY = gsap.quickTo(element, "y", { duration: 0.36, ease: "power3.out" });
      element.addEventListener("pointermove", (event) => {
        const rect = element.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * 0.16;
        const y = (event.clientY - rect.top - rect.height / 2) * 0.16;
        followX(x);
        followY(y);
      });
      element.addEventListener("pointerleave", () => {
        followX(0);
        followY(0);
      });
    });
  }

  function startExploreAnimations() {
    if (reduceMotion || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;

    gsap.registerPlugin(ScrollTrigger);
    const delay = heroDelay();
    gsap.from("#nav", {
      delay,
      y: -16,
      opacity: 0,
      duration: 0.45,
      ease: "power3.out",
      clearProps: "transform",
    });
    gsap.fromTo(
      ".explore-hero .section-index, .explore-hero .hello-doodle, .explore-hero h1, .explore-intro, .explore-hero-foot",
      { y: 24, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.6,
        stagger: 0.08,
        ease: "power3.out",
        delay: delay + 0.12,
      },
    );
    gsap.fromTo(
      ".explore-index a",
      { y: 18, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.45,
        stagger: 0.045,
        ease: "power3.out",
        delay: delay + 0.35,
      },
    );

    revealItems.forEach((element) => {
      gsap.fromTo(
        element,
        { opacity: 0.7 },
        {
          opacity: 1,
          duration: 0.6,
          ease: "power3.out",
          scrollTrigger: { trigger: element, start: "top 88%", once: true },
        },
      );
    });

    gsap.utils.toArray(".explore-chapter").forEach((chapter, index) => {
      const copy = chapter.querySelectorAll(".chapter-meta, .chapter-copy h2, .chapter-intro, .process-steps li");
      gsap.fromTo(
        copy,
        { y: 22, opacity: 0.65 },
        {
          y: 0,
          opacity: 1,
          duration: 0.56,
          stagger: 0.065,
          ease: "power3.out",
          scrollTrigger: { trigger: chapter, start: "top 82%", once: true },
        },
      );

      const visual = chapter.querySelector(".explore-visual");
      if (!visual) return;

      const visualTimeline = gsap.timeline({
        scrollTrigger: { trigger: visual, start: "top 84%", once: true },
      });
      visualTimeline.fromTo(
        visual,
        { y: 34, rotation: index % 2 ? 2 : -2, scale: 0.97, opacity: 0.7 },
        {
          y: 0,
          rotation: 0,
          scale: 1,
          opacity: 1,
          duration: 0.7,
          ease: "power3.out",
        },
      );

      const visualParts = visual.querySelectorAll(
        ".visual-caption, .visual-note, .constellation-node, .constellation-core, .map-point, .week-day, .story-frame, .ugc-screen, .portfolio-page, .loop-node, .loop-center, .strategy-layer, .plan-module, .plan-next, .diagram-node, .diagram-chip, .diagram-bar, .diagram-step, .brand-wordmark, .brand-tone span, .brand-swatches i, .calendar-day, .calendar-lane, .content-pillars span, .route-arrow, .film-frame, .seo-stage, .chart-row, .chart-bar, .automation-branches",
      );
      if (visualParts.length) {
        visualTimeline.fromTo(
          visualParts,
          { y: 15, scale: 0.94, opacity: 0.65 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.46,
            stagger: 0.035,
            ease: "power3.out",
          },
          "-=0.28",
        );
      }
    });

    const closingElements = gsap.utils.toArray(
      ".explore-close > *, .service-outcome > *",
    );
    if (closingElements.length) {
      gsap.fromTo(
        closingElements,
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.56,
          stagger: 0.09,
          ease: "power3.out",
          scrollTrigger: { trigger: closingElements[0].parentElement, start: "top 82%", once: true },
        },
      );
    }

    const footerElements = gsap.utils.toArray(".explore-footer > *");
    if (footerElements.length) {
      gsap.fromTo(
        footerElements,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.48,
          stagger: 0.08,
          ease: "power3.out",
          scrollTrigger: { trigger: ".explore-footer", start: "top 92%", once: true },
        },
      );
    }
  }

  if (loader) startLoader();
  startPageMotion();
  if (document.body.classList.contains("explore-page")) startExploreAnimations();
  else startScrollAnimations();

  // Theme controls are added by theme.js on DOMContentLoaded.
  document.addEventListener("DOMContentLoaded", startCursor, { once: true });
})();
