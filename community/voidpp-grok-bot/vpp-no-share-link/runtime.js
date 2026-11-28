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

  // plugins/vpp-no-share-link/runtime.ts
  globalThis.BetterGrokBot?.define("vpp-no-share-link", (ctx) => {
    mountStyle(ctx, ["hideShare"], () => {
      if (!bool(ctx, "hideShare", true))
        return "";
      return `.sand-chat-header__controls button[aria-label="Share"],.sand-chat-header__controls button[aria-label="Share Project"],.sand-chat-header__controls button[aria-label="Create share link"]{display:none!important}`;
    });
    return {};
  });
})();
