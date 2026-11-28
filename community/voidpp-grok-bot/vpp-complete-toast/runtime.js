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

  // plugins/vpp-complete-toast/runtime.ts
  var exports_runtime = {};
  __export(exports_runtime, {
    startCompleteToast: () => startCompleteToast,
    snapshotChats: () => snapshotChats,
    navigateToChat: () => navigateToChat,
    isLiveAgent: () => isLiveAgent,
    diffFinishes: () => diffFinishes,
    createToastController: () => createToastController,
    createChatMonitor: () => createChatMonitor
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

  // sdk/chat-activity.ts
  var AGENT_BUTTON = "button[data-agent-id]";
  var TYPING = ".sand-message-typing";
  var PREVIEW_MAX = 120;
  var LIVE_SELECTORS = ".sand-agent-item__corner-ring, .sand-agent-item__activity";
  var TITLE_SELECTORS = ".sand-agent-item__name, .sand-agent-item__title";
  var PREVIEW_SELECTORS = ".sand-agent-item__preview, .sand-agent-item__activity, .sand-agent-item__caption";
  var FIBER_WALK = 16;
  var ATTRS = ["data-composing", "data-awaiting", "data-active", "aria-current"];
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
  function findAgentButton(id, root = document) {
    if (!id)
      return null;
    return listAgentButtons(root).find((button) => agentIdOf(button) === id) ?? null;
  }
  function navigateToChat(id, root = document) {
    const button = findAgentButton(id, root);
    if (!button)
      return false;
    button.click();
    return true;
  }
  function diffFinishes(prev, next) {
    const finishes = [];
    for (const snap of next) {
      const was = prev.get(snap.id);
      if (!was?.live)
        continue;
      if (snap.live || snap.awaiting)
        continue;
      finishes.push({
        id: snap.id,
        title: snap.title,
        preview: snap.preview || was.preview,
        current: snap.current,
        button: snap.button
      });
    }
    return finishes;
  }
  function indexSnapshots(snaps) {
    const map = new Map;
    for (const snap of snaps)
      map.set(snap.id, snap);
    return map;
  }
  function createChatMonitor(options) {
    const root = options?.root ?? document;
    const intervalMs = options?.intervalMs ?? 250;
    let prev = null;
    let timer;
    let mo = null;
    let raf = 0;
    let stopped = true;
    let listener = null;
    const scan = () => {
      const snaps = snapshotChats(root);
      const first = prev === null;
      const finishes = first ? [] : diffFinishes(prev, snaps);
      prev = indexSnapshots(snaps);
      return { first, snaps, finishes };
    };
    const flush = () => {
      const result = scan();
      listener?.(result);
      return result;
    };
    const stop = () => {
      stopped = true;
      listener = null;
      if (timer !== undefined)
        clearInterval(timer);
      timer = undefined;
      mo?.disconnect();
      mo = null;
      if (raf)
        cancelAnimationFrame(raf);
      raf = 0;
    };
    return {
      scan,
      flush,
      start(onTick) {
        stop();
        stopped = false;
        listener = onTick;
        onTick(scan());
        const tick = () => {
          if (stopped)
            return;
          onTick(scan());
        };
        const schedule = () => {
          if (stopped || raf)
            return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            tick();
          });
        };
        timer = setInterval(schedule, intervalMs);
        const target = options?.observeRoot ?? (root instanceof Node ? root : document.documentElement);
        mo = new MutationObserver(schedule);
        mo.observe(target, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [...ATTRS]
        });
        return stop;
      },
      stop
    };
  }

  // plugins/vpp-complete-toast/toast.ts
  var HOST_CLASS = "vpp-ct-host";
  var DURATION_MAX = 20;
  var PREVIEW_MAX2 = 120;
  var NS = "http://www.w3.org/2000/svg";
  function clampDuration(seconds) {
    if (!Number.isFinite(seconds))
      return 6;
    return Math.min(DURATION_MAX, Math.max(0, seconds));
  }
  function svgIcon(kind) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    if (kind === "check") {
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "16");
      svg.setAttribute("height", "16");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      const circle = document.createElementNS(NS, "circle");
      circle.setAttribute("cx", "12");
      circle.setAttribute("cy", "12");
      circle.setAttribute("r", "10");
      const path2 = document.createElementNS(NS, "path");
      path2.setAttribute("d", "m9 12 2 2 4-4");
      svg.append(circle, path2);
      return svg;
    }
    svg.setAttribute("viewBox", "0 0 15 15");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("fill", "currentColor");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("fill-rule", "evenodd");
    path.setAttribute("clip-rule", "evenodd");
    path.setAttribute("d", "M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z");
    svg.append(path);
    return svg;
  }
  function createToastController(options) {
    let toast = null;
    let host = null;
    let hideTimer;
    let hideAt = 0;
    let remain = 0;
    let paused = false;
    let keys = null;
    const navigate = options?.navigate ?? ((id) => navigateToChat(id));
    const clearTimer = () => {
      if (hideTimer)
        clearTimeout(hideTimer);
      hideTimer = undefined;
      paused = false;
      remain = 0;
    };
    const hide = () => {
      clearTimer();
      keys?.abort();
      keys = null;
      toast = null;
      host?.remove();
      host = null;
    };
    const shouldPersist = (settings) => settings.keepUntilDismissed || clampDuration(settings.duration) <= 0;
    const armTimer = (settings) => {
      clearTimer();
      if (!host || shouldPersist(settings))
        return;
      const ms = clampDuration(settings.duration) * 1000;
      hideAt = Date.now() + ms;
      hideTimer = setTimeout(hide, ms);
    };
    const pauseTimer = () => {
      if (!hideTimer)
        return;
      remain = Math.max(0, hideAt - Date.now());
      clearTimeout(hideTimer);
      hideTimer = undefined;
      paused = true;
    };
    const resumeTimer = (settings) => {
      if (!paused)
        return;
      paused = false;
      if (remain <= 0) {
        hide();
        return;
      }
      hideAt = Date.now() + remain;
      hideTimer = setTimeout(hide, remain);
    };
    const show = (model, settings) => {
      const titleText = model.title || "Chat";
      const preview = settings.showPreview ? model.preview.slice(0, PREVIEW_MAX2) : "";
      const subText = preview || "Reply finished";
      if (toast?.id === model.id && host?.isConnected) {
        toast = model;
        const title2 = host.querySelector(".vpp-ct__title");
        const sub2 = host.querySelector(".vpp-ct__preview");
        if (title2)
          title2.textContent = titleText;
        if (sub2)
          sub2.textContent = subText;
        return;
      }
      hide();
      toast = model;
      const root = document.createElement("div");
      root.className = HOST_CLASS;
      root.setAttribute("role", "status");
      root.setAttribute("aria-live", "polite");
      const card = document.createElement("div");
      card.className = "vpp-ct";
      const main = document.createElement("button");
      main.type = "button";
      main.className = "vpp-ct__main";
      const icon = document.createElement("span");
      icon.className = "vpp-ct__icon";
      icon.append(svgIcon("check"));
      const body = document.createElement("span");
      body.className = "vpp-ct__body";
      const title = document.createElement("span");
      title.className = "vpp-ct__title";
      title.textContent = titleText;
      const sub = document.createElement("span");
      sub.className = "vpp-ct__preview";
      sub.textContent = subText;
      body.append(title, sub);
      main.append(icon, body);
      const x = document.createElement("button");
      x.type = "button";
      x.className = "vpp-ct__x";
      x.setAttribute("aria-label", "Dismiss");
      x.append(svgIcon("x"));
      card.append(main, x);
      root.append(card);
      keys = new AbortController;
      const { signal } = keys;
      main.addEventListener("click", () => {
        const id = toast?.id ?? model.id;
        hide();
        navigate(id);
      }, { signal });
      x.addEventListener("click", (event) => {
        event.stopPropagation();
        hide();
      }, { signal });
      root.addEventListener("pointerenter", pauseTimer, { signal });
      root.addEventListener("pointerleave", () => resumeTimer(settings), { signal });
      (options?.mount ?? document.body ?? document.documentElement).append(root);
      host = root;
      armTimer(settings);
    };
    return {
      show,
      hide,
      armTimer,
      get id() {
        return toast?.id ?? null;
      },
      get host() {
        return host;
      }
    };
  }

  // plugins/vpp-complete-toast/runtime.ts
  function settingsOf(ctx) {
    return {
      keepUntilDismissed: bool(ctx, "keepUntilDismissed", false),
      duration: num(ctx, "duration", 6),
      showPreview: bool(ctx, "showPreview", true)
    };
  }
  function startCompleteToast(ctx, options) {
    const toast = createToastController({ navigate: options?.navigate, mount: options?.root ?? document.body });
    const monitor = options?.monitor ?? createChatMonitor({ root: options?.root, observeRoot: options?.root instanceof Node ? options.root : undefined });
    const onFinish = (event) => {
      if (event.current)
        return;
      toast.show({ id: event.id, title: event.title, preview: event.preview }, settingsOf(ctx));
    };
    const stop = monitor.start(({ snaps, finishes }) => {
      for (const event of finishes)
        onFinish(event);
      const open = toast.id;
      if (open && snaps.some((snap) => snap.id === open && snap.current))
        toast.hide();
    });
    const unsubKeep = ctx.settings.subscribe("keepUntilDismissed", () => {
      if (toast.id)
        toast.armTimer(settingsOf(ctx));
    });
    const unsubDur = ctx.settings.subscribe("duration", () => {
      if (toast.id)
        toast.armTimer(settingsOf(ctx));
    });
    return () => {
      unsubKeep();
      unsubDur();
      stop();
      toast.hide();
    };
  }
  globalThis.BetterGrokBot?.define("vpp-complete-toast", (ctx) => {
    const stop = startCompleteToast(ctx);
    return { stop };
  });
})();
