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

  // plugins/vpp-user-quotes/runtime.ts
  var SEL = ".sand-transcript-row[data-role='user'] [data-docs-blockquote],.sand-transcript-row[data-role='user'] blockquote";
  globalThis.BetterGrokBot?.define("vpp-user-quotes", (ctx) => {
    mountStyle(ctx, ["italic", "quotes"], () => {
      const italic = bool(ctx, "italic", true);
      const marks = bool(ctx, "quotes", false);
      const rules = [
        `${SEL}{margin:0!important;border-inline-start:0.25rem solid var(--cursor-text-secondary,var(--cursor-text-primary))!important;padding-inline-start:0.75rem!important}`
      ];
      if (italic)
        rules.push(`${SEL}{font-style:italic!important}`);
      if (!marks)
        rules.push(`${SEL}{quotes:none!important}`, `${SEL}::before,${SEL}::after{content:none!important}`);
      return rules.join("");
    });
    return {};
  });
})();
