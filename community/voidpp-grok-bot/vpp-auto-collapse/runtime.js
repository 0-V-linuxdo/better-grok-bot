(() => {
  // sdk/dom.ts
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

  // plugins/vpp-auto-collapse/runtime.ts
  var SEL = "[data-streamdown='code-block'][data-collapsible='true']:not([data-state='collapsed'])";
  var done = new WeakSet;
  globalThis.BetterGrokBot?.define("vpp-auto-collapse", (_ctx) => {
    observe(document.documentElement, () => {
      for (const block of document.querySelectorAll(SEL)) {
        if (done.has(block))
          continue;
        const header = block.querySelector("[data-component='collapsible-header'],[data-streamdown='code-block-header']");
        if (!header)
          continue;
        done.add(block);
        header.click();
      }
    });
    return {};
  });
})();
