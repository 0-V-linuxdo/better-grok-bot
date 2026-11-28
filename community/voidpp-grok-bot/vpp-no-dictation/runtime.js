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

  // plugins/vpp-no-dictation/runtime.ts
  globalThis.BetterGrokBot?.define("vpp-no-dictation", (ctx) => {
    mountStyle(ctx, ["hideMic"], () => {
      if (!bool(ctx, "hideMic", true))
        return "";
      return `.sand-prompt-mic,.sand-prompt-ghost-mic-seat{display:none!important}`;
    });
    return {};
  });
})();
