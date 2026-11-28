(() => {
  // sdk/dom.ts
  var CURSOR_ICONS = {
    search: { name: "search", glyph: "" },
    puzzlePiece: { name: "puzzle-piece", glyph: "" },
    desktopDownload: { name: "desktop-download", glyph: "" },
    close: { name: "close", glyph: "" },
    waveform: { name: "waveform", glyph: "" }
  };
  function makeCursorIcon(name, glyph, size = "14px") {
    const src = document.querySelector("i.cursor-icon, i[data-icon-name]");
    const icon = src ? src.cloneNode(false) : document.createElement("i");
    if (!src)
      icon.className = "ui-icon cursor-icon";
    icon.setAttribute("data-icon-name", name);
    icon.setAttribute("aria-hidden", "true");
    icon.style.setProperty("--cursor-icon-content", `"${glyph}"`);
    icon.style.setProperty("--icon-size", size);
    return icon;
  }
  function retargetCursorIcon(root, name, glyph) {
    let icon = root.querySelector("i.cursor-icon, i[data-icon-name]");
    if (!icon) {
      const host = root.querySelector(".sand-kit-icon") ?? root;
      host.replaceChildren(makeCursorIcon(name, glyph, "16px"));
      return;
    }
    icon.setAttribute("data-icon-name", name);
    icon.style.setProperty("--cursor-icon-content", `"${glyph}"`);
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

  // plugins/vpp-settings-flyout/runtime.ts
  function lsKey(id, key) {
    return `bgb:${id}:setting:${key}`;
  }
  function readValue(id, key, field) {
    try {
      const raw = localStorage.getItem(lsKey(id, key));
      if (raw == null)
        return field.default;
      return JSON.parse(raw);
    } catch {
      return field.default;
    }
  }
  function writeValue(id, key, value) {
    const k = lsKey(id, key);
    const raw = JSON.stringify(value);
    localStorage.setItem(k, raw);
    window.dispatchEvent(new StorageEvent("storage", { key: k, newValue: raw, storageArea: localStorage }));
  }
  function vppRows() {
    const api = globalThis.BetterGrokBot;
    return (api?.status?.() ?? []).filter((p) => p.id.startsWith("vpp-") && p.id !== "vpp-settings-flyout");
  }
  function fieldControl(id, key, field) {
    const wrap = document.createElement("label");
    wrap.className = "vpp-sf__field";
    const name = document.createElement("span");
    name.textContent = field.label || key;
    wrap.append(name);
    const cur = readValue(id, key, field);
    if (field.type === "boolean") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = Boolean(cur);
      input.addEventListener("change", () => writeValue(id, key, input.checked));
      wrap.append(input);
      return wrap;
    }
    if (field.type === "number") {
      const input = document.createElement("input");
      input.type = "number";
      if (typeof field.min === "number")
        input.min = String(field.min);
      if (typeof field.max === "number")
        input.max = String(field.max);
      if (typeof field.step === "number")
        input.step = String(field.step);
      input.value = String(typeof cur === "number" ? cur : field.default ?? 0);
      input.addEventListener("change", () => {
        const n = Number(input.value);
        if (Number.isFinite(n))
          writeValue(id, key, n);
      });
      wrap.append(input);
      return wrap;
    }
    if (field.type === "string") {
      const input = document.createElement("input");
      input.type = "text";
      input.value = String(cur ?? "");
      input.addEventListener("change", () => writeValue(id, key, input.value));
      wrap.append(input);
      return wrap;
    }
    return wrap;
  }
  function renderPanel(panel) {
    panel.replaceChildren();
    const h = document.createElement("header");
    h.className = "vpp-sf__head";
    const strong = document.createElement("strong");
    strong.textContent = "Void++ plugins";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "vpp-sf__x";
    close.setAttribute("aria-label", "Close");
    close.append(makeCursorIcon(CURSOR_ICONS.close.name, CURSOR_ICONS.close.glyph, "16px"));
    close.addEventListener("click", () => {
      panel.hidden = true;
    });
    h.append(strong, close);
    panel.append(h);
    const note = document.createElement("p");
    note.className = "vpp-sf__note";
    note.textContent = "Community plugin toggles. Full cards live in Settings → Plugins. Changes apply immediately.";
    panel.append(note);
    for (const plugin of vppRows()) {
      const sec = document.createElement("section");
      sec.className = "vpp-sf__plugin";
      const title = document.createElement("h3");
      title.textContent = `${plugin.name} (${plugin.state})`;
      sec.append(title);
      const fields = Object.entries(plugin.settings ?? {});
      if (fields.length === 0) {
        const empty = document.createElement("p");
        empty.className = "vpp-sf__empty";
        empty.textContent = "No settings";
        sec.append(empty);
      } else {
        for (const [key, field] of fields)
          sec.append(fieldControl(plugin.id, key, field));
      }
      panel.append(sec);
    }
  }
  var PLUGIN_ICON = CURSOR_ICONS.puzzlePiece;
  function retargetPluginIcon(btn, _market) {
    retargetCursorIcon(btn, PLUGIN_ICON.name, PLUGIN_ICON.glyph);
    if (!btn.querySelector("i.cursor-icon, i[data-icon-name]")) {
      const host = btn.querySelector(".sand-kit-icon") ?? btn;
      host.replaceChildren(makeCursorIcon(PLUGIN_ICON.name, PLUGIN_ICON.glyph, "16px"));
    }
  }
  function makePluginsButton(market) {
    const btn = market.cloneNode(true);
    btn.removeAttribute("id");
    btn.removeAttribute("data-sidebar-marketplace");
    btn.removeAttribute("data-base-ui-tooltip-trigger");
    btn.removeAttribute("aria-haspopup");
    btn.removeAttribute("aria-expanded");
    btn.removeAttribute("title");
    btn.classList.add("vpp-plugins");
    btn.type = "button";
    btn.setAttribute("aria-label", "Plugins");
    for (const el of [...btn.querySelectorAll("span")]) {
      if (el.childElementCount === 0 && /connect apps/i.test(el.textContent ?? ""))
        el.remove();
    }
    retargetPluginIcon(btn, market);
    return btn;
  }
  var TIP_ID = "vpp-plugins-tip";
  var TIP_DELAY_MS = 400;
  function pluginsTip() {
    let tip = document.getElementById(TIP_ID);
    if (tip)
      return tip;
    tip = document.createElement("div");
    tip.id = TIP_ID;
    tip.className = "vpp-plugins-tip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    tip.textContent = "Plugins";
    document.documentElement.append(tip);
    return tip;
  }
  function hidePluginsTip() {
    const tip = document.getElementById(TIP_ID);
    if (tip)
      tip.hidden = true;
  }
  function showPluginsTip(btn) {
    const tip = pluginsTip();
    tip.hidden = false;
    const r = btn.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    tip.style.left = `${Math.round(r.x + r.width / 2 - t.width / 2)}px`;
    tip.style.top = `${Math.round(Math.max(8, r.y - t.height - 8))}px`;
  }
  function bindPluginsTip(btn) {
    if (btn.dataset.vppTip === "1")
      return;
    btn.dataset.vppTip = "1";
    btn.removeAttribute("title");
    let timer = 0;
    btn.addEventListener("pointerenter", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => showPluginsTip(btn), TIP_DELAY_MS);
    });
    const hide = () => {
      window.clearTimeout(timer);
      hidePluginsTip();
    };
    btn.addEventListener("pointerleave", hide);
    btn.addEventListener("blur", hide);
    btn.addEventListener("click", hide);
  }
  function pluginsSettingsTab() {
    const items = [...document.querySelectorAll(".sand-settings-nav__item")];
    return items.find((el) => el.querySelector('[data-icon-name="puzzle-piece"]')) ?? items.find((el) => (el.textContent ?? "").trim() === "Plugins");
  }
  var SETTINGS_TAB_STORAGE_KEY = "bgb:open-settings-tab";
  var SETTINGS_TAB_EVENT = "bgb:settings-tab";
  function requestPluginsTab() {
    try {
      sessionStorage.setItem(SETTINGS_TAB_STORAGE_KEY, "bgb-plugins");
    } catch {}
    try {
      dispatchEvent(new CustomEvent(SETTINGS_TAB_EVENT, { detail: "bgb-plugins" }));
    } catch {}
  }
  function clearOpeningMark() {
    delete document.documentElement.dataset.vppOpeningSettings;
  }
  function markOpening() {
    document.documentElement.dataset.vppOpeningSettings = "1";
    window.setTimeout(clearOpeningMark, 2500);
  }
  function pluginsTabIsActive(tab) {
    return tab.getAttribute("aria-current") === "page" || tab.getAttribute("data-active") === "true";
  }
  function pluginsPaneReady() {
    return document.querySelector(".uspp-grid") != null;
  }
  function ensurePluginsTab(tries = 20) {
    if (pluginsPaneReady()) {
      clearOpeningMark();
      return;
    }
    const tab = pluginsSettingsTab();
    if (tab && !pluginsTabIsActive(tab))
      tab.click();
    if (tries <= 0) {
      clearOpeningMark();
      return;
    }
    window.setTimeout(() => ensurePluginsTab(tries - 1), 50);
  }
  function press(el) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      button: 0,
      detail: 1
    };
    const pointer = { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true };
    el.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...base, buttons: 1 }));
    el.dispatchEvent(new PointerEvent("pointerup", { ...pointer, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...base, buttons: 0 }));
    el.click();
  }
  function accountTrigger() {
    return document.querySelector("[data-sidebar-account-pill]") ?? document.querySelector(".sand-agents-sidebar__account button") ?? document.querySelector(".sand-kit-user-profile button");
  }
  function menuItemLabel(el) {
    return (el.textContent ?? "").replace(/[\uE000-\uF8FF]/gu, "").replace(/\s+/g, " ").trim();
  }
  function isSettingsMenuItem(el) {
    const text = menuItemLabel(el);
    if (text === "Settings")
      return true;
    if (el.querySelector('[data-icon-name="gear"]') && text.includes("Settings"))
      return true;
    return text.includes("Settings") && !/system settings/i.test(text);
  }
  function clickSettingsMenuItem() {
    const item = [...document.querySelectorAll("[role=menuitem]")].find(isSettingsMenuItem);
    if (!item)
      return false;
    item.click();
    return true;
  }
  function openPluginsSettings(showFlyout) {
    requestPluginsTab();
    if (document.querySelector(".sand-settings-layout")) {
      ensurePluginsTab();
      return;
    }
    const trigger = accountTrigger();
    if (!trigger) {
      showFlyout();
      return;
    }
    markOpening();
    press(trigger);
    const tryOpen = (n) => {
      if (document.querySelector(".sand-settings-layout")) {
        ensurePluginsTab();
        return;
      }
      if (clickSettingsMenuItem()) {
        window.setTimeout(() => tryOpen(Math.max(0, n - 1)), 50);
        return;
      }
      if (n <= 0) {
        clearOpeningMark();
        showFlyout();
        return;
      }
      window.setTimeout(() => tryOpen(n - 1), 50);
    };
    tryOpen(20);
  }
  globalThis.BetterGrokBot?.define("vpp-settings-flyout", (_ctx) => {
    const panel = document.createElement("div");
    panel.className = "vpp-sf";
    panel.hidden = true;
    document.documentElement.append(panel);
    const ejected = new WeakSet;
    observe(document.documentElement, () => {
      document.querySelector(".sand-chat-header__controls .vpp-plugins")?.remove();
      const market = document.querySelector("[data-sidebar-marketplace]");
      const host = market?.parentElement;
      if (!host || ejected.has(host))
        return;
      let btn = host.querySelector(":scope > .vpp-plugins");
      if (!btn) {
        btn = makePluginsButton(market);
        bindPluginsTip(btn);
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          openPluginsSettings(() => {
            if (typeof Notification !== "undefined" && Notification.permission === "default")
              Notification.requestPermission();
            renderPanel(panel);
            panel.hidden = !panel.hidden;
            if (!panel.hidden) {
              const r = btn.getBoundingClientRect();
              panel.style.top = "auto";
              panel.style.right = "auto";
              panel.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 380))}px`;
              panel.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
            }
          });
        });
        market.before(btn);
        requestAnimationFrame(() => {
          if (!host.contains(btn))
            ejected.add(host);
        });
      } else {
        retargetPluginIcon(btn, market);
        bindPluginsTip(btn);
        btn.removeAttribute("title");
        btn.setAttribute("aria-label", "Plugins");
        if (btn.nextElementSibling !== market)
          market.before(btn);
      }
    });
    return {};
  });
})();
