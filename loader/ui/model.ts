/** What the Better Grok Bot settings section shows, as plain data (rendered by `section.ts`). */
import type { BuildManifest, InspectResult, Permission, PluginSource, PluginState, PluginStatus, SettingField, ThemeInfo } from "../../sdk/index.ts";
import type { LoaderSnapshot } from "../store.ts";

export const PERMISSION_MEANINGS: Record<Permission, string> = {
	keys: "listen to a key while Grok Bot is in the background",
	media: "lower other apps' volume",
	mcp: "manage local MCP servers and call their tools",
};

export interface PluginRowModel {
	/** Unique per row (React key): a community or dev plugin may reuse another plugin's id and is then listed as invalid beside it. */
	key: string;
	id: string;
	name: string;
	/** `name`, plus ` · community` / ` · dev`. */
	label: string;
	description: string;
	source: PluginSource;
	/** Shown state: the agent's, or `runtime-failed` when this page saw the plugin fail. */
	state: PluginState;
	/** Toggle position, from the agent's state (never the local failure): everything but `disabled` counts as turned on. */
	enabled: boolean;
	/** Invalid and other-OS plugins can't be turned on, so their toggle is inert. */
	canToggle: boolean;
	/** Community plugins get Update and Uninstall. */
	community: boolean;
	/** Authors from the plugin definition. */
	authors: string[];
	granted: Permission[];
	/** Setting rows: only for active plugins, from the schema this page loaded (`settings`). */
	fields: { name: string; field: SettingField }[];
	/** The settings schema this page runs until reload: the manifest's when it has the plugin, else the agent's. */
	settings: Record<string, SettingField>;
	/** Last meaningful update time in ms, when known. */
	updatedAt?: number;
}

const SOURCE_SUFFIX: Record<PluginSource, string> = { core: "", bundled: "", community: " · community", dev: " · dev" };

export function stateText(state: PluginState, errors: readonly string[]): string {
	switch (state) {
		case "patch-failed":
			return errors[0] ?? "Doesn't fit this Grok Bot version";
		case "runtime-failed":
			return errors[0] ?? "Failed to start";
		case "invalid":
			return errors[0] ?? "Invalid plugin";
		case "unsupported-platform":
			return "Not available on this OS";
		case "loading":
			return "Starting…";
		case "active":
		case "disabled":
			return "";
	}
}

/**
 * One row per non-core plugin: from the agent's status when known, else this page's manifest.
 * A plugin this page saw fail at runtime shows `runtime-failed` and its local error, whatever the
 * agent says; local `loading` (awaiting `define()`) overlays agent `active` the same way. Matched by
 * source and id, so an invalid duplicate of the id keeps its own state. Its toggle still follows the
 * agent's enabled bit. Settings use the schema this page loaded
 * (also matched by source and id), so fields a newer build added appear only after reload. Bundled
 * plugins come first, then community and dev plugins, each by name.
 */
export function buildPluginRows(
	agent: readonly PluginStatus[] | null,
	manifest: readonly PluginStatus[],
	local: readonly PluginStatus[],
): PluginRowModel[] {
	const localById = new Map(local.map((plugin) => [`${plugin.source}:${plugin.id}`, plugin]));
	const keys = new Map<string, number>();
	const running = new Map(manifest.map((plugin) => [`${plugin.source}:${plugin.id}`, plugin.settings]));
	return (agent ?? manifest)
		.filter((plugin) => plugin.source !== "core")
		.map((plugin): PluginRowModel => {
			const identity = `${plugin.source}:${plugin.id}`;
			const seen = keys.get(identity) ?? 0;
			keys.set(identity, seen + 1);
			const localPlugin = localById.get(identity);
			const failedLocally = localPlugin?.state === "runtime-failed";
			const loadingLocally = localPlugin?.state === "loading";
			const state: PluginState = failedLocally ? "runtime-failed" : loadingLocally ? "loading" : plugin.state;
			const localError = failedLocally ? localPlugin?.errors[localPlugin.errors.length - 1] : undefined;
			const errors = failedLocally && localError !== undefined ? [localError] : plugin.errors;
			const detail = stateText(state, errors);
			const schema = running.get(identity) ?? plugin.settings;
			const settings = state === "active" ? schema : {};
			return {
				key: seen === 0 ? identity : `${identity}#${seen}`,
				id: plugin.id,
				name: plugin.name,
				label: plugin.name + SOURCE_SUFFIX[plugin.source],
				description: [plugin.description, detail].filter((part) => part !== "").join(" — "),
				source: plugin.source,
				state,
				enabled: plugin.state !== "disabled",
				canToggle: plugin.state !== "invalid" && plugin.state !== "unsupported-platform" && state !== "loading",
				community: plugin.source === "community",
				authors: [...plugin.authors],
				granted: [...plugin.granted],
				fields: Object.entries(settings).map(([name, field]) => ({ name, field })),
				settings: { ...schema },
				...(plugin.updatedAt !== undefined ? { updatedAt: plugin.updatedAt } : {}),
			};
		})
		.sort((a, b) => Number(a.source !== "bundled") - Number(b.source !== "bundled") || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export interface ThemeRowModel {
	id: string;
	label: string;
	description: string;
	enabled: boolean;
	valid: boolean;
}

export function buildThemeRows(agent: readonly ThemeInfo[] | null, manifest: readonly ThemeInfo[]): ThemeRowModel[] {
	return (agent ?? manifest)
		.map((theme) => ({
			id: theme.id,
			label: theme.name,
			description: theme.valid
				? [theme.description, theme.author === undefined ? undefined : `by ${theme.author}`].filter((part) => part !== undefined && part !== "").join(" · ")
				: (theme.error ?? "Invalid theme"),
			enabled: theme.valid && theme.enabled,
			valid: theme.valid,
		}))
		.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

/** "Reload to apply": a newer build is waiting, or the agent has been unreachable for over 10 s (a reload picks up a moved port). */
export function showReloadButton(snapshot: LoaderSnapshot): boolean {
	return snapshot.reloadPending || snapshot.disconnectedLong;
}

export function statusDescription(snapshot: LoaderSnapshot, manifest: BuildManifest): string {
	const parts: string[] = [];
	if (snapshot.bridge === "connected") parts.push("Connected");
	else if (snapshot.bridge === "connecting" && !snapshot.disconnectedLong) parts.push("Connecting to the background agent…");
	else parts.push("Background agent not running — run `bgb start` in a terminal");
	parts.push(`Grok Bot ${manifest.appVersion}`, `build ${manifest.buildKey.slice(0, 12)}`);
	if (snapshot.building) parts.push("rebuilding…");
	else if (snapshot.reloadPending) parts.push("a new build is ready");
	if (snapshot.update?.state === "error" && snapshot.update.error !== undefined) parts.push(`update failed: ${snapshot.update.error}`);
	if (snapshot.notice !== null) parts.push(snapshot.notice);
	return parts.join(" · ");
}

function permissionLines(permissions: readonly Permission[]): string {
	return permissions.map((permission) => `• ${permission}: ${PERMISSION_MEANINGS[permission]}`).join("\n");
}

export function installConfirmMessage(inspected: InspectResult): string {
	const lines = [`Install ${inspected.name} ${inspected.version}?`];
	if (inspected.description !== "") lines.push(inspected.description);
	lines.push("");
	if (inspected.permissions.length === 0) lines.push("It asks for no extra permissions.");
	else lines.push("It asks to:", permissionLines(inspected.permissions));
	if (inspected.replaces !== null) lines.push("", `This replaces version ${inspected.replaces.version}.`);
	lines.push("", "Plugins run inside Grok Bot and can see everything it shows. Install only plugins you trust.");
	return lines.join("\n");
}

export function consentConfirmMessage(name: string, version: string, added: readonly Permission[]): string {
	return [`${name} ${version} asks for new permissions:`, permissionLines(added), "", "Allow them and update?"].join("\n");
}

/** Inline style for the section's own text and number inputs (matches the app's settings controls). */
export const INPUT_STYLE: Readonly<Record<string, string | number>> = Object.freeze({
	font: "inherit",
	color: "inherit",
	background: "transparent",
	border: "1px solid currentColor",
	opacity: 0.8,
	borderRadius: 6,
	padding: "4px 8px",
	width: "12em",
});

/** Void++ plugin category tabs (Favorites / Recent / All, then tagged groups). */
export const PLUGIN_TAGS = [
	"composer",
	"messages",
	"chats",
	"media",
	"navigation",
	"notifications",
	"appearance",
	"declutter",
	"privacy",
	"developer",
] as const;
export type PluginTag = (typeof PLUGIN_TAGS)[number];
export type PluginCategory = "favorites" | "recent" | "all" | PluginTag;

export const PLUGIN_CATEGORY_TABS: readonly { id: PluginCategory; label: string }[] = [
	{ id: "favorites", label: "Favorites" },
	{ id: "recent", label: "Recent" },
	{ id: "all", label: "All" },
	{ id: "composer", label: "Composer" },
	{ id: "messages", label: "Messages" },
	{ id: "chats", label: "Chats" },
	{ id: "media", label: "Media" },
	{ id: "navigation", label: "Navigation" },
	{ id: "notifications", label: "Notifications" },
	{ id: "appearance", label: "Appearance" },
	{ id: "declutter", label: "Declutter" },
	{ id: "privacy", label: "Privacy" },
	{ id: "developer", label: "Developer" },
];

const RECENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Tags from Void++'s plugin list, plus bundled BGB counterparts. Unknown ids stay untagged. */
const PLUGIN_ID_TAGS: Readonly<Record<string, readonly PluginTag[]>> = {
	"bot-instructions": ["chats"],
	"chat-search": ["chats"],
	"connect-apps": ["composer"],
	"experiment-flags": ["developer"],
	"output-device": ["media"],
	"push-to-talk": ["media"],
	"sidebar-collapse": ["navigation"],
	"sidebar-folders": ["navigation"],
	"slash-commands": ["composer"],
	"startup": ["navigation"],
	"voice-dock": ["media"],
	"voice-keepalive": ["media"],
	"voice-mcp": ["media", "developer"],
	"weekly-usage": ["composer"],
	"vpp-auto-collapse": ["messages"],
	"vpp-better-links": ["messages"],
	"vpp-cleaner": ["declutter"],
	"vpp-complete-toast": ["notifications"],
	"vpp-composer-opacity": ["composer", "appearance"],
	"vpp-custom-sidebar-identity": ["appearance"],
	"vpp-export-chat": ["chats"],
	"vpp-input-history": ["composer"],
	"vpp-message-stars": ["messages"],
	"vpp-message-timestamps": ["messages"],
	"vpp-no-dictation": ["declutter"],
	"vpp-no-share-link": ["declutter", "privacy"],
	"vpp-no-sidebar-identity": ["privacy"],
	"vpp-response-notification": ["notifications"],
	"vpp-settings-flyout": ["navigation"],
	"vpp-streamer-mode": ["privacy"],
	"vpp-user-quotes": ["messages"],
	"vpp-wider-chat": ["appearance"],
};

export function pluginTags(id: string): readonly PluginTag[] {
	return PLUGIN_ID_TAGS[id] ?? [];
}

export function isRecentlyUpdated(updatedAt: number | undefined, now = Date.now()): boolean {
	return updatedAt !== undefined && now - updatedAt < RECENT_TTL_MS;
}

/** Same 7-day window as Recent: the "New" badge on a plugin card. */
export function isNewPlugin(updatedAt: number | undefined, now = Date.now()): boolean {
	return isRecentlyUpdated(updatedAt, now);
}

export function pluginMatchesCategory(id: string, category: PluginCategory, updatedAt?: number): boolean {
	if (category === "all" || category === "favorites") return true;
	if (category === "recent") return isRecentlyUpdated(updatedAt);
	return pluginTags(id).includes(category);
}

/** Favorites / Recent / All / tag filter, then pin-first except Recent which stays newest-first. */
export function applyPluginCategory(
	plugins: readonly PluginRowModel[],
	category: PluginCategory,
	starred: readonly string[],
	pinned: readonly string[],
): PluginRowModel[] {
	let visible = [...plugins];
	if (category === "favorites") visible = visible.filter((plugin) => starred.includes(plugin.id));
	else if (category !== "all") visible = visible.filter((plugin) => pluginMatchesCategory(plugin.id, category, plugin.updatedAt));
	if (category === "recent") {
		visible.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
		return visible;
	}
	const pinnedVisible = pinned
		.map((id) => visible.find((plugin) => plugin.id === id))
		.filter((plugin): plugin is PluginRowModel => plugin !== undefined);
	const rest = visible.filter((plugin) => !pinned.includes(plugin.id));
	return [...pinnedVisible, ...rest];
}

export function visibleCategoryTabs(pluginIds: readonly string[]): { id: PluginCategory; label: string }[] {
	return PLUGIN_CATEGORY_TABS.filter((tab) => {
		if (tab.id === "favorites" || tab.id === "all" || tab.id === "recent") return true;
		return pluginIds.some((id) => pluginTags(id).includes(tab.id as PluginTag));
	});
}

export function emptyCategoryHint(query: string, category: PluginCategory): string {
	if (query.trim() !== "") return "No plugins match your search.";
	if (category === "favorites") return "No favorites yet. Star a plugin to see it here.";
	if (category === "recent") return "No plugins updated in the last 7 days.";
	return "No plugins match your search.";
}

