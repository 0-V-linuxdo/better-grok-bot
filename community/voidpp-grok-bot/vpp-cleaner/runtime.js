(() => {
  // sdk/dom.ts
  function mountStyle(ctx, keys, css) {
    const el = document.createElement("style");
    el.dataset.vpp = ctx.id;
    const paint = () => {
      el.textContent = css();
    };
    paint();
    document.documentElement.append(el);
    for (const key of keys)
      ctx.settings.subscribe(key, paint);
  }
  function bool(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "boolean" ? v : fallback;
  }
  function observe(root, fn) {
    let ticking = false;
    const run = () => {
      ticking = false;
      fn();
    };
    run();
    const mo = new MutationObserver(() => {
      if (ticking)
        return;
      ticking = true;
      requestAnimationFrame(run);
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }

  // plugins/vpp-cleaner/runtime.ts
  var UPGRADE = /upgrade plan|upgrade\b|super\s*grok|subscribe|billing/i;
  var MOBILE = /get grok bot for mobile|download (the )?mobile app/i;
  function hide(el) {
    if (!(el instanceof HTMLElement))
      return;
    if (el.dataset.vppCleaner === "1")
      return;
    el.dataset.vppCleaner = "1";
    el.style.setProperty("display", "none", "important");
  }
  function sweep(ctx) {
    const upgrade = bool(ctx, "hideUpgrade", true);
    const mobile = bool(ctx, "hideMobilePromo", true);
    if (!upgrade && !mobile)
      return;
    const nodes = document.querySelectorAll("[role=menuitem],[role=menuitemcheckbox], [role=menu] a, [role=menu] button");
    for (const el of nodes) {
      const t = `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`;
      if (upgrade && UPGRADE.test(t))
        hide(el);
      if (mobile && MOBILE.test(t))
        hide(el);
    }
  }
  globalThis.BetterGrokBot?.define("vpp-cleaner", (ctx) => {
    mountStyle(ctx, ["hideUnifyUpsell"], () => {
      if (!bool(ctx, "hideUnifyUpsell", true))
        return "";
      return `[data-sand-unify-upsell]{display:none!important}`;
    });
    observe(document.documentElement, () => sweep(ctx));
    ctx.settings.subscribe("hideUpgrade", () => sweep(ctx));
    ctx.settings.subscribe("hideMobilePromo", () => sweep(ctx));
    return {};
  });
})();
