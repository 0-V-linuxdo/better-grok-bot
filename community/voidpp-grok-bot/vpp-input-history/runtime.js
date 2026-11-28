(() => {
  // sdk/dom.ts
  function num(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  }

  // plugins/vpp-input-history/runtime.ts
  var KEY = "prompts";
  var ZWSP = /\u200B/g;
  var DEDUPE_MS = 2000;
  var FIELD_SEL = ".sand-prompt-field[contenteditable='true'],.sand-prompt-field textarea,.sand-prompt-field [contenteditable='true'],.sand-prompt-form [contenteditable='true'],.sand-prompt-form textarea";
  var BAR_SEL = ".sand-prompt-form, .sand-kit-message-input-frame";
  function fieldOf(t) {
    if (t instanceof Text)
      return t.parentElement?.closest(FIELD_SEL) ?? null;
    if (t instanceof Element)
      return t.closest(FIELD_SEL) ?? null;
    return null;
  }
  function field() {
    return document.querySelector(FIELD_SEL);
  }
  function bar() {
    return document.querySelector(BAR_SEL);
  }
  function normalize(text) {
    return text.replaceAll(ZWSP, "").replace(/\r\n?/g, `
`);
  }
  function hasContent(text) {
    return text.replace(/[\s\u00a0]/g, "") !== "";
  }
  function read(el) {
    if (el instanceof HTMLTextAreaElement)
      return normalize(el.value);
    return normalize(el.innerText ?? el.textContent ?? "");
  }
  function write(el, text, caretStart) {
    el.focus();
    applying = true;
    try {
      if (el instanceof HTMLTextAreaElement) {
        el.value = text;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        const at = caretStart ? 0 : el.value.length;
        el.setSelectionRange(at, at);
        return;
      }
      document.execCommand("selectAll");
      if (text)
        document.execCommand("insertText", false, text);
      else
        document.execCommand("delete");
      if (read(el) !== text) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
      }
      const sel = window.getSelection();
      if (!sel)
        return;
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(caretStart);
      sel.removeAllRanges();
      sel.addRange(range);
    } finally {
      queueMicrotask(() => {
        applying = false;
      });
    }
  }
  function collapsedCaret(el) {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed)
      return null;
    const range = sel.getRangeAt(0);
    return el.contains(range.startContainer) ? range : null;
  }
  function atDocEdge(el, start) {
    if (el instanceof HTMLTextAreaElement) {
      const at = el.selectionStart;
      if (at !== el.selectionEnd)
        return false;
      return start ? at === 0 : at === el.value.length;
    }
    const caret = collapsedCaret(el);
    if (!caret)
      return false;
    const probe = caret.cloneRange();
    if (start)
      probe.setStart(el, 0);
    else
      probe.setEnd(el, el.childNodes.length);
    return probe.toString().replace(ZWSP, "").trim() === "";
  }
  function imeEvent(e) {
    if (e instanceof InputEvent && e.isComposing)
      return true;
    if (e instanceof KeyboardEvent && (e.isComposing || e.keyCode === 229))
      return true;
    return false;
  }
  function isSendButton(el) {
    if (!(el instanceof HTMLElement))
      return false;
    const btn = el.closest("button");
    if (!btn || !btn.closest(".sand-prompt-form"))
      return false;
    const label = (btn.getAttribute("aria-label") ?? btn.textContent ?? "").trim();
    return btn.type === "submit" || /^(send|submit)$/i.test(label);
  }
  var applying = false;
  globalThis.BetterGrokBot?.define("vpp-input-history", (ctx) => {
    const recentAt = new Map;
    let cursor = -1;
    let draft = "";
    let recalling = false;
    let composing = false;
    let modalOpen = false;
    let hud = null;
    let dialog = null;
    const cap = () => Math.max(10, Math.min(500, num(ctx, "max", 100)));
    const load = () => {
      const raw = ctx.storage.get(KEY, []);
      return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
    };
    const save = (list) => {
      ctx.storage.set(KEY, list.slice(0, cap()));
    };
    const hideHud = () => {
      hud?.removeAttribute("data-on");
    };
    const placeHud = () => {
      if (!hud?.hasAttribute("data-on"))
        return;
      const host = bar();
      if (!host)
        return hideHud();
      const r = host.getBoundingClientRect();
      hud.style.left = `${Math.round(r.left + r.width / 2)}px`;
      hud.style.top = `${Math.round(r.top - 8)}px`;
    };
    const showHud = (label) => {
      if (modalOpen)
        return;
      if (!hud) {
        hud = document.createElement("div");
        hud.className = "vpp-ih-hud";
        hud.setAttribute("role", "group");
        hud.setAttribute("aria-label", "Input history");
        const count2 = document.createElement("button");
        count2.type = "button";
        count2.className = "vpp-ih-count";
        count2.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          openModal();
        });
        const close = document.createElement("button");
        close.type = "button";
        close.className = "vpp-ih-x";
        close.setAttribute("aria-label", "Exit history");
        close.textContent = "×";
        close.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          cancelBrowse(field());
        });
        hud.append(count2, close);
        document.body.append(hud);
      }
      const count = hud.querySelector(".vpp-ih-count");
      if (count) {
        count.textContent = label;
        count.setAttribute("aria-label", `Show input history (${label})`);
      }
      hud.setAttribute("data-on", "");
      requestAnimationFrame(placeHud);
    };
    const leaveBrowse = () => {
      cursor = -1;
      recalling = false;
      hideHud();
    };
    const cancelBrowse = (el) => {
      const saved = draft;
      leaveBrowse();
      if (el?.isConnected)
        write(el, saved, false);
    };
    const hudLabel = (index, n) => `${n - index} / ${n}`;
    const cycle = (older, el) => {
      const list = load();
      if (list.length === 0 && older)
        return;
      if (!recalling) {
        draft = read(el);
        cursor = -1;
      }
      const next = older ? cursor + 1 : cursor - 1;
      if (next < -1 || next >= list.length)
        return;
      cursor = next;
      recalling = next >= 0;
      if (recalling) {
        write(el, list[next] ?? "", older);
        showHud(hudLabel(next, list.length));
      } else {
        write(el, draft, false);
        hideHud();
      }
    };
    const pushEntry = (text) => {
      const value = normalize(text);
      if (!value || !hasContent(value))
        return;
      const now = Date.now();
      const prev = recentAt.get(value);
      if (prev != null && now - prev < DEDUPE_MS) {
        leaveBrowse();
        return;
      }
      recentAt.set(value, now);
      const list = load();
      if (list[0] === value) {
        leaveBrowse();
        return;
      }
      save([value, ...list.filter((x) => x !== value)]);
      leaveBrowse();
      draft = "";
    };
    const captureFrom = (el) => {
      if (!el)
        return;
      pushEntry(read(el));
    };
    const paintModal = () => {
      if (!dialog)
        return;
      const list = load();
      const search = dialog.querySelector(".vpp-ih-modal__search");
      const needle = (search?.value ?? "").trim().toLowerCase();
      const rows = list.map((text, index) => ({ text, index })).filter((row) => !needle || row.text.toLowerCase().includes(needle));
      const meta = dialog.querySelector(".vpp-ih-modal__meta-count");
      if (meta) {
        meta.textContent = needle ? `${rows.length} match${rows.length === 1 ? "" : "es"}` : `${list.length} stored prompt${list.length === 1 ? "" : "s"}`;
      }
      const wrap = dialog.querySelector(".vpp-ih-modal__list");
      if (!wrap)
        return;
      wrap.replaceChildren();
      if (list.length === 0) {
        const empty = document.createElement("p");
        empty.className = "vpp-ih-modal__empty";
        empty.textContent = "No stored prompts.";
        wrap.append(empty);
        return;
      }
      if (rows.length === 0) {
        const empty = document.createElement("p");
        empty.className = "vpp-ih-modal__empty";
        empty.textContent = "No matches.";
        wrap.append(empty);
        return;
      }
      for (const row of rows) {
        const item = document.createElement("div");
        item.className = "vpp-ih-item";
        if (recalling && cursor === row.index)
          item.setAttribute("data-live", "");
        const n = document.createElement("span");
        n.className = "vpp-ih-item__n";
        n.textContent = String(list.length - row.index);
        const body = document.createElement("p");
        body.className = "vpp-ih-item__body";
        body.textContent = row.text;
        body.addEventListener("click", () => {
          item.toggleAttribute("data-open");
        });
        const actions = document.createElement("div");
        actions.className = "vpp-ih-item__actions";
        const use = document.createElement("button");
        use.type = "button";
        use.textContent = "Use";
        use.addEventListener("click", () => {
          const el = field();
          if (!el)
            return;
          if (!recalling)
            draft = read(el);
          cursor = row.index;
          recalling = true;
          write(el, row.text, false);
          showHud(hudLabel(row.index, load().length));
          closeModal();
        });
        const copy = document.createElement("button");
        copy.type = "button";
        copy.textContent = "Copy";
        copy.addEventListener("click", () => {
          navigator.clipboard.writeText(row.text);
        });
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          const next = load().filter((_, i) => i !== row.index);
          save(next);
          if (cursor === row.index)
            leaveBrowse();
          else if (cursor > row.index)
            cursor -= 1;
          paintModal();
        });
        actions.append(use, copy, del);
        item.append(n, body, actions);
        wrap.append(item);
      }
    };
    const closeModal = () => {
      modalOpen = false;
      dialog?.close();
      const el = field();
      if (recalling && el && cursor >= 0) {
        const list = load();
        if (cursor < list.length)
          showHud(hudLabel(cursor, list.length));
      }
    };
    const openModal = () => {
      modalOpen = true;
      hideHud();
      if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.className = "vpp-ih-modal";
        dialog.innerHTML = `<div class="vpp-ih-modal__head"><div><h2>Input history</h2><p class="vpp-ih-modal__sub">Stored on this device.</p></div><button type="button" class="vpp-ih-modal__x" aria-label="Close">×</button></div><div class="vpp-ih-modal__toolbar"><input class="vpp-ih-modal__search" type="search" placeholder="Search prompts" /><div class="vpp-ih-modal__meta"><span class="vpp-ih-modal__meta-count"></span><button type="button" class="vpp-ih-modal__clear">Clear history</button></div></div><div class="vpp-ih-modal__list"></div>`;
        dialog.querySelector(".vpp-ih-modal__x")?.addEventListener("click", closeModal);
        dialog.querySelector(".vpp-ih-modal__search")?.addEventListener("input", paintModal);
        dialog.querySelector(".vpp-ih-modal__clear")?.addEventListener("click", () => {
          save([]);
          leaveBrowse();
          paintModal();
        });
        dialog.addEventListener("close", () => {
          modalOpen = false;
        });
        document.body.append(dialog);
      }
      paintModal();
      dialog.showModal();
      dialog.querySelector(".vpp-ih-modal__search")?.focus();
    };
    document.addEventListener("compositionstart", () => {
      composing = true;
    }, true);
    document.addEventListener("compositionend", () => {
      composing = false;
    }, true);
    document.addEventListener("keydown", (ev) => {
      if (modalOpen)
        return;
      if (imeEvent(ev) || composing)
        return;
      const el = fieldOf(ev.target) ?? (ev.key === "Escape" ? field() : null);
      if (ev.key === "Escape" && !ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
        if (recalling || cursor >= 0) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          cancelBrowse(el);
        }
        return;
      }
      if (!el)
        return;
      if (ev.key === "Enter" && !ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
        captureFrom(el);
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey)
        return;
      if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown")
        return;
      const older = ev.key === "ArrowUp";
      if (!recalling) {
        if (!atDocEdge(el, older))
          return;
      } else if (collapsedCaret(el) && !atDocEdge(el, older) && !atDocEdge(el, !older)) {
        return;
      }
      const list = load();
      if (list.length === 0 && older)
        return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      cycle(older, el);
    }, true);
    document.addEventListener("input", (ev) => {
      if (applying)
        return;
      if (!(ev instanceof InputEvent) || imeEvent(ev))
        return;
      const el = fieldOf(ev.target);
      if (!el || !recalling)
        return;
      const t = ev.inputType;
      if (t.startsWith("delete") || t.startsWith("insert") || t.startsWith("history")) {
        draft = read(el);
        leaveBrowse();
      }
    }, true);
    document.addEventListener("submit", (ev) => {
      if (!(ev.target instanceof Element) || !ev.target.closest(".sand-prompt-form"))
        return;
      captureFrom(field());
    }, true);
    document.addEventListener("click", (ev) => {
      if (isSendButton(ev.target))
        captureFrom(field());
    }, true);
    window.addEventListener("resize", placeHud);
    document.addEventListener("scroll", placeHud, true);
    return {};
  });
})();
