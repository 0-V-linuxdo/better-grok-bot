import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createFakeReact, elements, pluginStatus, type FakeElement } from "../test/fakes.ts";
import { createH } from "./h.ts";
import { buildPluginRows } from "./model.ts";
import { attachOverlayScrollbar, attachTabRowScroll, CARDS_CSS, filterPlugins, pluginAuthorsLine, pluginHasConfig, pluginIcon, pluginIconPaths, renderPluginCard, renderPluginModal, wrapOverlayScroll, wrapSettingsPane } from "./cards.ts";

beforeAll(() => GlobalRegistrator.register({ url: "file:///data/current/renderer/index.html?bgb" }));
afterAll(() => GlobalRegistrator.unregister());

test("pluginHasConfig is true for schema fields or an extra settings component", () => {
	const [withFields] = buildPluginRows([pluginStatus({ id: "push-to-talk", settings: { key: { type: "key", label: "Key", default: "AltRight" } } })], [], []);
	const [bare] = buildPluginRows([pluginStatus({ id: "chat-search" })], [], []);
	expect(pluginHasConfig(withFields!, {})).toBe(true);
	expect(pluginHasConfig(bare!, {})).toBe(false);
	expect(pluginHasConfig(bare!, { "chat-search": "SettingsRows" })).toBe(true);
	const [disabled] = buildPluginRows([pluginStatus({ id: "output-device", state: "disabled", settings: {} })], [], []);
	expect(pluginHasConfig(disabled!, { "output-device": "SpeakerRow" })).toBe(true);
});

test("pluginAuthorsLine uses 0_V for bundled plugins with empty authors", () => {
	const [bundled] = buildPluginRows([pluginStatus({ id: "output-device" })], [], []);
	const [community] = buildPluginRows([pluginStatus({ id: "vpp-cleaner", source: "community", authors: ["Void++ Contributors"] })], [], []);
	const [anon] = buildPluginRows([pluginStatus({ id: "other", source: "community", authors: [] })], [], []);
	expect(pluginAuthorsLine(bundled!)).toBe("0_V");
	expect(pluginAuthorsLine(community!)).toBe("Void++ Contributors");
	expect(pluginAuthorsLine(anon!, "Unknown")).toBe("Unknown");
});

test("card CSS matches native General pane padding and does not overflow the panel body", () => {
	expect(CARDS_CSS).toContain('[id^="sand-settings-panel-bgb"] .sand-settings-panel__body');
	expect(CARDS_CSS).toContain("overflow: hidden !important");
	expect(CARDS_CSS).toContain("padding: 22px 32px 28px");
	expect(CARDS_CSS).toContain("@media (max-width: 720px)");
	expect(CARDS_CSS).not.toContain("container-type");
	expect(CARDS_CSS).toContain(".uspp-switch { position: relative; width: 36px; height: 20px");
	expect(CARDS_CSS).toContain(".uspp-card-separator {");
	expect(CARDS_CSS).toContain("-webkit-line-clamp: 2");
	expect(CARDS_CSS).toContain("min-height: 7.5rem");
	expect(CARDS_CSS).toContain('data-icon-name="robot"');
	expect(CARDS_CSS).toContain("top: -8px");
	expect(CARDS_CSS).toContain(".uspp-card-title {");
	expect(CARDS_CSS).not.toContain('[role="dialog"]:has(.bgb-settings-scroll)');
	expect(CARDS_CSS).not.toContain("100vw - 40px");
	expect(CARDS_CSS).toContain(".uspp-sticky {");
	expect(CARDS_CSS).not.toContain("overflow-y: auto !important");
	expect(CARDS_CSS).not.toContain("scrollbar-width: thin");
	expect(CARDS_CSS).not.toContain("scrollbar-gutter: auto");
	expect(CARDS_CSS).not.toContain("::-webkit-scrollbar-thumb");
	expect(CARDS_CSS).toContain(".bgb-ui-scroll-area__viewport::-webkit-scrollbar {");
	expect(CARDS_CSS).toContain("display: none");
	expect(CARDS_CSS).toContain("scrollbar-width: none");
	expect(CARDS_CSS).toContain("--scrollbar-size: 6px");
	expect(CARDS_CSS).toContain("--ui-scrollbar-gutter: 0px");
	expect(CARDS_CSS).toContain("var(--cursor-stroke-tertiary");
	expect(CARDS_CSS).toContain("overflow-y: auto");
	expect(CARDS_CSS).toContain(".uspp-modal-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; padding: 0; }");
	expect(CARDS_CSS).toContain(".uspp-modal-body-inner { padding: 8px 24px 16px; }");
	expect(CARDS_CSS).not.toContain(".uspp-modal-body { padding: 8px 24px 16px; overflow-y: auto; }");
	expect(CARDS_CSS).toContain("border-bottom: 1px solid var(--uspp-border-l1)");
	expect(CARDS_CSS).toContain('.uspp-chip[aria-selected="true"]::after');
	expect(CARDS_CSS).not.toContain("border-radius: 9999px; border: 1px solid var(--uspp-border-l1)");
	expect(CARDS_CSS).toContain(".uspp-tabs-scroll {");
	expect(CARDS_CSS).toContain("flex-wrap: nowrap");
	expect(CARDS_CSS).toContain("overflow-x: auto");
	expect(CARDS_CSS).not.toContain("flex-wrap: wrap");
	expect(CARDS_CSS).toContain(".uspp-tabs-scroll::-webkit-scrollbar {");
});

test("plugin icons differ by plugin id", () => {
	expect(pluginIconPaths("chat-search")).not.toEqual(pluginIconPaths("push-to-talk"));
	expect(pluginIconPaths("bot-instructions")).not.toEqual(pluginIconPaths("sidebar-folders"));
	expect(pluginIconPaths("unknown-plugin")).toEqual(pluginIconPaths("also-unknown"));
	expect(pluginIcon("vpp-cleaner")).toEqual([
		{ tag: "path", d: "m16 22-1-4" },
		{ tag: "path", d: "M19 13.99a1 1 0 0 0 1-1V12a2 2 0 0 0-2-2h-3a1 1 0 0 1-1-1V4a2 2 0 0 0-4 0v5a1 1 0 0 1-1 1H6a2 2 0 0 0-2 2v.99a1 1 0 0 0 1 1" },
		{ tag: "path", d: "M5 14h14l1.973 6.767A1 1 0 0 1 20 22H4a1 1 0 0 1-.973-1.233z" },
		{ tag: "path", d: "m8 22 1-4" },
	]);
	expect(pluginIcon("vpp-composer-opacity")).toEqual([
		{ tag: "circle", cx: 9, cy: 9, r: 7 },
		{ tag: "circle", cx: 15, cy: 15, r: 7 },
	]);
	expect(pluginIcon("vpp-streamer-mode")[3]).toEqual({ tag: "path", d: "m2 2 20 20" });
});

test("filterPlugins matches name and description", () => {
	const rows = buildPluginRows(
		[
			pluginStatus({ id: "chat-search", name: "Chat Search", description: "Find in this conversation." }),
			pluginStatus({ id: "connect-apps", name: "Compact Connect Apps", description: "Keep the plus button." }),
		],
		[],
		[],
	);
	expect(filterPlugins(rows, "").map((row) => row.id)).toEqual(["chat-search", "connect-apps"]);
	expect(filterPlugins(rows, "plus").map((row) => row.id)).toEqual(["connect-apps"]);
	expect(filterPlugins(rows, "CHAT").map((row) => row.id)).toEqual(["chat-search"]);
});

test("wrapSettingsPane uses an overlay ui-scroll-area instead of a native pane scroller", () => {
	type Node = { type: unknown; props: Record<string, unknown> | null; children: unknown[] };
	const h = (type: unknown, props: Record<string, unknown> | null = null, ...children: unknown[]): Node => ({
		type,
		props,
		children: children.filter((child) => child !== false && child !== null && child !== undefined),
	});
	const tree = wrapSettingsPane(h, "body", "sticky") as Node;
	expect(tree.props?.className).toBe("bgb-settings-scroll");
	expect(tree.children).toHaveLength(2);
	const sticky = tree.children[0] as Node;
	const area = tree.children[1] as Node;
	expect(sticky.props?.className).toBe("uspp-sticky");
	expect(area.props?.className).toBe("bgb-ui-scroll-area");
	expect(typeof area.props?.ref).toBe("function");
	const viewport = area.children[0] as Node;
	const scrollbar = area.children[1] as Node;
	expect(viewport.props?.className).toBe("bgb-ui-scroll-area__viewport");
	expect(viewport.props?.["data-native-scrollbar"]).toBe("none");
	expect((viewport.children[0] as Node).props?.className).toBe("bgb-settings-pane");
	expect(scrollbar.props?.className).toBe("bgb-ui-scroll-area__scrollbar");
	expect((scrollbar.children[0] as Node).props?.className).toBe("bgb-ui-scroll-area__thumb");
});

test("wrapOverlayScroll and renderPluginModal use the same overlay scroller as Settings", () => {
	type Node = { type: unknown; props: Record<string, unknown> | null; children: unknown[] };
	const h = (type: unknown, props: Record<string, unknown> | null = null, ...children: unknown[]): Node => ({
		type,
		props,
		children: children.filter((child) => child !== false && child !== null && child !== undefined),
	});
	const wrapped = wrapOverlayScroll(h, "inner", "bgb-ui-scroll-area extra") as Node;
	expect(wrapped.props?.className).toBe("bgb-ui-scroll-area extra");
	expect(typeof wrapped.props?.ref).toBe("function");
	expect((wrapped.children[0] as Node).props?.className).toBe("bgb-ui-scroll-area__viewport");
	expect((wrapped.children[0] as Node).props?.["data-native-scrollbar"]).toBe("none");
	expect((wrapped.children[0] as Node).children[0]).toBe("inner");
	expect((wrapped.children[1] as Node).props?.className).toBe("bgb-ui-scroll-area__scrollbar");

	const plugin = {
		id: "experiment-flags",
		name: "Experiment Flags",
		description: "See official experiment gates.",
		enabled: true,
		community: false,
	};
	const tree = renderPluginModal(h, plugin as never, {
		ui: {} as never,
		button: () => undefined,
		toggle: () => undefined,
		extra: h("div", { className: "FlagsPanel" }, "panel"),
		busy: () => false,
		onToggle: () => undefined,
		onUpdate: () => undefined,
		onUninstall: () => undefined,
		onReset: () => undefined,
		fields: [],
		onClose: () => undefined,
	}) as Node;
	const body = tree.children.find((child) => (child as Node).props?.className === "uspp-modal-body") as Node;
	expect(body).toBeDefined();
	const area = body.children[0] as Node;
	expect(area.props?.className).toBe("bgb-ui-scroll-area");
	const viewport = area.children[0] as Node;
	expect(viewport.props?.className).toBe("bgb-ui-scroll-area__viewport");
	expect((viewport.children[0] as Node).props?.className).toBe("uspp-modal-body-inner");
});

test("attachOverlayScrollbar sizes a 6px overlay thumb and hides it when content fits", () => {
	const area = document.createElement("div");
	area.className = "bgb-ui-scroll-area";
	area.style.cssText = "width: 200px; height: 120px; position: relative;";
	const viewport = document.createElement("div");
	viewport.className = "bgb-ui-scroll-area__viewport";
	Object.defineProperties(viewport, {
		clientHeight: { configurable: true, get: () => 120 },
		scrollHeight: { configurable: true, get: () => 240 },
		scrollTop: { configurable: true, get: () => 0, set: () => undefined },
	});
	const content = document.createElement("div");
	content.style.height = "240px";
	viewport.append(content);
	const scrollbar = document.createElement("div");
	scrollbar.className = "bgb-ui-scroll-area__scrollbar";
	Object.defineProperty(scrollbar, "clientHeight", { configurable: true, get: () => 120 });
	scrollbar.style.setProperty("--scrollbar-thumb-top-offset", "6px");
	const thumb = document.createElement("div");
	thumb.className = "bgb-ui-scroll-area__thumb";
	thumb.style.minHeight = "20px";
	scrollbar.append(thumb);
	area.append(viewport, scrollbar);
	document.body.append(area);
	const stop = attachOverlayScrollbar(area);
	expect(scrollbar.dataset.scrollable).toBe("true");
	expect(thumb.style.height).toBe("57px");
	expect(thumb.style.transform).toBe("translateY(6px)");
	Object.defineProperty(viewport, "scrollHeight", { configurable: true, get: () => 120 });
	viewport.dispatchEvent(new Event("scroll"));
	expect(scrollbar.dataset.scrollable).toBe("false");
	stop();
	area.remove();
});

test("attachTabRowScroll maps vertical wheel to horizontal scroll when the row overflows", () => {
	const row = document.createElement("div");
	row.className = "uspp-tabs-scroll";
	Object.defineProperties(row, {
		clientWidth: { configurable: true, get: () => 100 },
		scrollWidth: { configurable: true, get: () => 300 },
		scrollLeft: { configurable: true, get: () => (row as unknown as { _left: number })._left ?? 0, set: (value: number) => { (row as unknown as { _left: number })._left = value; } },
	});
	document.body.append(row);
	const stop = attachTabRowScroll(row);
	row.dispatchEvent(new WheelEvent("wheel", { deltaY: 40, deltaX: 0, cancelable: true }));
	expect(row.scrollLeft).toBe(40);
	const horizontal = new WheelEvent("wheel", { deltaY: 10, deltaX: 30, cancelable: true });
	const prevented = !row.dispatchEvent(horizontal);
	expect(prevented).toBe(false);
	expect(row.scrollLeft).toBe(40);
	stop();
	row.remove();
});

function childElements(element: FakeElement | undefined): FakeElement[] {
	if (element === undefined) return [];
	const children = element.props.children;
	const list = children === undefined || children === false || children === null ? [] : Array.isArray(children) ? children : [children];
	return list.filter((child): child is FakeElement => typeof child === "object" && child !== null && "props" in child && "type" in child);
}

function cardParts(tree: unknown): { title: FakeElement | undefined; footer: FakeElement | undefined } {
	const all = elements(tree);
	return {
		title: all.find((element) => element.props.className === "uspp-card-title"),
		footer: all.find((element) => element.props.className === "uspp-card-footer"),
	};
}

test("renderPluginCard shows a New badge in the footer, not the title", () => {
	const h = createH(createFakeReact());
	const handlers = {
		ui: { Section: "Section", Row: "Row", Toggle: "Toggle", Select: "Select", Button: "Button", textStyles: {} },
		extra: {},
		offline: false,
		busy: () => false,
		toggle: () => null,
		button: () => null,
		onToggle: () => {},
		onStar: () => {},
		onPin: () => {},
		onUpdate: () => {},
		onUninstall: () => {},
		onConfigure: () => {},
		starred: [],
		pinned: [],
	};
	const [fresh] = buildPluginRows([pluginStatus({ id: "weekly-usage", name: "Weekly Usage", updatedAt: Date.now() })], [], []);
	const [stale] = buildPluginRows([pluginStatus({ id: "startup", name: "Startup", updatedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 })], [], []);
	const [missing] = buildPluginRows([pluginStatus({ id: "connect-apps", name: "Connect apps" })], [], []);
	const [failed] = buildPluginRows(
		[pluginStatus({ id: "chat-search", name: "Chat Search", state: "patch-failed", errors: ["patch missed"], updatedAt: Date.now() })],
		[],
		[],
	);

	const freshParts = cardParts(renderPluginCard(h, fresh!, handlers));
	expect(childElements(freshParts.title).map((element) => element.props.className)).toEqual(["uspp-icon-badge", "uspp-card-name"]);
	expect(childElements(freshParts.title).some((element) => element.props.className === "uspp-card-name" && element.props.children === "Weekly Usage")).toBe(true);
	expect(childElements(freshParts.footer).map((element) => element.props.className)).toEqual(["uspp-card-authors", "uspp-badge"]);
	expect(childElements(freshParts.footer).some((element) => element.props.className === "uspp-badge" && element.props.children === "New")).toBe(true);

	expect(childElements(cardParts(renderPluginCard(h, stale!, handlers)).footer).some((element) => element.props.className === "uspp-badge")).toBe(false);
	expect(childElements(cardParts(renderPluginCard(h, missing!, handlers)).footer).map((element) => element.props.className)).toEqual(["uspp-card-authors"]);

	const failedParts = cardParts(renderPluginCard(h, failed!, handlers));
	expect(childElements(failedParts.title).map((element) => element.props.className)).toEqual(["uspp-icon-badge", "uspp-card-name"]);
	expect(childElements(failedParts.footer).map((element) => element.props.className)).toEqual(["uspp-card-authors", "uspp-icon-badge uspp-warn", "uspp-badge"]);

	expect(CARDS_CSS).toContain(".uspp-card-authors {");
	expect(CARDS_CSS).toContain("flex: 1");
	expect(CARDS_CSS).toContain(".uspp-card-footer .uspp-badge");
	expect(CARDS_CSS).toContain("margin-left: auto");
});

test("filterPlugins still applies on a Recent list", () => {
	const rows = buildPluginRows(
		[
			pluginStatus({ id: "weekly-usage", name: "Weekly Usage", updatedAt: Date.now(), state: "active" }),
			pluginStatus({ id: "voice-dock", name: "Voice Dock", updatedAt: Date.now(), state: "disabled" }),
		],
		[],
		[],
	);
	expect(filterPlugins(rows, "weekly", "all").map((row) => row.id)).toEqual(["weekly-usage"]);
	expect(filterPlugins(rows, "", "disabled").map((row) => row.id)).toEqual(["voice-dock"]);
	expect(filterPlugins(rows, "", "enabled").map((row) => row.id)).toEqual(["weekly-usage"]);
});
