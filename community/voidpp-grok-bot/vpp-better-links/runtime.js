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

  // plugins/vpp-better-links/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    splitDomains: () => splitDomains,
    resolvedHex: () => resolvedHex,
    linksCss: () => linksCss,
    linkify: () => linkify,
    isValidHex: () => isValidHex,
    colorizeLinks: () => colorizeLinks,
    DOMAIN_RE: () => DOMAIN_RE,
    DEFAULT_VISITED: () => DEFAULT_VISITED,
    DEFAULT_LINK: () => DEFAULT_LINK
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

  // plugins/vpp-better-links/runtime.ts
  var DEFAULT_LINK = "#4a9eff";
  var DEFAULT_VISITED = "#9b59b6";
  var DOMAIN_RE = /(?<![a-zA-Z0-9@/:.#])(?:www\.)?[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.(?:com|org|net|io|dev|app|co|ai|gov|edu|me|xyz|gg|tv|cc|so|is|info|tech|pro|site|store|cloud|online|icu|top|be|ly|sh|to|fm|am|us|uk|ca|de|fr|es|it|nl|jp|cn|ru|br|au|in|eu)(?:\/[^\s<>"'`)\]},]*)?/g;
  var SKIP = "a,code,pre,[data-streamdown='code-block'],.vpp-stamp,.vpp-export,.vpp-sf,.vpp-export-formats";
  var MESSAGE_SCOPE = ".sand-message-prose,.sand-transcript-row";
  function isValidHex(c) {
    return /^#[0-9a-fA-F]{6}$/.test(c);
  }
  function resolvedHex(value, fallback) {
    return typeof value === "string" && isValidHex(value) ? value : fallback;
  }
  function splitDomains(text) {
    const out = [];
    DOMAIN_RE.lastIndex = 0;
    if (!DOMAIN_RE.test(text))
      return [{ type: "text", value: text }];
    DOMAIN_RE.lastIndex = 0;
    let last = 0;
    let m;
    while ((m = DOMAIN_RE.exec(text)) != null) {
      if (m.index > last)
        out.push({ type: "text", value: text.slice(last, m.index) });
      const raw = m[0];
      out.push({ type: "link", value: raw, href: raw.startsWith("http") ? raw : `https://${raw}` });
      last = m.index + raw.length;
    }
    if (last < text.length)
      out.push({ type: "text", value: text.slice(last) });
    return out;
  }
  function linksCss(linkColor, enableVisited, visitedColor) {
    const link = resolvedHex(linkColor, DEFAULT_LINK);
    let css = `.vpp-colored-link{color:${link}!important;text-decoration-color:${link}!important}`;
    if (enableVisited) {
      const visited = resolvedHex(visitedColor, DEFAULT_VISITED);
      css += `.vpp-colored-link:visited{color:${visited}!important;text-decoration-color:${visited}!important}`;
    }
    return css;
  }
  function colorizeLinks(root) {
    let count = 0;
    for (const anchor of root.querySelectorAll(".sand-message-prose a[href], .sand-transcript-row a[href]")) {
      if (anchor.closest("code,pre,[data-streamdown='code-block']"))
        continue;
      if (!anchor.classList.contains("vpp-colored-link")) {
        anchor.classList.add("vpp-colored-link");
        count += 1;
      }
    }
    return count;
  }
  function linkify(root) {
    const doc = root instanceof Document ? root : root.ownerDocument ?? document;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p)
          return NodeFilter.FILTER_REJECT;
        if (p.closest(SKIP))
          return NodeFilter.FILTER_REJECT;
        if (!p.closest(MESSAGE_SCOPE))
          return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode())
      nodes.push(walker.currentNode);
    let count = 0;
    for (const node of nodes) {
      const text = node.nodeValue ?? "";
      const parts = splitDomains(text);
      if (parts.length === 1 && parts[0]?.type === "text")
        continue;
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (part.type === "text") {
          frag.append(part.value);
          continue;
        }
        const a = doc.createElement("a");
        a.className = "vpp-colored-link vpp-link";
        a.href = part.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = part.value;
        frag.append(a);
        count += 1;
      }
      node.replaceWith(frag);
    }
    return count;
  }
  globalThis.BetterGrokBot?.define("vpp-better-links", (ctx) => {
    mountStyle(ctx, ["linkColor", "enableVisitedColor", "visitedColor"], () => linksCss(ctx.settings.get("linkColor"), bool(ctx, "enableVisitedColor", false), ctx.settings.get("visitedColor")));
    const paint = () => {
      if (bool(ctx, "linkifyDomains", true))
        linkify(document.documentElement);
      colorizeLinks(document.documentElement);
    };
    observe(document.documentElement, paint);
    ctx.settings.subscribe("linkifyDomains", paint);
    return {};
  });
})();
