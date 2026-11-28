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

  // plugins/vpp-custom-sidebar-identity/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    restoreIdentity: () => restoreIdentity,
    readSettings: () => readSettings,
    parseAvatarUrl: () => parseAvatarUrl,
    officialNameSpan: () => officialNameSpan,
    isCollapsedSidebar: () => isCollapsedSidebar,
    clampAvatarSize: () => clampAvatarSize,
    applyIdentity: () => applyIdentity,
    SIZE_VAR: () => SIZE_VAR,
    SIZE_MIN: () => SIZE_MIN,
    SIZE_MAX: () => SIZE_MAX,
    SIZE_DEFAULT: () => SIZE_DEFAULT,
    RAIL: () => RAIL,
    PILL: () => PILL,
    OFFICIAL_SIZE: () => OFFICIAL_SIZE,
    FOOTER: () => FOOTER,
    CARD_NAME: () => CARD_NAME,
    CARD_AVATAR: () => CARD_AVATAR,
    AVATAR: () => AVATAR
  });

  // sdk/dom.ts
  function num(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  }
  function bool(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "boolean" ? v : fallback;
  }
  function str(ctx, key, fallback = "") {
    const v = ctx.settings.get(key);
    return typeof v === "string" ? v : fallback;
  }

  // plugins/vpp-custom-sidebar-identity/runtime.ts
  var SIZE_MIN = 24;
  var SIZE_MAX = 64;
  var SIZE_DEFAULT = 40;
  var OFFICIAL_SIZE = 36;
  var SIZE_VAR = "--vpp-csi-avatar-size";
  var MARK = "data-vpp-csi";
  var ORIG_SRC = "data-vpp-csi-orig-src";
  var ORIG_SRCSET = "data-vpp-csi-orig-srcset";
  var ORIG_TEXT = "data-vpp-csi-orig-text";
  var ORIG_TITLE = "data-vpp-csi-orig-title";
  var ORIG_HTML = "data-vpp-csi-orig-html";
  var INJECTED = "data-vpp-csi-injected";
  var FOOTER = "[data-sidebar-footer], .sand-agents-sidebar__footer";
  var PILL = "[data-sidebar-account-pill]";
  var AVATAR = ".sand-kit-base-avatar";
  var CARD_AVATAR = ".sand-account-card__avatar";
  var CARD_NAME = ".sand-account-card__name";
  var RAIL = ".sand-agents-sidebar__rail-new, .sand-agents-sidebar__rail-actions";
  var failed = new Set;
  var treeObs = null;
  var raf = 0;
  var painting = false;
  var started = false;
  var active = null;
  function clampAvatarSize(value) {
    const n = typeof value === "number" && Number.isFinite(value) ? value : SIZE_DEFAULT;
    return Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(n)));
  }
  function parseAvatarUrl(raw) {
    const value = raw.trim();
    if (!value || failed.has(value))
      return null;
    if (value.startsWith("data:image/"))
      return value;
    try {
      const { protocol } = new URL(value);
      if (protocol === "https:" || protocol === "http:")
        return value;
    } catch {
      return null;
    }
    return null;
  }
  function isCollapsedSidebar(scope = document) {
    const aside = (scope instanceof Element ? scope.closest(".sand-agents-sidebar") : null) ?? scope.querySelector(".sand-agents-sidebar") ?? (scope === document ? document.querySelector(".sand-agents-sidebar") : null);
    return !!aside?.querySelector(RAIL);
  }
  function officialNameSpan(pill) {
    for (const child of pill.children) {
      if (!(child instanceof HTMLElement))
        continue;
      if (child.matches(AVATAR))
        continue;
      if (child.tagName === "SPAN" && !child.querySelector("input"))
        return child;
    }
    return null;
  }
  function applySize(size, root) {
    const target = root instanceof Document ? root.documentElement : root instanceof Element ? root : null;
    target?.style.setProperty(SIZE_VAR, `${clampAvatarSize(size)}px`);
  }
  function clearSize(root) {
    const target = root instanceof Document ? root.documentElement : root instanceof Element ? root : null;
    target?.style.removeProperty(SIZE_VAR);
  }
  function restoreImg(img) {
    img.removeEventListener("error", onImgError);
    const orig = img.getAttribute(ORIG_SRC);
    if (orig != null) {
      img.src = orig;
      img.removeAttribute(ORIG_SRC);
    }
    const srcset = img.getAttribute(ORIG_SRCSET);
    if (srcset != null) {
      if (srcset)
        img.setAttribute("srcset", srcset);
      else
        img.removeAttribute("srcset");
      img.removeAttribute(ORIG_SRCSET);
    }
    img.removeAttribute(MARK);
  }
  function onImgError(event) {
    const img = event.currentTarget;
    if (!(img instanceof HTMLImageElement))
      return;
    const url = img.getAttribute("src") ?? "";
    if (url)
      failed.add(url);
    restoreImg(img);
  }
  function paintImg(img, url) {
    const current = img.getAttribute("src") ?? "";
    if (!img.hasAttribute(ORIG_SRC))
      img.setAttribute(ORIG_SRC, current);
    if (img.hasAttribute("srcset") && !img.hasAttribute(ORIG_SRCSET)) {
      img.setAttribute(ORIG_SRCSET, img.getAttribute("srcset") ?? "");
    }
    img.removeAttribute("srcset");
    img.referrerPolicy = "no-referrer";
    img.setAttribute(MARK, "1");
    img.removeEventListener("error", onImgError);
    img.addEventListener("error", onImgError);
    if (current !== url)
      img.src = url;
  }
  function officialPhoto(host) {
    const img = host.querySelector(":scope > img, img");
    if (!img || img.hasAttribute(INJECTED))
      return null;
    return img;
  }
  function restoreAvatar(host) {
    const injected = host.querySelector(`img[${INJECTED}]`);
    if (host.hasAttribute(ORIG_HTML)) {
      host.innerHTML = host.getAttribute(ORIG_HTML) ?? "";
      host.removeAttribute(ORIG_HTML);
      host.removeAttribute(MARK);
      return;
    }
    if (injected)
      injected.remove();
    for (const img of host.querySelectorAll(`img[${MARK}]`))
      restoreImg(img);
    host.removeAttribute(MARK);
  }
  function paintAvatar(host, url) {
    if (!url) {
      restoreAvatar(host);
      return;
    }
    const photo = officialPhoto(host);
    if (photo) {
      paintImg(photo, url);
      host.setAttribute(MARK, "1");
      return;
    }
    if (!host.hasAttribute(ORIG_HTML))
      host.setAttribute(ORIG_HTML, host.innerHTML);
    let img = host.querySelector(`img[${INJECTED}]`);
    if (!img) {
      host.replaceChildren();
      img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      img.setAttribute(INJECTED, "1");
      host.append(img);
    }
    paintImg(img, url);
    host.setAttribute(MARK, "1");
  }
  function restoreName(el) {
    if (el.hasAttribute(ORIG_TEXT)) {
      el.textContent = el.getAttribute(ORIG_TEXT) ?? "";
      el.removeAttribute(ORIG_TEXT);
    }
    el.removeAttribute(MARK);
  }
  function paintName(el, text) {
    if (!text) {
      restoreName(el);
      return;
    }
    if (!el.hasAttribute(ORIG_TEXT))
      el.setAttribute(ORIG_TEXT, el.textContent ?? "");
    if (el.textContent !== text)
      el.textContent = text;
    el.setAttribute(MARK, "1");
  }
  function restoreTitle(btn) {
    if (!btn.hasAttribute(ORIG_TITLE))
      return;
    const orig = btn.getAttribute(ORIG_TITLE) ?? "";
    if (orig)
      btn.setAttribute("title", orig);
    else
      btn.removeAttribute("title");
    btn.removeAttribute(ORIG_TITLE);
  }
  function paintTitle(btn, text) {
    if (!text) {
      restoreTitle(btn);
      return;
    }
    if (!btn.hasAttribute("title") && !btn.hasAttribute(ORIG_TITLE))
      return;
    if (!btn.hasAttribute(ORIG_TITLE))
      btn.setAttribute(ORIG_TITLE, btn.getAttribute("title") ?? "");
    if (btn.hasAttribute("title"))
      btn.setAttribute("title", text);
  }
  function paintFooter(footer, settings) {
    const collapsed = isCollapsedSidebar(footer);
    const url = settings.avatarUrl;
    for (const avatar of footer.querySelectorAll(AVATAR))
      paintAvatar(avatar, url);
    const pill = footer.querySelector(PILL);
    if (!pill || collapsed) {
      if (pill) {
        const name2 = officialNameSpan(pill);
        if (name2)
          restoreName(name2);
        if (pill instanceof HTMLElement)
          restoreTitle(pill);
      }
      return;
    }
    const name = officialNameSpan(pill);
    if (name)
      paintName(name, settings.displayName);
    if (pill instanceof HTMLElement)
      paintTitle(pill, settings.displayName);
  }
  function paintCard(root, settings) {
    for (const avatar of root.querySelectorAll(CARD_AVATAR)) {
      if (!settings.applyToMenu)
        restoreAvatar(avatar);
      else
        paintAvatar(avatar, settings.avatarUrl);
    }
    for (const name of root.querySelectorAll(CARD_NAME)) {
      if (!settings.applyToMenu)
        restoreName(name);
      else
        paintName(name, settings.displayName);
    }
  }
  function restoreIdentity(root = document) {
    for (const host of root.querySelectorAll(`${AVATAR}[${MARK}], ${CARD_AVATAR}[${MARK}]`)) {
      restoreAvatar(host);
    }
    for (const img of root.querySelectorAll(`img[${MARK}]`))
      restoreImg(img);
    for (const el of root.querySelectorAll(`[${ORIG_TEXT}]`))
      restoreName(el);
    for (const el of root.querySelectorAll(`[${ORIG_TITLE}]`))
      restoreTitle(el);
    clearSize(root);
  }
  function applyIdentity(root, settings) {
    applySize(settings.avatarSize, root);
    for (const footer of root.querySelectorAll(FOOTER))
      paintFooter(footer, settings);
    paintCard(root, settings);
  }
  function readSettings(ctx) {
    return {
      displayName: str(ctx, "displayName", "").trim(),
      avatarUrl: parseAvatarUrl(str(ctx, "avatarUrl", "")),
      avatarSize: clampAvatarSize(num(ctx, "avatarSize", SIZE_DEFAULT)),
      applyToMenu: bool(ctx, "applyToMenu", true)
    };
  }
  function apply() {
    if (!started || painting || !active)
      return;
    painting = true;
    try {
      applyIdentity(document, active);
    } finally {
      painting = false;
    }
  }
  function schedule() {
    if (!started || raf)
      return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      apply();
    });
  }
  function onMut(muts) {
    if (painting || !started)
      return;
    for (const mut of muts) {
      if (mut.type !== "attributes") {
        schedule();
        return;
      }
      const el = mut.target;
      if (el instanceof HTMLImageElement) {
        schedule();
        return;
      }
      if (el instanceof HTMLElement && (el.closest(FOOTER) || el.closest(CARD_AVATAR) || el.matches(CARD_NAME) || el.matches(PILL))) {
        schedule();
        return;
      }
    }
  }
  function bind() {
    treeObs?.disconnect();
    treeObs = new MutationObserver(onMut);
    treeObs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["src", "srcset", "title"]
    });
  }
  globalThis.BetterGrokBot?.define("vpp-custom-sidebar-identity", (ctx) => {
    const refresh = () => {
      failed.clear();
      active = readSettings(ctx);
      started = true;
      apply();
    };
    started = true;
    bind();
    refresh();
    for (const key of ["displayName", "avatarUrl", "avatarSize", "applyToMenu"]) {
      ctx.settings.subscribe(key, refresh);
    }
    return {};
  });
})();
