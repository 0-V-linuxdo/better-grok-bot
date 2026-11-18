import type { ReactLike } from "../../sdk/index.ts";
import { injectCardsCss } from "./cards.ts";
import { createH } from "./h.ts";

export interface SettingsTab {
	id: string;
	label: unknown;
	icon: string;
	anchor: string;
}

/** All extra tabs share `anchor: "general"` — heading-link `ML` throws on unknown keys. */
const ANCHOR = "general";

export const BGB_SETTINGS_TAB: SettingsTab = {
	id: "bgb",
	label: "Better Grok Bot",
	icon: "robot",
	anchor: ANCHOR,
};

export const BGB_PLUGINS_TAB: SettingsTab = {
	id: "bgb-plugins",
	label: "Plugins",
	icon: "puzzle-piece",
	anchor: ANCHOR,
};

export const BGB_THEMES_TAB: SettingsTab = {
	id: "bgb-themes",
	label: "Themes",
	icon: "sparkle",
	anchor: ANCHOR,
};

export const BGB_TABS: readonly SettingsTab[] = [BGB_SETTINGS_TAB, BGB_PLUGINS_TAB, BGB_THEMES_TAB];

const BGB_IDS = new Set(BGB_TABS.map((tab) => tab.id));

/** Pack / runtime writes this before opening Settings so the shell’s first paint is that tab. */
export const SETTINGS_TAB_STORAGE_KEY = "bgb:open-settings-tab";
export const SETTINGS_TAB_EVENT = "bgb:settings-tab";

/** Keep the requested tab across SettingsShell remounts for this many ms. */
const REQUEST_STICKY_MS = 2_500;

let stickyTab: string | null = null;
let stickyUntil = 0;

export function isBgbSettingsTab(id: string): boolean {
	return BGB_IDS.has(id);
}

export function requestSettingsTab(id: string): void {
	if (!BGB_IDS.has(id)) {
		stickyTab = null;
		stickyUntil = 0;
		try {
			globalThis.sessionStorage?.removeItem(SETTINGS_TAB_STORAGE_KEY);
		} catch {
			/* missing storage */
		}
		return;
	}
	stickyTab = id;
	stickyUntil = Date.now() + REQUEST_STICKY_MS;
	try {
		globalThis.sessionStorage?.setItem(SETTINGS_TAB_STORAGE_KEY, id);
	} catch {
		/* private mode / missing storage */
	}
	try {
		globalThis.dispatchEvent(new CustomEvent(SETTINGS_TAB_EVENT, { detail: id }));
	} catch {
		/* no window */
	}
}

function consumeRequestedTab(): string | null {
	try {
		const id = globalThis.sessionStorage?.getItem(SETTINGS_TAB_STORAGE_KEY);
		if (id && BGB_IDS.has(id)) {
			stickyTab = id;
			stickyUntil = Date.now() + REQUEST_STICKY_MS;
			globalThis.sessionStorage.removeItem(SETTINGS_TAB_STORAGE_KEY);
		}
	} catch {
		/* missing storage */
	}
	if (stickyTab && Date.now() < stickyUntil) return stickyTab;
	return null;
}

function clearRequestedTab(): void {
	stickyTab = null;
	stickyUntil = 0;
	try {
		globalThis.sessionStorage?.removeItem(SETTINGS_TAB_STORAGE_KEY);
	} catch {
		/* missing storage */
	}
}

let uiTick = 0;
const uiTickListeners = new Set<() => void>();

/** Settings primitives arrived (General captured). Shell must re-render if a BGB tab painted too early. */
export function notifySettingsUiReady(): void {
	uiTick += 1;
	for (const listener of [...uiTickListeners]) listener();
}

function subscribeUiTick(onStoreChange: () => void): () => void {
	uiTickListeners.add(onStoreChange);
	return () => {
		uiTickListeners.delete(onStoreChange);
	};
}

export interface ShellProps {
	Layout: unknown;
	activeSection: SettingsTab;
	sections: SettingsTab[];
	onSelectSection: (section: SettingsTab) => void;
	children: unknown;
	[rest: string]: unknown;
}

/**
 * Native nav + a Userscript++ group: divider, then Better Grok Bot / Plugins / Themes.
 * Selecting those must not call `entrypoint.link()`.
 */
export function createSettingsShell(React: ReactLike, renderPane: (tabId: string) => unknown): (props: ShellProps) => unknown {
	const h = createH(React);
	return function SettingsShell(props: ShellProps): unknown {
		const { Layout, jsx: _jsx, activeSection, sections, onSelectSection, children, ...rest } = props;
		React.useEffect(() => injectCardsCss(globalThis.document), []);
		injectCardsCss(globalThis.document);
		React.useSyncExternalStore(subscribeUiTick, () => uiTick);
		const [page, setPage] = React.useState<string | null>(() => consumeRequestedTab());
		React.useEffect(() => {
			const onRequest = (event: Event): void => {
				const id = (event as CustomEvent<unknown>).detail;
				if (typeof id === "string" && BGB_IDS.has(id)) setPage(id);
			};
			globalThis.addEventListener(SETTINGS_TAB_EVENT, onRequest);
			return () => globalThis.removeEventListener(SETTINGS_TAB_EVENT, onRequest);
		}, []);
		const onSelect = (section: SettingsTab): void => {
			if (isBgbSettingsTab(section.id)) {
				if (stickyTab !== section.id) clearRequestedTab();
				setPage(section.id);
				return;
			}
			clearRequestedTab();
			setPage(null);
			onSelectSection(section);
		};
		const pane = page !== null && isBgbSettingsTab(page) ? renderPane(page) : null;
		const current = pane == null ? undefined : BGB_TABS.find((tab) => tab.id === page);
		return h(Layout, {
			...rest,
			activeSection: current ?? activeSection,
			sections: [...sections, ...BGB_TABS],
			onSelectSection: onSelect,
			children:
				current === undefined ? children : h(React.Fragment, null, h("div", { hidden: true, "aria-hidden": true }, children), pane),
		});
	};
}
