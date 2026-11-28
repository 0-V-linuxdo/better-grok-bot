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

  // plugins/vpp-export-chat/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    transcriptSource: () => transcriptSource,
    toPlainText: () => toPlainText,
    toMarkdown: () => toMarkdown,
    toHtml: () => toHtml,
    startExportChat: () => startExportChat,
    sleep: () => sleep,
    senderLabel: () => senderLabel,
    sanitizeFilename: () => sanitizeFilename,
    safeUrl: () => safeUrl,
    renderExport: () => renderExport,
    openAgentTrigger: () => openAgentTrigger,
    messagesFromEntries: () => messagesFromEntries,
    messagesFromDom: () => messagesFromDom,
    menuLists: () => menuLists,
    loadAllHistory: () => loadAllHistory,
    isStreamingEntry: () => isStreamingEntry,
    isRootAgentMenu: () => isRootAgentMenu,
    injectExportMenu: () => injectExportMenu,
    formatTs: () => formatTs,
    escapeHtml: () => escapeHtml,
    entryToMessage: () => entryToMessage,
    downloadBlob: () => downloadBlob,
    clearExportChrome: () => clearExportChrome,
    chatTargetFromClient: () => chatTargetFromClient,
    FORMATS: () => FORMATS,
    EXPORT_CHROME: () => EXPORT_CHROME
  });

  // sdk/dom.ts
  function bool(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "boolean" ? v : fallback;
  }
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
  var HEADER_ICON_TEMPLATE = "button.bgb-chat-search-button, .sand-chat-header__controls button[aria-label='Search this conversation'], .sand-chat-header__controls button[aria-label='Share']";
  function paintNativeHeaderIcon(btn, extraClass, icon, label) {
    const native = document.querySelector(HEADER_ICON_TEMPLATE);
    const extras = extraClass.split(/\s+/).filter(Boolean);
    if (native) {
      const tokens = String(native.className).split(/\s+/).filter((name) => {
        if (!name || extras.includes(name))
          return false;
        if (name === "bgb-chat-search-button" || name === "vpp-stars-toggle")
          return false;
        if (name.startsWith("vpp-") || name.startsWith("bgb-"))
          return false;
        return true;
      });
      btn.className = [...tokens, ...extras].join(" ");
      for (const name of ["data-sentiment", "data-size", "data-variant", "data-surface"]) {
        const value = native.getAttribute(name);
        if (value)
          btn.setAttribute(name, value);
      }
    } else if (!extras.some((name) => btn.classList.contains(name))) {
      btn.className = extraClass;
    }
    btn.setAttribute("aria-label", label);
    btn.title = label;
    if (btn.querySelector(`i[data-icon-name="${icon.name}"]`) && !(btn.textContent ?? "").trim())
      return;
    const kitSrc = native?.querySelector(".sand-kit-icon");
    const iconSrc = native?.querySelector("i.cursor-icon, i[data-icon-name]");
    const kit = document.createElement("span");
    kit.setAttribute("aria-hidden", "true");
    kit.className = kitSrc ? String(kitSrc.className) : "sand-kit-icon";
    const kitSize = kitSrc?.getAttribute("data-size");
    if (kitSize)
      kit.setAttribute("data-size", kitSize);
    const i = makeCursorIcon(icon.name, icon.glyph, iconSrc?.style.getPropertyValue("--icon-size") || "16px");
    if (iconSrc)
      i.className = String(iconSrc.className);
    kit.append(i);
    btn.replaceChildren(kit);
  }
  var MENU_LIST_SEL = "[data-component='menu-list'], [data-component='menu-popup-rows'], [role='menu']";
  var MENU_POPUP_SEL = "[data-component='menu-positioner'], [data-component='menu-popup']";
  function visualMenuScope(list) {
    let root = list;
    for (let el = list instanceof HTMLElement ? list : list.parentElement;el; el = el.parentElement) {
      if (el.matches(MENU_POPUP_SEL) || el.matches(MENU_LIST_SEL))
        root = el;
      else
        break;
    }
    return root;
  }
  function sameVisualMenu(a, b) {
    if (a.contains(b) || b.contains(a))
      return true;
    const pa = a.closest(MENU_POPUP_SEL);
    const pb = b.closest(MENU_POPUP_SEL);
    return pa != null && pa === pb;
  }
  function pickMenuHost(group, officialSel, ignoreSel) {
    const official = (root) => [...root.querySelectorAll(officialSel)].filter((el) => !el.closest(ignoreSel) && !el.classList.contains("vpp-stars-menu-item") && !el.classList.contains("vpp-export-menu-item"));
    for (const list of group) {
      const row = official(list)[0];
      if (!row)
        continue;
      let host = row.parentElement;
      while (host && !group.includes(host))
        host = host.parentElement;
      if (host)
        return host;
      const closest = row.closest(MENU_LIST_SEL);
      if (closest && group.includes(closest))
        return closest;
    }
    return group.find((list) => !group.some((other) => other !== list && list.contains(other))) ?? group[0] ?? null;
  }
  function uniqueMenuTargets(lists, officialSel = "[data-component='menu-row'], [role='menuitem']", ignoreSel = ".vpp-stars-menu-entry, .vpp-export-menu-entry, .vpp-export-formats") {
    const items = [...new Set(lists)];
    const groups = [];
    for (const list of items) {
      const existing = groups.find((group) => group.some((other) => sameVisualMenu(other, list)));
      if (existing)
        existing.push(list);
      else
        groups.push([list]);
    }
    return groups.map((group) => pickMenuHost(group, officialSel, ignoreSel)).filter((el) => el != null);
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

  // plugins/vpp-export-chat/runtime.ts
  var FORMATS = [
    { fmt: "json", label: "JSON" },
    { fmt: "md", label: "Markdown" },
    { fmt: "txt", label: "Plain Text" },
    { fmt: "html", label: "HTML" }
  ];
  var FILENAME_ILLEGAL = /[<>:"/\\|?*\x00-\x1f]/g;
  var WHITESPACE_RUN = /\s+/g;
  function sanitizeFilename(title, fallback = "chat") {
    return title.replaceAll(FILENAME_ILLEGAL, "").trim().replaceAll(WHITESPACE_RUN, "-") || fallback;
  }
  function escapeHtml(s, quotes = false) {
    const base = s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return quotes ? base.replaceAll('"', "&quot;") : base;
  }
  function safeUrl(url) {
    try {
      const { protocol } = new URL(url);
      return protocol === "https:" || protocol === "http:" || protocol === "mailto:" ? url : null;
    } catch {
      return null;
    }
  }
  function formatTs(ts) {
    return ts ? new Date(ts).toLocaleString() : "";
  }
  function senderLabel(s) {
    return s.toLowerCase() === "human" ? "You" : "Grok";
  }
  function optionalString(value) {
    return typeof value === "string" && value.length > 0 ? value : undefined;
  }
  function isoTime(value) {
    if (typeof value === "number" && Number.isFinite(value))
      return new Date(value).toISOString();
    if (typeof value === "string" && Number.isFinite(Date.parse(value)))
      return new Date(value).toISOString();
    return;
  }
  function urlsOf(value) {
    if (!Array.isArray(value))
      return [];
    const urls = [];
    for (const item of value) {
      if (typeof item === "string" && item)
        urls.push(item);
      else if (item && typeof item === "object" && "url" in item && typeof item.url === "string") {
        urls.push(item.url);
      }
    }
    return urls;
  }
  function searchResultsOf(value) {
    if (!Array.isArray(value))
      return [];
    const out = [];
    for (const item of value) {
      if (!item || typeof item !== "object")
        continue;
      const rec = item;
      const url = optionalString(rec.url);
      const title = optionalString(rec.title);
      if (url || title)
        out.push({ title, url });
    }
    return out;
  }
  function thinkingOf(record) {
    for (const key of ["thinkingTrace", "thinking", "thinkingText", "reasoning"]) {
      const value = optionalString(record[key]);
      if (value)
        return value;
    }
    return;
  }
  function modelOf(record) {
    return optionalString(record.model) ?? optionalString(record.modelName) ?? optionalString(record.modelSlug);
  }
  function imagesFromCards(message) {
    const items = message && typeof message.cards === "object" && message.cards !== null ? message.cards.items : undefined;
    if (!Array.isArray(items))
      return [];
    const urls = [];
    for (const item of items) {
      const card = item && typeof item === "object" && "card" in item ? item.card : item;
      if (!card || typeof card !== "object")
        continue;
      const rec = card;
      urls.push(...urlsOf(rec.urls ?? rec.images ?? rec.generatedImageUrls ?? rec.src));
      if (typeof rec.url === "string")
        urls.push(rec.url);
    }
    return urls;
  }
  function entryToMessage(raw) {
    if (typeof raw !== "object" || raw === null)
      return null;
    const entry = raw;
    const kind = entry.kind;
    if (kind === "user-attachment") {
      const name = optionalString(entry.file_name) ?? optionalString(entry.fileName);
      return {
        id: optionalString(entry.id),
        sender: "human",
        createTime: isoTime(entry.timestampMs),
        fileAttachments: name ? [{ name }] : [{ ...entry }]
      };
    }
    if (kind === "send-message") {
      const message = entry.message && typeof entry.message === "object" ? entry.message : undefined;
      const type = optionalString(message?.type);
      if (type && type !== "text")
        return null;
      const text = optionalString(message?.content) ?? optionalString(entry.content);
      const images = [
        ...urlsOf(entry.generatedImageUrls),
        ...urlsOf(message?.generatedImageUrls),
        ...imagesFromCards(message)
      ];
      const searches = [
        ...searchResultsOf(entry.webSearchResults),
        ...searchResultsOf(message?.webSearchResults)
      ];
      if (!text && images.length === 0 && searches.length === 0)
        return null;
      return {
        id: optionalString(entry.id),
        sender: "assistant",
        message: text,
        createTime: isoTime(entry.timestampMs),
        model: modelOf(entry),
        thinkingTrace: thinkingOf(entry) ?? thinkingOf(message ?? {}),
        generatedImageUrls: images.length ? images : undefined,
        webSearchResults: searches.length ? searches : undefined
      };
    }
    if (kind === "message") {
      const role = optionalString(entry.role) ?? "";
      const sender = entry.fromUser != null || role === "user" ? "human" : "assistant";
      const text = optionalString(entry.content) ?? optionalString(entry.query);
      const images = urlsOf(entry.generatedImageUrls);
      const searches = searchResultsOf(entry.webSearchResults);
      const attachments = Array.isArray(entry.fileAttachments) ? entry.fileAttachments : undefined;
      if (!text && images.length === 0 && searches.length === 0 && !attachments?.length && !thinkingOf(entry))
        return null;
      return {
        id: optionalString(entry.id),
        sender,
        message: sender === "assistant" ? text : undefined,
        query: sender === "human" ? text : undefined,
        createTime: isoTime(entry.timestampMs),
        model: modelOf(entry),
        thinkingTrace: thinkingOf(entry),
        generatedImageUrls: images.length ? images : undefined,
        webSearchResults: searches.length ? searches : undefined,
        fileAttachments: attachments
      };
    }
    return null;
  }
  function messagesFromEntries(entries) {
    const out = [];
    for (const entry of entries) {
      const message = entryToMessage(entry);
      if (message)
        out.push(message);
    }
    return out;
  }
  function messagesFromDom(root) {
    const out = [];
    for (const row of root.querySelectorAll(".sand-transcript-row")) {
      const copy = (row.querySelector(".sand-message-prose") ?? row).cloneNode(true);
      for (const noise of copy.querySelectorAll(".vpp-stamp, time.sand-row-timestamp, .sand-row-timestamp, .vpp-export, .vpp-export-formats")) {
        noise.remove();
      }
      const text = (copy.textContent ?? "").trim();
      if (!text)
        continue;
      const user = row.getAttribute("data-role") === "user";
      const time = row.querySelector("time[datetime]")?.getAttribute("datetime") ?? undefined;
      out.push({
        sender: user ? "human" : "assistant",
        message: user ? undefined : text,
        query: user ? text : undefined,
        createTime: isoTime(time)
      });
    }
    return out;
  }
  function toMarkdown(title, messages) {
    const lines = [`# ${title}`, ""];
    for (const m of messages) {
      const ts = formatTs(m.createTime);
      lines.push(`## ${senderLabel(m.sender)}${ts ? ` — ${ts}` : ""}${m.model ? ` (${m.model})` : ""}`, "");
      if (m.thinkingTrace)
        lines.push("<details><summary>Thinking</summary>", "", m.thinkingTrace, "", "</details>", "");
      const mdText = m.query || m.message;
      if (mdText)
        lines.push(mdText, "");
      if (m.generatedImageUrls?.length) {
        for (const url of m.generatedImageUrls)
          lines.push(`![image](${url})`);
        lines.push("");
      }
      if (m.webSearchResults?.length) {
        lines.push("**Web search results:**", "");
        for (const r of m.webSearchResults) {
          if (r.url)
            lines.push(`- [${r.title ?? r.url}](${r.url})`);
        }
        lines.push("");
      }
      lines.push("---", "");
    }
    return lines.join(`
`);
  }
  function toPlainText(title, messages) {
    const lines = [title, "=".repeat(title.length), ""];
    for (const m of messages) {
      const ts = formatTs(m.createTime);
      lines.push(`[${senderLabel(m.sender)}]${ts ? ` ${ts}` : ""}${m.model ? ` (${m.model})` : ""}`, "");
      if (m.thinkingTrace)
        lines.push("[Thinking]", m.thinkingTrace, "");
      const txt = m.query || m.message;
      if (txt)
        lines.push(txt, "");
      if (m.generatedImageUrls?.length) {
        for (const url of m.generatedImageUrls)
          lines.push(`  ${url}`);
        lines.push("");
      }
      if (m.webSearchResults?.length) {
        for (const r of m.webSearchResults) {
          if (r.url)
            lines.push(`  ${r.title ?? ""} - ${r.url}`);
        }
        lines.push("");
      }
      lines.push("-".repeat(40), "");
    }
    return lines.join(`
`);
  }
  var HTML_HEAD = [
    '<!DOCTYPE html><html><head><meta charset="utf-8">',
    "<style>",
    "body{font-family:system-ui,sans-serif;max-width:50rem;margin:2rem auto;padding:0 1rem;background:#0d0d0d;color:#e0e0e0}",
    ".m{margin:1.5rem 0;padding:1rem;border-radius:.5rem;border:1px solid #222}",
    ".h{background:#1a1a2e}.g{background:#111}",
    ".s{font-weight:600;margin-bottom:.5rem;color:#aaa}.t{font-size:.8rem;color:#666}",
    ".th{margin:.5rem 0;padding:.5rem;background:#1a1a1a;border-left:3px solid #444;font-size:.9rem;color:#999}",
    "a{color:#6ea8fe}",
    "</style></head><body>"
  ].join(`
`);
  function toHtml(title, messages) {
    const p = [HTML_HEAD, `<h1>${escapeHtml(title)}</h1>`];
    for (const m of messages) {
      const cls = m.sender.toLowerCase() === "human" ? "h" : "g";
      const ts = formatTs(m.createTime);
      p.push(`<div class="m ${cls}"><div class="s">${senderLabel(m.sender)} <span class="t">${ts ? escapeHtml(ts) : ""}${m.model ? ` · ${escapeHtml(m.model)}` : ""}</span></div>`);
      if (m.thinkingTrace)
        p.push(`<details><summary>Thinking</summary><div class="th">${escapeHtml(m.thinkingTrace)}</div></details>`);
      const text = m.query || m.message;
      if (text)
        p.push(`<div>${escapeHtml(text).replaceAll(`
`, "<br>")}</div>`);
      if (m.generatedImageUrls?.length) {
        for (const url of m.generatedImageUrls) {
          const safe = safeUrl(url);
          if (safe)
            p.push(`<img src="${escapeHtml(safe, true)}" style="max-width:100%;margin:.5rem 0">`);
        }
      }
      if (m.webSearchResults?.length) {
        p.push("<ul>");
        for (const r of m.webSearchResults) {
          if (!r.url)
            continue;
          const safe = safeUrl(r.url);
          if (safe)
            p.push(`<li><a href="${escapeHtml(safe, true)}" rel="noopener noreferrer">${escapeHtml(r.title ?? safe)}</a></li>`);
          else
            p.push(`<li>${escapeHtml(r.title ?? r.url)}</li>`);
        }
        p.push("</ul>");
      }
      p.push("</div>");
    }
    p.push("</body></html>");
    return p.join(`
`);
  }
  function renderExport(format, title, conversationId, messages, now = new Date) {
    const filename = `${sanitizeFilename(title, "chat")}.${format}`;
    switch (format) {
      case "json":
        return {
          content: JSON.stringify({ conversationId, title, exportedAt: now.toISOString(), messages }, null, 2),
          mime: "application/json",
          filename
        };
      case "md":
        return { content: toMarkdown(title, messages), mime: "text/markdown", filename };
      case "txt":
        return { content: toPlainText(title, messages), mime: "text/plain", filename };
      case "html":
        return { content: toHtml(title, messages), mime: "text/html", filename };
    }
  }
  function isStreamingEntry(raw) {
    return typeof raw === "object" && raw !== null && raw.isStreaming === true;
  }
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  async function loadAllHistory(store, actions, opts = {}) {
    const maxPages = opts.maxPages ?? 50;
    const deadline = (opts.now ?? Date.now)() + (opts.deadlineMs ?? 15000);
    const wait = opts.wait ?? sleep;
    const now = opts.now ?? Date.now;
    let pages = 0;
    while (now() < deadline) {
      const snap = store.get();
      if (snap.loadState === "failed") {
        try {
          actions.retry?.();
        } catch {
          return snap;
        }
        await wait(50);
        continue;
      }
      if (snap.loadState && snap.loadState !== "ready") {
        await wait(50);
        continue;
      }
      if (snap.isShowingRestoredTranscript || snap.isLoadingOlder) {
        await wait(50);
        continue;
      }
      if (!snap.hasOlder)
        return snap;
      if (pages >= maxPages)
        return snap;
      const first = entryId(snap.entries[0]);
      pages += 1;
      await actions.loadOlder();
      const after = store.get();
      if (after.hasOlder && entryId(after.entries[0]) === first)
        return after;
    }
    return store.get();
  }
  function entryId(raw) {
    return typeof raw === "object" && raw !== null && typeof raw.id === "string" ? raw.id : undefined;
  }
  function chatTargetFromClient(client, agentId) {
    if (typeof client !== "object" || client === null)
      return null;
    const rec = client;
    const currentId = rec.selection?.readCurrentAgentId?.();
    const id = agentId || (typeof currentId === "string" && currentId ? currentId : "");
    if (!id)
      return null;
    const currentSession = rec.selection?.readCurrentSessionId?.();
    const roster = rec.roster?.snapshots?.get?.();
    const agent = roster?.agentsById?.get?.(id);
    const row = roster?.agents?.rows?.find((r) => r.id === id);
    const title = optionalString(agent?.name) ?? optionalString(row?.name) ?? "Untitled Chat";
    const sessionId = typeof currentId === "string" && currentId === id && currentSession !== undefined ? currentSession : agent?.sessionId ?? agent?.currentSessionId ?? "";
    return { agentId: id, sessionId, title };
  }
  function transcriptSource(client, agentId, sessionId) {
    if (typeof client !== "object" || client === null || !("transcript" in client))
      return null;
    const transcript = client.transcript;
    if (typeof transcript !== "object" || transcript === null)
      return null;
    const api = transcript;
    if (typeof api.snapshotsFor !== "function")
      return null;
    try {
      api.retain?.(agentId, { sessionId });
    } catch {}
    const store = api.snapshotsFor(agentId, { sessionId });
    if (typeof store !== "object" || store === null || !("get" in store) || typeof store.get !== "function")
      return null;
    return {
      store,
      actions: {
        loadOlder: typeof api.loadOlder === "function" ? () => api.loadOlder(agentId, { sessionId }) : async () => {},
        retry: typeof api.load === "function" ? () => api.load(agentId, { sessionId }) : undefined
      }
    };
  }
  function downloadBlob(content, mime, filename, doc = document) {
    const blob = new Blob([content], { type: mime });
    const a = doc.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    doc.body?.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }
  function isRootAgentMenu(list) {
    if (list.closest(".vpp-export-formats, .vpp-export-menu-entry"))
      return false;
    if (list.closest('[data-component="menu-submenu-trigger"]'))
      return false;
    const positioner = list.closest('[data-component="menu-positioner"]');
    if (positioner?.parentElement?.closest("[data-component='menu-list'], [data-component='menu-popup-rows']"))
      return false;
    return true;
  }
  function openAgentTrigger(root) {
    const el = root.querySelector('button[data-agent-id][aria-expanded="true"]');
    const id = el?.getAttribute("data-agent-id");
    return el && id ? el : null;
  }
  function menuLists(root) {
    return [...root.querySelectorAll("[data-component='menu-list'], [data-component='menu-popup-rows']")];
  }
  function closeFormats(panel) {
    panel?.remove();
  }
  function placeFormats(panel, anchor) {
    const rect = anchor.getBoundingClientRect();
    const width = panel.offsetWidth || 180;
    const height = panel.offsetHeight || 160;
    const left = Math.round(Math.max(4, Math.min(rect.right + 4, window.innerWidth - width - 4)));
    const top = Math.round(Math.max(4, Math.min(rect.top, window.innerHeight - height - 4)));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }
  function formatPanel(doc, disabled, onPick) {
    const panel = doc.createElement("div");
    panel.className = "vpp-export-formats";
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-label", "Export format");
    for (const { fmt, label } of FORMATS) {
      const item = doc.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.textContent = label;
      if (disabled)
        item.setAttribute("aria-disabled", "true");
      item.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (disabled)
          return;
        onPick(fmt);
      });
      panel.append(item);
    }
    return panel;
  }
  function attachFormatMenu(anchor, disabled, onPick) {
    const doc = anchor.ownerDocument;
    const isDisabled = () => typeof disabled === "function" ? disabled() : disabled;
    const open = () => {
      closeFormats(doc.querySelector(".vpp-export-formats"));
      const panel = formatPanel(doc, isDisabled(), (fmt) => {
        closeFormats(panel);
        onPick(fmt);
      });
      doc.body.append(panel);
      placeFormats(panel, anchor);
      const dismiss = (event) => {
        if (event.type === "keydown" && event.key !== "Escape")
          return;
        if (event.type === "pointerdown" && event.target instanceof Node && (panel.contains(event.target) || anchor.contains(event.target)))
          return;
        closeFormats(panel);
        window.removeEventListener("pointerdown", dismiss, true);
        window.removeEventListener("keydown", dismiss, true);
        window.removeEventListener("blur", dismiss);
        window.removeEventListener("resize", dismiss);
      };
      window.addEventListener("pointerdown", dismiss, true);
      window.addEventListener("keydown", dismiss, true);
      window.addEventListener("blur", dismiss);
      window.addEventListener("resize", dismiss);
    };
    anchor.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      open();
    });
  }
  function injectExportMenu(list, onPick, disabled = false) {
    if (!isRootAgentMenu(list))
      return null;
    const scope = visualMenuScope(list);
    const existing = [...scope.querySelectorAll(".vpp-export-menu-entry")];
    const keep = existing[0] ?? null;
    for (const extra of existing.slice(1))
      extra.remove();
    if (keep) {
      if (keep.parentElement !== list)
        list.append(keep);
      return keep;
    }
    const doc = list.ownerDocument;
    const isDisabled = () => typeof disabled === "function" ? disabled() : disabled;
    const entry = doc.createElement("div");
    entry.className = "vpp-export-menu-entry";
    const sampleSep = list.querySelector("[data-component='menu-separator']");
    if (sampleSep) {
      const sep = sampleSep.cloneNode(true);
      sep.removeAttribute("id");
      entry.append(sep);
    }
    const sample = list.querySelector("[data-component='menu-row'], [data-component='menu-submenu-trigger'], [role='menuitem']");
    const tag = sample?.tagName?.toLowerCase();
    const item = doc.createElement(tag && tag !== "button" && tag !== "a" ? tag : "div");
    if (sample) {
      item.className = sample.className;
      const component = sample.getAttribute("data-component");
      if (component)
        item.setAttribute("data-component", component);
    } else {
      item.setAttribute("data-component", "menu-row");
    }
    item.classList.add("vpp-export-menu-item");
    item.setAttribute("role", "menuitem");
    item.removeAttribute("id");
    item.removeAttribute("tabindex");
    item.setAttribute("aria-haspopup", "menu");
    item.setAttribute("aria-label", "Export");
    if (isDisabled())
      item.setAttribute("aria-disabled", "true");
    if (sample && sample.querySelector("[data-component='menu-item-label'], [data-component='item-title']")) {
      const clone = sample.cloneNode(true);
      clone.removeAttribute("id");
      const label = clone.querySelector("[data-component='menu-item-label'], [data-component='item-title']");
      if (label)
        label.textContent = "Export";
      else
        clone.textContent = "Export";
      item.replaceChildren(...clone.childNodes);
    } else {
      item.textContent = "Export";
    }
    attachFormatMenu(item, isDisabled, onPick);
    entry.append(item);
    list.append(entry);
    return entry;
  }
  async function exportChat(ctx, client, agentId, format) {
    const target = chatTargetFromClient(client, agentId);
    const source = target ? transcriptSource(client, target.agentId, target.sessionId) : null;
    let messages = [];
    if (source) {
      try {
        const first = source.store.get();
        if (first.loadState !== "ready" || first.entries.length === 0)
          source.actions.retry?.();
        const snap = await loadAllHistory(source.store, source.actions);
        messages = messagesFromEntries(snap.entries);
      } catch (error) {
        ctx.log.error("Failed to read transcript store", error);
      }
    }
    if (messages.length === 0) {
      const currentId = chatTargetFromClient(client)?.agentId;
      if (!target || !currentId || target.agentId === currentId)
        messages = messagesFromDom(document);
    }
    if (messages.length === 0) {
      ctx.log.warn("Nothing to export");
      return;
    }
    const title = target?.title ?? document.querySelector(".sand-conversation-heading, .sand-chat-header [data-title], .sand-chat-header h1")?.textContent?.trim() ?? "Untitled Chat";
    const conversationId = target?.agentId ?? "";
    const file = renderExport(format, title, conversationId, messages);
    downloadBlob(file.content, file.mime, file.filename);
  }
  var EXPORT_CHROME = ".vpp-export, .vpp-export-formats, .vpp-export-menu-entry, .vpp-export-menu-item";
  function clearExportChrome(root = document) {
    for (const el of root.querySelectorAll(EXPORT_CHROME))
      el.remove();
    if (root !== document) {
      for (const el of document.querySelectorAll(EXPORT_CHROME))
        el.remove();
    }
  }
  function startExportChat(ctx, host = {}) {
    const root = host.root ?? document;
    let stopped = false;
    const paint = () => {
      if (stopped)
        return;
      const client = ctx.app.client;
      const trigger = openAgentTrigger(root);
      const streaming = Boolean(root.querySelector(".sand-message-typing") ?? document.querySelector(".sand-message-typing"));
      if (trigger) {
        for (const list of uniqueMenuTargets(menuLists(root).filter(isRootAgentMenu))) {
          injectExportMenu(list, (fmt) => {
            exportChat(ctx, client, trigger.getAttribute("data-agent-id") ?? undefined, fmt).catch((error) => {
              ctx.log.error("Failed to export chat", error);
            });
          }, streaming);
        }
      }
      const bar = root.querySelector(".sand-chat-header__controls") ?? document.querySelector(".sand-chat-header__controls");
      if (!bar)
        return;
      const show = bool(ctx, "showButton", true);
      const existing = bar.querySelector(".vpp-export");
      if (!show) {
        existing?.remove();
        document.querySelector(".vpp-export-formats")?.remove();
        return;
      }
      let btn = existing;
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("aria-label", "Export");
        btn.title = "Export";
        attachFormatMenu(btn, () => Boolean(document.querySelector(".sand-message-typing")), (fmt) => {
          exportChat(ctx, ctx.app.client, undefined, fmt).catch((error) => {
            ctx.log.error("Failed to export chat", error);
          });
        });
        bar.prepend(btn);
      }
      if (streaming)
        btn.setAttribute("aria-disabled", "true");
      else
        btn.removeAttribute("aria-disabled");
      paintNativeHeaderIcon(btn, "vpp-export", CURSOR_ICONS.desktopDownload, "Export");
    };
    const observeRoot = root instanceof Node ? root : document.documentElement;
    const unobserve = observe(observeRoot, paint);
    const unsubShow = ctx.settings.subscribe("showButton", paint);
    const unsubClient = ctx.app.onClient(paint);
    return {
      stop() {
        stopped = true;
        unobserve();
        unsubShow();
        unsubClient();
        clearExportChrome(root);
      },
      paint
    };
  }
  globalThis.BetterGrokBot?.define("vpp-export-chat", (ctx) => {
    const session = startExportChat(ctx);
    return { stop: () => session.stop() };
  });
})();
