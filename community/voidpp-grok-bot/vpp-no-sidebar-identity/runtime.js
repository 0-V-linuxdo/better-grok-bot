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

  // plugins/vpp-no-sidebar-identity/runtime.ts
  var ACCOUNT_TRIGGERS = "[data-sidebar-account-pill], .sand-agents-sidebar__account button, .sand-kit-user-profile button";
  globalThis.BetterGrokBot?.define("vpp-no-sidebar-identity", (ctx) => {
    mountStyle(ctx, ["hideName"], () => {
      if (!bool(ctx, "hideName", true))
        return "";
      return `[data-sidebar-account-pill]>span:not(.sand-kit-base-avatar){display:none!important}`;
    });
    observe(document.documentElement, () => {
      if (!bool(ctx, "hideName", true))
        return;
      for (const el of document.querySelectorAll(ACCOUNT_TRIGGERS)) {
        if (el.getAttribute("title"))
          el.removeAttribute("title");
      }
    });
    return {};
  });
})();
