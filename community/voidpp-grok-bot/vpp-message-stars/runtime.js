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

  // plugins/vpp-message-stars/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    startMessageStars: () => startMessageStars,
    starsForConversation: () => starsForConversation,
    starSvg: () => starSvg,
    starKey: () => starKey,
    rowSnippet: () => rowSnippet,
    rowOf: () => rowOf,
    roleOf: () => roleOf,
    pickHeaderAnchor: () => pickHeaderAnchor,
    openMessageMoreTrigger: () => openMessageMoreTrigger,
    normalizeStars: () => normalizeStars,
    messageMoreMenus: () => messageMoreMenus,
    messageIdOf: () => messageIdOf,
    jumpToMessage: () => jumpToMessage,
    isSearchControl: () => isSearchControl,
    isOpenMoreTrigger: () => isOpenMoreTrigger,
    isMoreTrigger: () => isMoreTrigger,
    isMessageMoreMenu: () => isMessageMoreMenu,
    injectStarMenuItem: () => injectStarMenuItem,
    headerBar: () => headerBar,
    headerAnchor: () => headerAnchor,
    groupStars: () => groupStars,
    currentConversationTitle: () => currentConversationTitle,
    currentConversationId: () => currentConversationId,
    createStarStore: () => createStarStore,
    controlLabel: () => controlLabel,
    clipSnippet: () => clipSnippet,
    STORAGE_KEY: () => STORAGE_KEY,
    SHARE_RE: () => SHARE_RE,
    SEARCH_RE: () => SEARCH_RE,
    MORE_RE: () => MORE_RE
  });

  // sdk/dom.ts
  function bool(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "boolean" ? v : fallback;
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

  // sdk/chat-activity.ts
  var AGENT_BUTTON = "button[data-agent-id]";
  var TYPING = ".sand-message-typing";
  var PREVIEW_MAX = 120;
  var LIVE_SELECTORS = ".sand-agent-item__corner-ring, .sand-agent-item__activity";
  var TITLE_SELECTORS = ".sand-agent-item__name, .sand-agent-item__title";
  var PREVIEW_SELECTORS = ".sand-agent-item__preview, .sand-agent-item__activity, .sand-agent-item__caption";
  var FIBER_WALK = 16;
  function isRecord(value) {
    return value != null && typeof value === "object";
  }
  function hasFlag(el, name) {
    const value = el.getAttribute(name);
    if (value === null)
      return false;
    return value !== "false";
  }
  function isCurrentAgent(el) {
    return el.getAttribute("aria-current") === "page" || hasFlag(el, "data-active");
  }
  function agentIdOf(el) {
    return (el.getAttribute("data-agent-id") ?? "").trim();
  }
  function tidy(text) {
    return text.replace(/\s+/g, " ").trim();
  }
  function agentTitleOf(el) {
    const named = el.querySelector(TITLE_SELECTORS);
    const text = tidy(named?.textContent ?? "");
    if (text)
      return text;
    const label = el.getAttribute("aria-label")?.split(",")[0]?.trim();
    return label || "Chat";
  }
  function agentPreviewOf(el, max = PREVIEW_MAX) {
    const node = el.querySelector(PREVIEW_SELECTORS);
    const text = tidy(node?.textContent ?? "");
    if (!text)
      return "";
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }
  function isLiveFacts(facts) {
    if (facts.awaitingUserResponse != null)
      return false;
    return !!(facts.isWorking || facts.isTyping || facts.isRunning || facts.isRunningTurn || facts.isComposingMessage);
  }
  function pickFacts(props) {
    const fromAgent = isRecord(props.agent) ? props.agent : isRecord(props.rosterAgent) ? props.rosterAgent : null;
    const source = fromAgent ?? props;
    const facts = {};
    let hit = false;
    for (const key of ["isWorking", "isTyping", "isRunning", "isComposingMessage", "isRunningTurn"]) {
      if (typeof source[key] === "boolean") {
        facts[key] = source[key];
        hit = true;
      }
    }
    if ("awaitingUserResponse" in source) {
      facts.awaitingUserResponse = source.awaitingUserResponse;
      hit = true;
    }
    return hit ? facts : null;
  }
  function reactSlot(el, prefix) {
    for (const key of Object.getOwnPropertyNames(el)) {
      if (key.startsWith(prefix))
        return el[key];
    }
    return;
  }
  function readFiberFacts(el) {
    let fiber = reactSlot(el, "__reactFiber$") ?? reactSlot(el, "__reactInternalInstance$");
    const props = reactSlot(el, "__reactProps$");
    if (isRecord(props)) {
      const fromProps = pickFacts(props);
      if (fromProps && isLiveFacts(fromProps))
        return fromProps;
    }
    for (let depth = 0;depth < FIBER_WALK && isRecord(fiber); depth++) {
      for (const key of ["memoizedProps", "pendingProps"]) {
        const value = fiber[key];
        if (isRecord(value)) {
          const facts = pickFacts(value);
          if (facts)
            return facts;
        }
      }
      fiber = fiber.return;
    }
    return isRecord(props) ? pickFacts(props) : null;
  }
  function transcriptIsTyping(root = document) {
    return root.querySelector(TYPING) !== null;
  }
  function isLiveAgent(el, transcriptTyping = false) {
    if (hasFlag(el, "data-awaiting"))
      return false;
    if (hasFlag(el, "data-composing"))
      return true;
    if (el.querySelector(LIVE_SELECTORS) !== null)
      return true;
    const facts = readFiberFacts(el);
    if (facts) {
      if (facts.awaitingUserResponse != null)
        return false;
      if (isLiveFacts(facts))
        return true;
    }
    return transcriptTyping && isCurrentAgent(el);
  }
  function listAgentButtons(root = document) {
    const scope = root.querySelector?.("aside.sand-agents-sidebar") ?? root;
    const seen = new Set;
    const out = [];
    for (const node of scope.querySelectorAll(AGENT_BUTTON)) {
      if (!(node instanceof HTMLElement))
        continue;
      const id = agentIdOf(node);
      if (!id || seen.has(id))
        continue;
      seen.add(id);
      out.push(node);
    }
    return out;
  }
  function snapshotChats(root = document, transcriptTyping = transcriptIsTyping(root)) {
    return listAgentButtons(root).map((button) => {
      const awaiting = hasFlag(button, "data-awaiting");
      return {
        id: agentIdOf(button),
        title: agentTitleOf(button),
        preview: agentPreviewOf(button),
        live: !awaiting && isLiveAgent(button, transcriptTyping),
        current: isCurrentAgent(button),
        awaiting,
        button
      };
    });
  }

  // plugins/vpp-message-stars/header.ts
  var MORE_RE = /^(more|更多|conversation actions|对话操作|会话操作)$/i;
  var SHARE_RE = /^(share|share project|create share link)$/i;
  var SEARCH_RE = /^(search|find|find in (?:chat|conversation)|search (?:in |this )?(?:chat|conversation)|查找|搜索|搜索此对话|在对话中搜索)$/i;
  function controlLabel(el) {
    if (!(el instanceof HTMLElement))
      return "";
    return (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim();
  }
  function pickHeaderAnchor(buttons) {
    const visible = buttons.map((button, index) => ({ button, index })).filter(({ button }) => !button.skipped);
    if (!visible.length)
      return -1;
    const search = visible.find(({ button }) => SEARCH_RE.test(button.label));
    if (search)
      return search.index;
    const more = [...visible].reverse().find(({ button }) => MORE_RE.test(button.label));
    if (more)
      return more.index;
    const share = [...visible].reverse().find(({ button }) => SHARE_RE.test(button.label));
    if (share)
      return share.index;
    return visible[visible.length - 1]?.index ?? -1;
  }
  var OWN = "vpp-stars-toggle";
  var SEARCH_SEL = "button.bgb-chat-search-button, button[aria-label='Search this conversation']";
  function headerBar(root) {
    return root.querySelector(".sand-chat-header__controls");
  }
  function isSearchControl(el) {
    if (!(el instanceof HTMLElement))
      return false;
    if (el.classList.contains("bgb-chat-search-button"))
      return true;
    return SEARCH_RE.test(controlLabel(el));
  }
  function headerAnchor(root) {
    const bar = headerBar(root);
    if (!bar)
      return null;
    const search = bar.querySelector(SEARCH_SEL);
    if (search && !search.classList.contains(OWN) && !search.closest(".vpp-stars-panel"))
      return search;
    const nodes = [...bar.querySelectorAll("button")].filter((el) => !el.classList.contains(OWN) && !el.closest(".vpp-stars-panel"));
    const labeled = nodes.find(isSearchControl);
    if (labeled)
      return labeled;
    const index = pickHeaderAnchor(nodes.map((el) => ({ label: controlLabel(el) })));
    return index >= 0 ? nodes[index] ?? null : null;
  }

  // plugins/vpp-message-stars/model.ts
  var SNIPPET_MAX = 60;
  function starKey(conversationId, messageId) {
    return `${conversationId}:${messageId}`;
  }
  function clipSnippet(raw) {
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text)
      return "";
    return text.length > SNIPPET_MAX ? `${text.slice(0, SNIPPET_MAX)}…` : text;
  }
  function groupStars(stars, currentCid, leafIds, titles, knownIds) {
    const byCid = new Map;
    for (const star of stars) {
      if (!star.conversationId || !star.messageId)
        continue;
      const list = byCid.get(star.conversationId);
      if (list)
        list.push(star);
      else
        byCid.set(star.conversationId, [star]);
    }
    const leafIndex = new Map;
    for (let i = 0;i < leafIds.length; i++)
      leafIndex.set(leafIds[i] ?? "", i);
    const groups = [];
    for (const [cid, items] of byCid) {
      const current = !!currentCid && cid === currentCid;
      const sorted = items.slice().sort((a, b) => {
        if (current) {
          const ai = leafIndex.get(a.messageId);
          const bi = leafIndex.get(b.messageId);
          if (ai != null && bi != null)
            return ai - bi;
          if (ai != null)
            return -1;
          if (bi != null)
            return 1;
        }
        return b.starredAt - a.starredAt;
      });
      const stored = sorted.find((item) => item.conversationTitle)?.conversationTitle;
      const title = titles[cid] || stored || "Chat";
      const missing = !current && knownIds != null && knownIds.size > 0 && !knownIds.has(cid);
      groups.push({ conversationId: cid, title, current, missing, items: sorted });
    }
    groups.sort((a, b) => {
      if (a.current !== b.current)
        return a.current ? -1 : 1;
      const at = a.items.reduce((max, item) => Math.max(max, item.starredAt), 0);
      const bt = b.items.reduce((max, item) => Math.max(max, item.starredAt), 0);
      return bt - at;
    });
    return groups;
  }
  function starsForConversation(list, cid) {
    if (!cid)
      return [];
    return list.filter((star) => star.conversationId === cid);
  }
  function isStarredMessage(value) {
    if (!value || typeof value !== "object")
      return false;
    const item = value;
    return typeof item.conversationId === "string" && item.conversationId.length > 0 && typeof item.messageId === "string" && item.messageId.length > 0;
  }
  function normalizeStars(value) {
    if (!Array.isArray(value))
      return [];
    const out = [];
    const seen = new Set;
    for (const item of value) {
      if (!isStarredMessage(item))
        continue;
      const key = starKey(item.conversationId, item.messageId);
      if (seen.has(key))
        continue;
      seen.add(key);
      out.push({
        conversationId: item.conversationId,
        messageId: item.messageId,
        role: item.role === "user" ? "user" : "assistant",
        snippet: typeof item.snippet === "string" ? item.snippet : "",
        conversationTitle: typeof item.conversationTitle === "string" && item.conversationTitle ? item.conversationTitle : undefined,
        starredAt: typeof item.starredAt === "number" && Number.isFinite(item.starredAt) ? item.starredAt : 0
      });
    }
    return out;
  }

  // plugins/vpp-message-stars/store.ts
  var STORAGE_KEY = "stars";
  function createStarStore(storage, onChange, key = STORAGE_KEY) {
    let disk = normalizeStars(storage.get(key, []));
    const unsub = storage.subscribe(key, () => {
      disk = normalizeStars(storage.get(key, []));
      onChange();
    });
    const write = () => {
      storage.set(key, disk, { requirePersistence: true });
      onChange();
    };
    return {
      stars: () => disk.slice(),
      hasStar(conversationId, messageId) {
        return disk.some((item) => item.conversationId === conversationId && item.messageId === messageId);
      },
      putStar(item) {
        const keyOf = starKey(item.conversationId, item.messageId);
        disk = disk.filter((row) => starKey(row.conversationId, row.messageId) !== keyOf);
        disk.push(item);
        write();
      },
      dropStar(conversationId, messageId) {
        const next = disk.filter((row) => starKey(row.conversationId, row.messageId) !== starKey(conversationId, messageId));
        if (next.length === disk.length)
          return;
        disk = next;
        write();
      },
      reload() {
        disk = normalizeStars(storage.get(key, []));
        onChange();
      },
      stop() {
        unsub();
      }
    };
  }

  // plugins/vpp-message-stars/runtime.ts
  var NS = "http://www.w3.org/2000/svg";
  var STAR_D = "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";
  var TRAY = ".sand-message-hover-actions";
  var ROW = ".sand-transcript-row";
  var PENDING_MS = 8000;
  var HOVER_OPEN_MS = 120;
  var HOVER_CLOSE_MS = 180;
  var FLASH_MS = 1600;
  function starSvg(size = 16) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", STAR_D);
    svg.append(path);
    return svg;
  }
  function currentConversationId(root = document, client) {
    const fromDom = snapshotChats(root).find((snap) => snap.current)?.id ?? "";
    if (fromDom)
      return fromDom;
    if (client && typeof client === "object") {
      const rec = client;
      const id = rec.selection?.readCurrentAgentId?.();
      if (typeof id === "string" && id.trim())
        return id.trim();
    }
    return "";
  }
  function currentConversationTitle(root, cid) {
    const snap = snapshotChats(root).find((item) => item.id === cid);
    if (snap?.title)
      return snap.title;
    const doc = root instanceof Document ? root : document;
    return doc.querySelector(".sand-chat-header__name")?.textContent?.trim() || "";
  }
  function rowOf(node) {
    return node?.closest(ROW) ?? null;
  }
  function messageIdOf(row) {
    if (!row)
      return "";
    const own = (row.getAttribute("data-entry-id") ?? "").trim();
    if (own)
      return own;
    const nested = (row.querySelector("[data-entry-id]")?.getAttribute("data-entry-id") ?? "").trim();
    if (nested)
      return nested;
    return (row.getAttribute("data-row-key") ?? "").trim();
  }
  function roleOf(row) {
    return row?.getAttribute("data-role") === "user" ? "user" : "assistant";
  }
  function rowSnippet(row) {
    if (!row)
      return "";
    const source = row.querySelector(".sand-message-prose") ?? row;
    const copy = source.cloneNode(true);
    if (!(copy instanceof HTMLElement))
      return "";
    copy.querySelectorAll("button, [role='button'], time, .vpp-stamp, .vpp-stars-bubble, .sand-message-hover-actions").forEach((node) => node.remove());
    return clipSnippet(copy.textContent ?? "");
  }
  function jumpToMessage(messageId, root = document) {
    if (!messageId)
      return false;
    let row = null;
    try {
      const id = CSS.escape(messageId);
      row = root.querySelector(`${ROW}[data-entry-id="${id}"]`) ?? root.querySelector(`${ROW}[data-row-key="${id}"]`);
    } catch {
      row = null;
    }
    if (!row) {
      row = [...root.querySelectorAll(ROW)].find((el) => messageIdOf(el) === messageId) ?? null;
    }
    if (!row)
      return false;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.classList.add("vpp-stars-flash");
    window.setTimeout(() => row?.classList.remove("vpp-stars-flash"), FLASH_MS);
    return true;
  }
  function finePointer() {
    try {
      return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    } catch {
      return false;
    }
  }
  function signature(groups) {
    return groups.map((group) => `${group.conversationId}:${group.title}:${group.items.map((item) => `${item.messageId}:${item.snippet}`).join(",")}`).join(";");
  }
  function leafIds(root) {
    return [...root.querySelectorAll(ROW)].map(messageIdOf).filter(Boolean);
  }
  function paintBubble(btn, tray, on, id, role) {
    const sib = tray.querySelector(":scope .sand-message-hover-actions__button:not(.vpp-stars-bubble)");
    const extras = ["vpp-stars-bubble", "vpp-stars-on"];
    const tokens = sib ? [...sib.classList].filter((name) => !extras.includes(name)) : ["sand-message-hover-actions__button"];
    btn.className = [...tokens, "vpp-stars-bubble", ...on ? ["vpp-stars-on"] : []].join(" ");
    btn.dataset.entryId = id;
    btn.dataset.role = role;
    const label = on ? "Unstar" : "Star";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function isMoreTrigger(el) {
    if (!(el instanceof HTMLElement))
      return false;
    if (el.classList.contains("vpp-stars-bubble") || el.classList.contains("vpp-stars-toggle") || el.classList.contains("vpp-stars-menu-item"))
      return false;
    if (!el.closest(TRAY))
      return false;
    if (MORE_RE.test(controlLabel(el)))
      return true;
    const popup = el.getAttribute("aria-haspopup");
    if (popup === "menu" || popup === "true")
      return true;
    return Boolean(el.querySelector("[data-icon-name='dots-3-horizontal'], [data-icon-name='more']"));
  }
  function isOpenMoreTrigger(el) {
    if (!isMoreTrigger(el))
      return false;
    return el.getAttribute("aria-expanded") === "true" || el.getAttribute("data-state") === "open";
  }
  function openMessageMoreTrigger(root) {
    for (const tray of root.querySelectorAll(TRAY)) {
      for (const btn of tray.querySelectorAll("button")) {
        if (isOpenMoreTrigger(btn))
          return btn;
      }
    }
    return null;
  }
  function messageMoreMenus(root) {
    return [...root.querySelectorAll("[data-component='menu-list'], [data-component='menu-popup-rows'], [role='menu']")];
  }
  function isMessageMoreMenu(list, trigger = null) {
    if (list.closest(".vpp-stars-menu-entry, .vpp-stars-panel, .vpp-export-formats, .vpp-export-menu-entry"))
      return false;
    if (list.closest("[data-component='menu-submenu-trigger']"))
      return false;
    if (list.querySelector(".vpp-export-menu-entry"))
      return false;
    if (!list.querySelector("[data-component='menu-row'], [role='menuitem']"))
      return false;
    if (list.closest(".sand-chat-header, .sand-agents-sidebar"))
      return false;
    if (document.querySelector('button[data-agent-id][aria-expanded="true"]'))
      return false;
    return trigger != null || Boolean(list.closest(TRAY));
  }
  function officialMenuRow(list) {
    return [...list.querySelectorAll("[data-component='menu-row'], [role='menuitem']")].find((el) => !el.closest(".vpp-stars-menu-entry") && !el.classList.contains("vpp-stars-menu-item")) ?? null;
  }
  var OFFICIAL_LEADING = "svg, i[data-icon-name], i.cursor-icon, [data-component='menu-item-left'], [data-component='item-leading']";
  function replaceStarLeading(item) {
    let lead = item.querySelector(".vpp-stars-menu-leading");
    if (!lead) {
      const icon = item.querySelector(OFFICIAL_LEADING);
      if (icon) {
        icon.replaceChildren(starSvg(16));
        icon.classList.add("vpp-stars-menu-leading");
        icon.setAttribute("aria-hidden", "true");
        if (icon.hasAttribute("data-icon-name"))
          icon.setAttribute("data-icon-name", "star");
        icon.style.setProperty("--cursor-icon-content", '""');
        return;
      }
      lead = item.ownerDocument.createElement("span");
      lead.className = "vpp-stars-menu-leading";
      lead.setAttribute("aria-hidden", "true");
      item.prepend(lead);
    }
    lead.replaceChildren(starSvg(16));
  }
  function createOfficialMenuItem(doc, sample, extraClass) {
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
    item.classList.add(extraClass);
    item.setAttribute("role", "menuitem");
    item.removeAttribute("id");
    item.removeAttribute("tabindex");
    item.removeAttribute("data-highlighted");
    item.removeAttribute("data-selected");
    item.removeAttribute("data-state");
    return item;
  }
  function paintStarMenuItem(item, on, sample, onToggle) {
    const label = on ? "Unstar" : "Star";
    if (!item.querySelector("[data-component='menu-item-label'], [data-component='item-title'], .vpp-stars-menu-label") && sample?.querySelector("[data-component='menu-item-label'], [data-component='item-title']")) {
      const clone = sample.cloneNode(true);
      clone.removeAttribute("id");
      item.replaceChildren(...clone.childNodes);
    } else if (!item.querySelector(".vpp-stars-menu-label") && !item.querySelector("[data-component='menu-item-label'], [data-component='item-title']")) {
      if (!item.querySelector(".vpp-stars-menu-leading")) {
        item.replaceChildren();
        const lead = item.ownerDocument.createElement("span");
        lead.className = "vpp-stars-menu-leading";
        lead.setAttribute("aria-hidden", "true");
        const text2 = item.ownerDocument.createElement("span");
        text2.className = "vpp-stars-menu-label";
        item.append(lead, text2);
      }
    }
    item.setAttribute("role", "menuitem");
    item.setAttribute("aria-label", label);
    item.setAttribute("aria-pressed", on ? "true" : "false");
    item.classList.toggle("vpp-stars-on", on);
    const text = item.querySelector("[data-component='menu-item-label'], [data-component='item-title'], .vpp-stars-menu-label");
    if (text)
      text.textContent = label;
    else if (![...item.childNodes].some((node) => node instanceof Element))
      item.textContent = label;
    replaceStarLeading(item);
    item.onpointerdown = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    item.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onToggle();
    };
  }
  function injectStarMenuItem(list, on, onToggle) {
    const scope = visualMenuScope(list);
    const entries = [...scope.querySelectorAll(".vpp-stars-menu-entry")];
    const loose = [...scope.querySelectorAll(".vpp-stars-menu-item")].filter((el) => !el.closest(".vpp-stars-menu-entry"));
    let entry = entries[0] ?? null;
    for (const extra of entries.slice(1))
      extra.remove();
    for (const extra of loose)
      extra.remove();
    const doc = list.ownerDocument;
    if (!entry) {
      entry = doc.createElement("div");
      entry.className = "vpp-stars-menu-entry";
      entry.append(createOfficialMenuItem(doc, officialMenuRow(list), "vpp-stars-menu-item"));
    }
    if (entry.parentElement !== list)
      list.append(entry);
    let item = entry.querySelector(".vpp-stars-menu-item") ?? entry;
    if (item.tagName === "BUTTON" || item.tagName === "A") {
      const next = createOfficialMenuItem(doc, officialMenuRow(list), "vpp-stars-menu-item");
      item.replaceWith(next);
      item = next;
    }
    if (!item.classList.contains("vpp-stars-menu-item"))
      item.classList.add("vpp-stars-menu-item");
    paintStarMenuItem(item, on, officialMenuRow(list), onToggle);
    return entry;
  }
  function paintStarHeaderButton(btn, native) {
    if (native) {
      const extras = ["vpp-stars-toggle"];
      const tokens = String(native.className).split(/\s+/).filter((name) => {
        if (!name || extras.includes(name))
          return false;
        if (name === "bgb-chat-search-button" || name.startsWith("vpp-") || name.startsWith("bgb-"))
          return false;
        return true;
      });
      btn.className = [...tokens, ...extras].join(" ");
      for (const name of ["data-sentiment", "data-size", "data-variant", "data-surface"]) {
        const value = native.getAttribute(name);
        if (value)
          btn.setAttribute(name, value);
      }
      const kitSrc = native.querySelector(".sand-kit-icon");
      if (kitSrc && !btn.querySelector(".sand-kit-icon")) {
        const kit = btn.ownerDocument.createElement("span");
        kit.setAttribute("aria-hidden", "true");
        kit.className = String(kitSrc.className);
        const kitSize = kitSrc.getAttribute("data-size");
        if (kitSize)
          kit.setAttribute("data-size", kitSize);
        const existing = btn.querySelector("svg") ?? starSvg();
        kit.append(existing);
        btn.replaceChildren(kit);
      }
    }
    if (!btn.querySelector("svg"))
      btn.append(starSvg());
    btn.setAttribute("aria-label", "Starred messages");
    btn.title = "Starred messages";
  }
  function startMessageStars(ctx, host = {}) {
    const root = host.root ?? document;
    const store = createStarStore(ctx.storage, () => schedule());
    let toggleBtn = null;
    let panel = null;
    let listOpen = false;
    let hoverOpen = false;
    let hoverTimer = 0;
    let panelKey = "";
    let pending = null;
    let pendingTimer = 0;
    let stopped = false;
    const now = () => host.now?.() ?? performance.now();
    const listVisible = () => listOpen || hoverOpen;
    const clearHoverTimer = () => {
      if (hoverTimer)
        window.clearTimeout(hoverTimer);
      hoverTimer = 0;
    };
    const overStarChrome = (node) => node instanceof Node && !!(toggleBtn?.contains(node) || panel?.contains(node));
    const closePanel = () => {
      panel?.remove();
      panel = null;
      panelKey = "";
      toggleBtn?.classList.remove("vpp-stars-open");
      toggleBtn?.setAttribute("aria-expanded", "false");
    };
    const hideList = () => {
      listOpen = false;
      hoverOpen = false;
      clearHoverTimer();
      closePanel();
    };
    const wantHoverOpen = () => {
      if (!finePointer())
        return;
      clearHoverTimer();
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        hoverOpen = true;
        schedule();
      }, HOVER_OPEN_MS);
    };
    const wantHoverClose = () => {
      if (listOpen)
        return;
      clearHoverTimer();
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        hoverOpen = false;
        closePanel();
      }, HOVER_CLOSE_MS);
    };
    const capture = (cid, row, id, hint) => ({
      conversationId: cid,
      messageId: id,
      role: hint?.role ?? roleOf(row),
      snippet: clipSnippet(hint?.snippet || "") || rowSnippet(row) || "Starred",
      conversationTitle: currentConversationTitle(root, cid) || hint?.conversationTitle || undefined,
      starredAt: Date.now()
    });
    const toggleStar = (cid, id, row, hint) => {
      if (!cid || !id)
        return;
      if (store.hasStar(cid, id))
        store.dropStar(cid, id);
      else
        store.putStar(capture(cid, row, id, hint));
    };
    const clearPending = () => {
      pending = null;
      if (pendingTimer)
        window.clearInterval(pendingTimer);
      pendingTimer = 0;
    };
    const settlePending = () => {
      if (!pending)
        return;
      if (now() > pending.until) {
        clearPending();
        return;
      }
      if (jumpToMessage(pending.id, root))
        clearPending();
    };
    const armPending = (messageId) => {
      pending = { id: messageId, until: now() + PENDING_MS };
      if (pendingTimer)
        window.clearInterval(pendingTimer);
      pendingTimer = window.setInterval(settlePending, 200);
      settlePending();
    };
    const openStar = (star) => {
      hideList();
      if (!jumpToMessage(star.messageId, root))
        armPending(star.messageId);
    };
    const cidOf = () => currentConversationId(root, ctx.app.client);
    const onBubbleClick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const btn = ev.currentTarget;
      if (!(btn instanceof HTMLElement))
        return;
      const id = btn.dataset.entryId || "";
      const cid = cidOf();
      const tray = btn.closest(TRAY);
      toggleStar(cid, id, rowOf(tray) ?? rowOf(btn), { role: btn.dataset.role === "user" ? "user" : "assistant" });
    };
    const makeBubble = () => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sand-message-hover-actions__button vpp-stars-bubble";
      btn.append(starSvg());
      btn.addEventListener("click", onBubbleClick);
      return btn;
    };
    let armedMore = null;
    const paintMenus = () => {
      if (!bool(ctx, "starInMoreMenu", true)) {
        for (const el of (root instanceof Document ? root : document).querySelectorAll(".vpp-stars-menu-entry"))
          el.remove();
        return;
      }
      const scope = root instanceof Document || root instanceof Element ? root : document;
      const open = openMessageMoreTrigger(scope) ?? (armedMore && scope.contains(armedMore) ? armedMore : null);
      const trays = [...scope.querySelectorAll(TRAY)];
      const trigger = open ?? (trays.length === 1 ? [...trays[0].querySelectorAll("button")].find(isMoreTrigger) ?? null : null);
      const row = rowOf(trigger) ?? (trays.length === 1 ? rowOf(trays[0]) : null);
      const id = messageIdOf(row);
      const cid = cidOf();
      const lists = uniqueMenuTargets(messageMoreMenus(scope).filter((list) => isMessageMoreMenu(list, trigger)));
      if (!trigger && !lists.length) {
        for (const el of scope.querySelectorAll(".vpp-stars-menu-entry, .vpp-stars-menu-item"))
          el.remove();
        return;
      }
      if (!cid || !id || !lists.length)
        return;
      const on = store.hasStar(cid, id);
      const kept = new Set;
      for (const list of lists) {
        const entry = injectStarMenuItem(list, on, () => toggleStar(cid, id, row, { role: roleOf(row) }));
        if (entry)
          kept.add(entry);
      }
      for (const el of scope.querySelectorAll(".vpp-stars-menu-entry")) {
        if (!kept.has(el))
          el.remove();
      }
    };
    const paintBubbles = () => {
      if (bool(ctx, "starInMoreMenu", true)) {
        for (const btn of root.querySelectorAll(".vpp-stars-bubble"))
          btn.remove();
        return;
      }
      const cid = cidOf();
      const keep = new Set;
      for (const tray of root.querySelectorAll(TRAY)) {
        const row = rowOf(tray);
        const id = messageIdOf(row);
        if (!cid || !id)
          continue;
        let btn = tray.querySelector(":scope .vpp-stars-bubble");
        if (!btn) {
          btn = makeBubble();
          tray.append(btn);
        } else if (tray.lastElementChild !== btn) {
          tray.append(btn);
        }
        paintBubble(btn, tray, store.hasStar(cid, id), id, roleOf(row));
        keep.add(btn);
      }
      for (const btn of root.querySelectorAll(".vpp-stars-bubble")) {
        if (!keep.has(btn))
          btn.remove();
      }
    };
    const appendList = (container, groups) => {
      const head = document.createElement("div");
      head.className = "vpp-stars-head";
      const mark = document.createElement("span");
      mark.className = "vpp-stars-mark";
      mark.append(starSvg());
      head.append(mark, document.createTextNode("Starred"));
      const body = document.createElement("div");
      body.className = "vpp-stars-body";
      for (const group of groups) {
        for (const star of group.items) {
          const row = document.createElement("div");
          row.className = "vpp-stars-row";
          const jump = document.createElement("button");
          jump.type = "button";
          jump.className = "vpp-stars-jump";
          const role = document.createElement("span");
          role.className = "vpp-stars-role";
          role.textContent = star.role === "user" ? "You" : "Grok";
          const snip = document.createElement("span");
          snip.className = "vpp-stars-snip";
          snip.textContent = star.snippet;
          jump.append(role, snip);
          jump.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            openStar(star);
          });
          const unstar = document.createElement("button");
          unstar.type = "button";
          unstar.className = "vpp-stars-unstar";
          unstar.setAttribute("aria-label", "Unstar");
          unstar.title = "Unstar";
          unstar.append(starSvg(14));
          unstar.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            store.dropStar(star.conversationId, star.messageId);
          });
          row.append(jump, unstar);
          body.append(row);
        }
      }
      if (!groups.length) {
        const empty = document.createElement("div");
        empty.className = "vpp-stars-sub";
        empty.textContent = "No starred messages in this chat";
        body.append(empty);
      }
      container.append(head, body);
    };
    const placeOpenPanel = (anchor) => {
      if (!panel)
        return;
      const width = panel.offsetWidth || 288;
      const height = panel.offsetHeight || 160;
      let left = anchor.right - width;
      let top = anchor.bottom + 6;
      if (top + height > window.innerHeight - 8)
        top = Math.max(8, anchor.top - height - 6);
      const maxH = Math.max(120, window.innerHeight - top - 8);
      panel.style.maxHeight = `${Math.round(Math.min(maxH, window.innerHeight - 16))}px`;
      panel.style.left = `${Math.round(Math.max(8, Math.min(left, window.innerWidth - width - 8)))}px`;
      panel.style.top = `${Math.round(Math.max(8, top))}px`;
    };
    const ensureToggle = () => {
      if (toggleBtn)
        return toggleBtn;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "vpp-stars-toggle";
      btn.setAttribute("aria-label", "Starred messages");
      btn.title = "Starred messages";
      btn.setAttribute("aria-expanded", "false");
      btn.append(starSvg());
      btn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      btn.addEventListener("pointerenter", wantHoverOpen);
      btn.addEventListener("pointerleave", (ev) => {
        if (overStarChrome(ev.relatedTarget))
          return;
        wantHoverClose();
      });
      btn.addEventListener("focusin", wantHoverOpen);
      btn.addEventListener("focusout", (ev) => {
        if (overStarChrome(ev.relatedTarget))
          return;
        wantHoverClose();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        listOpen = !listOpen;
        hoverOpen = listOpen;
        clearHoverTimer();
        if (!listOpen)
          closePanel();
        schedule();
      });
      toggleBtn = btn;
      return btn;
    };
    const paintRail = () => {
      if (!bool(ctx, "showInHeader", true)) {
        hideList();
        toggleBtn?.remove();
        toggleBtn = null;
        return;
      }
      const bar = headerBar(root);
      const dock = headerAnchor(root);
      if (!bar) {
        hideList();
        toggleBtn?.remove();
        toggleBtn = null;
        return;
      }
      const btn = ensureToggle();
      paintStarHeaderButton(btn, dock);
      if (dock) {
        const box = dock.getBoundingClientRect();
        if (box.width >= 16 && box.height >= 16) {
          btn.style.width = `${Math.round(box.width)}px`;
          btn.style.height = `${Math.round(box.height)}px`;
        }
        if (btn.parentElement !== dock.parentElement || btn.nextElementSibling !== dock)
          dock.before(btn);
      } else if (btn.parentElement !== bar) {
        bar.append(btn);
      }
      const cid = cidOf();
      const mine = starsForConversation(store.stars(), cid);
      btn.classList.toggle("vpp-stars-here", mine.length > 0);
      if (!listVisible()) {
        closePanel();
        return;
      }
      const titles = cid ? { [cid]: currentConversationTitle(root, cid) } : {};
      const groups = groupStars(mine, cid, leafIds(root), titles, null);
      const key = signature(groups);
      if (!panel || panelKey !== key) {
        panel?.remove();
        const next = document.createElement("div");
        next.className = "vpp-stars-panel";
        next.setAttribute("role", "dialog");
        next.setAttribute("aria-label", "Starred messages");
        appendList(next, groups);
        next.addEventListener("pointerenter", () => {
          if (!finePointer())
            return;
          clearHoverTimer();
          hoverOpen = true;
        });
        next.addEventListener("pointerleave", (ev) => {
          if (overStarChrome(ev.relatedTarget))
            return;
          wantHoverClose();
        });
        const mount = root instanceof Element ? root : document.body;
        mount.append(next);
        panel = next;
        panelKey = key;
      }
      const anchor = btn.getBoundingClientRect();
      if (anchor.width > 1)
        placeOpenPanel(anchor);
      btn.classList.add("vpp-stars-open");
      btn.setAttribute("aria-expanded", "true");
    };
    const paintAll = () => {
      if (stopped)
        return;
      paintBubbles();
      paintMenus();
      paintRail();
      settlePending();
    };
    const schedule = () => {
      if (stopped)
        return;
      paintAll();
    };
    const onPointerDown = (ev) => {
      const { target } = ev;
      if (target instanceof Element) {
        const btn = target.closest("button");
        if (btn && isMoreTrigger(btn))
          armedMore = btn;
      }
      if (!listVisible())
        return;
      if (!(target instanceof Node))
        return;
      if (panel?.contains(target) || toggleBtn?.contains(target))
        return;
      hideList();
    };
    const onKeyDown = (ev) => {
      if (ev.key !== "Escape" || !listVisible())
        return;
      ev.preventDefault();
      hideList();
    };
    const listenTarget = root instanceof Element ? root : document;
    listenTarget.addEventListener("pointerdown", onPointerDown, true);
    listenTarget.addEventListener("pointerover", schedule, true);
    listenTarget.addEventListener("focusin", schedule, true);
    listenTarget.addEventListener("keydown", onKeyDown, true);
    const unobserve = observe(root instanceof Node ? root : document.documentElement, schedule);
    const unsubSetting = ctx.settings.subscribe("showInHeader", schedule);
    const unsubMoreSetting = ctx.settings.subscribe("starInMoreMenu", schedule);
    const unsubClient = ctx.app.onClient(schedule);
    schedule();
    return {
      stop() {
        stopped = true;
        hideList();
        clearPending();
        unsubSetting();
        unsubMoreSetting();
        unsubClient();
        unobserve();
        listenTarget.removeEventListener("pointerdown", onPointerDown, true);
        listenTarget.removeEventListener("pointerover", schedule, true);
        listenTarget.removeEventListener("focusin", schedule, true);
        listenTarget.removeEventListener("keydown", onKeyDown, true);
        toggleBtn?.remove();
        toggleBtn = null;
        panel?.remove();
        panel = null;
        const scope = root instanceof Document ? root : document;
        for (const el of scope.querySelectorAll(".vpp-stars-toggle, .vpp-stars-panel, .vpp-stars-bubble, .vpp-stars-menu-entry, .vpp-stars-menu-item")) {
          el.remove();
        }
        store.stop();
      },
      store,
      paint: schedule
    };
  }
  globalThis.BetterGrokBot?.define("vpp-message-stars", (ctx) => {
    const session = startMessageStars(ctx);
    return { stop: () => session.stop() };
  });
})();
