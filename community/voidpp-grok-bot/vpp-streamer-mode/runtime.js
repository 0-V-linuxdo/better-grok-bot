(() => {
  // sdk/dom.ts
  function bool(ctx, key, fallback) {
    const v = ctx.settings.get(key);
    return typeof v === "boolean" ? v : fallback;
  }

  // plugins/vpp-streamer-mode/runtime.ts
  var CLASSES = {
    sidebarAvatar: "vpp-sm-sidebar-avatar",
    sidebarName: "vpp-sm-sidebar-name",
    accountAvatar: "vpp-sm-account-avatar",
    accountName: "vpp-sm-account-name",
    accountEmail: "vpp-sm-account-email",
    accountId: "vpp-sm-account-id",
    folders: "vpp-sm-folders",
    conversations: "vpp-sm-conversations"
  };
  function storedBool(ctx, name) {
    const v = ctx.storage.get(`setting:${name}`, undefined);
    return typeof v === "boolean" ? v : undefined;
  }
  function on(ctx, key) {
    const own = storedBool(ctx, key);
    if (own !== undefined)
      return own;
    if (key === "sidebarAvatar" || key === "sidebarName") {
      const legacy = storedBool(ctx, "sidebarAccount");
      if (legacy !== undefined)
        return legacy;
    }
    if (key === "conversations") {
      const legacy = storedBool(ctx, "sidebarBots");
      if (legacy !== undefined)
        return legacy;
    }
    if (storedBool(ctx, "sidebarAccount") === false && storedBool(ctx, "sidebarBots") === false)
      return false;
    return bool(ctx, key, true);
  }
  globalThis.BetterGrokBot?.define("vpp-streamer-mode", (ctx) => {
    const root = document.documentElement;
    const paint = () => {
      for (const key of Object.keys(CLASSES)) {
        root.classList.toggle(CLASSES[key], on(ctx, key));
      }
    };
    paint();
    for (const key of Object.keys(CLASSES))
      ctx.settings.subscribe(key, paint);
    return {};
  });
})();
