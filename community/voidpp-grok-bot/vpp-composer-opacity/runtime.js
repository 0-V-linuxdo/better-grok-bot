(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  function __accessProp(key) {
    return this[key];
  }
  var __toCommonJS = (from) => {
    var entry = (__moduleCache ??= new WeakMap).get(from), desc;
    if (entry)
      return entry;
    entry = __defProp({}, "__esModule", { value: true });
    if (from && typeof from === "object" || typeof from === "function") {
      for (var key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(entry, key))
          __defProp(entry, key, {
            get: __accessProp.bind(from, key),
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
          });
    }
    __moduleCache.set(from, entry);
    return entry;
  };
  var __moduleCache;
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };

  // plugins/vpp-composer-opacity/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    composerOpacityCss: () => composerOpacityCss,
    PILL: () => PILL
  });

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

  // plugins/vpp-composer-opacity/runtime.ts
  var PILL = ".sand-prompt-shell,.sand-kit-message-input-frame";
  var RADIUS = "22px";
  function composerOpacityCss(opacity, blur) {
    const pct = Math.round(Math.min(100, Math.max(0, opacity)));
    const blurPx = Math.min(40, Math.max(0, blur));
    const frost = pct < 100 && blurPx > 0 ? `-webkit-backdrop-filter:blur(${blurPx}px)!important;backdrop-filter:blur(${blurPx}px)!important;` : "-webkit-backdrop-filter:none!important;backdrop-filter:none!important;";
    const form = `.sand-prompt-form{background:transparent!important;background-image:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}`;
    const stack = `.sand-prompt-actions-row{z-index:2}` + `.sand-prompt-actions-trailing,.sand-prompt-cta-cluster{position:relative;z-index:2;pointer-events:auto}`;
    const fill = `background-color:color-mix(in srgb,var(--cursor-bg-elevated) ${pct}%,transparent)!important;background-image:none!important;`;
    if (pct >= 100) {
      return `${form}${PILL}{${fill}${frost}}${stack}`;
    }
    return form + `${PILL}{background:transparent!important;background-color:transparent!important;background-image:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;overflow:visible!important;clip-path:none!important;position:relative!important;isolation:isolate!important}` + `${PILL}::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none!important;border-radius:${RADIUS};overflow:hidden;clip-path:inset(0 round ${RADIUS});${fill}${frost}}` + `${PILL}>*{z-index:1}` + stack;
  }
  globalThis.BetterGrokBot?.define("vpp-composer-opacity", (ctx) => {
    mountStyle(ctx, ["opacity", "blur"], () => composerOpacityCss(num(ctx, "opacity", 100), num(ctx, "blur", 16)));
    return {};
  });
})();
