(() => {
  // sdk/dom.ts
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

  // plugins/vpp-message-timestamps/runtime.ts
  function label(ms, withDate) {
    const d = new Date(ms);
    const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (!withDate || d.toDateString() === new Date().toDateString())
      return time;
    return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${time}`;
  }
  var ejected = new WeakSet;
  function paint(row, ms, withDate) {
    if (ejected.has(row))
      return;
    let stamp = row.querySelector(":scope > .vpp-stamp");
    if (!stamp) {
      stamp = document.createElement("div");
      stamp.className = "vpp-stamp";
      row.append(stamp);
      const node = stamp;
      requestAnimationFrame(() => {
        if (!row.contains(node))
          ejected.add(row);
      });
    }
    const text = label(ms, withDate);
    if (stamp.textContent !== text)
      stamp.textContent = text;
  }
  globalThis.BetterGrokBot?.define("vpp-message-timestamps", (ctx) => {
    const tick = () => {
      const withDate = bool(ctx, "showDate", true);
      for (const row of document.querySelectorAll(".sand-transcript-row")) {
        const timeEl = row.querySelector("time.sand-row-timestamp");
        const ms = Date.parse(timeEl?.getAttribute("datetime") || "");
        if (!Number.isFinite(ms)) {
          row.querySelector(":scope > .vpp-stamp")?.remove();
          continue;
        }
        paint(row, ms, withDate);
      }
    };
    observe(document.documentElement, tick);
    ctx.settings.subscribe("showDate", tick);
    return {};
  });
})();
