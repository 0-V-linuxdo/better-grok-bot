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
  function num(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  }

  // plugins/vpp-wider-chat/runtime.ts
  globalThis.BetterGrokBot?.define("vpp-wider-chat", (ctx) => {
    mountStyle(ctx, ["width"], () => {
      const w = num(ctx, "width", 64);
      return `.sand-transcript-row>*{max-width:min(100%,${w}rem)!important}`;
    });
    return {};
  });
})();
