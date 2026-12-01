import { expect, test } from "bun:test";
import { FLAGS } from "./flags.ts";
import definition from "./plugin.ts";
import {
	displayDescription,
	effectiveGate,
	officialBadge,
	officialGate,
	overrideIsBoolean,
	parseOverrides,
	redactConfig,
	slashCommandsEnabled,
	wrapSnapshotStore,
	officialSnapshot,
	type SnapshotStore,
} from "./logic.ts";

test("experiment-flags is enabled by default and wraps the official snapshot store", () => {
	expect(definition.id).toBe("experiment-flags");
	expect(definition.name).toBe("Experiment Flags");
	expect(definition.runtime).toBe("runtime.ts");
	expect(definition.styles).toBe("styles.css");
	expect((definition.patches ?? []).map((patch) => patch.id)).toEqual(["experiment-flags-wrap-store"]);
});

test("the 1.3.0 catalog includes slash and mention hide gates and no baked values", () => {
	const names = FLAGS.map((flag) => flag.name);
	expect(new Set(names).size).toBe(FLAGS.length);
	expect(names).toContain("sand_hide_slash_commands");
	expect(names).toContain("sand_hide_at_mentions");
	expect(names).toContain("sand_emoticon_to_emoji");
	expect(names).toContain("grok_bot_mention_accessible_team_bots");
	expect(JSON.stringify(FLAGS)).not.toContain("4xq4CGQbcE4jUVxD8U8gBG");
	expect(JSON.stringify(FLAGS)).not.toContain("pk.eyJ");
});

test("parseOverrides keeps only on/off entries", () => {
	expect(parseOverrides({ "sand_hide_slash_commands": "off", bad: true, other: "official" })).toEqual({
		"sand_hide_slash_commands": "off",
	});
	expect(parseOverrides(null)).toEqual({});
});

test("effectiveGate prefers a local override and does not invent a missing official value", () => {
	expect(effectiveGate({ present: true, value: true }, undefined)).toEqual({ source: "official", value: true });
	expect(effectiveGate({ present: true, value: true }, "off")).toEqual({ source: "override", value: false });
	expect(effectiveGate({ present: false, value: undefined }, undefined)).toEqual({ source: "missing", value: undefined });
	expect(officialGate({ sand_easy_mode: true }, "sand_hide_at_mentions")).toEqual({ present: false, value: undefined });
	expect(officialGate({ sand_easy_mode: true }, "sand_easy_mode")).toEqual({ present: true, value: true });
});

test("slashCommandsEnabled restores / unless hide-slash is overridden on", () => {
	expect(slashCommandsEnabled(undefined)).toBe(true);
	expect(slashCommandsEnabled("off")).toBe(true);
	expect(slashCommandsEnabled("on")).toBe(false);
});

test("redactConfig hides credential-like keys", () => {
	expect(redactConfig({ mapbox_style: "light", mapbox_access_token: "pk.secret" })).toEqual({
		mapbox_style: "light",
		mapbox_access_token: "[redacted]",
	});
});

test("wrapSnapshotStore applies overrides without mutating the official snapshot", () => {
	const official = { featureGates: { sand_hide_slash_commands: true, sand_hide_at_mentions: false }, isInitialized: true };
	const listeners: Array<() => void> = [];
	const store: SnapshotStore = {
		get: () => official,
		subscribe: (listener) => {
			listeners.push(listener);
			return () => {
				const at = listeners.indexOf(listener);
				if (at >= 0) listeners.splice(at, 1);
			};
		},
	};
	let overrides = parseOverrides({});
	const notifies: Array<() => void> = [];
	const wrapped = wrapSnapshotStore(store, {
		getOverrides: () => overrides,
		registerNotify: (notify) => notifies.push(notify),
	});
	const first = wrapped.get() as { featureGates: Record<string, boolean>; isInitialized: boolean };
	expect(first.featureGates.sand_hide_slash_commands).toBe(true);
	expect(first.featureGates.sand_hide_at_mentions).toBe(false);
	expect(officialSnapshot(first)?.featureGates).toBe(official.featureGates);
	expect(official.featureGates.sand_hide_slash_commands).toBe(true);

	overrides = { sand_hide_slash_commands: "off" };
	notifies[0]?.();
	const second = wrapped.get() as { featureGates: Record<string, boolean> };
	expect(second.featureGates.sand_hide_slash_commands).toBe(false);
	expect(second).not.toBe(first);
	expect(official.featureGates.sand_hide_slash_commands).toBe(true);
});

test("displayDescription drops catalog boilerplate and keeps useful text", () => {
	expect(displayDescription("Feature gate for access grants only. Used via quoted feature-flag name in chunk-view-C1h0LCFs.js.")).toBe("Access grants only.");
	expect(displayDescription("Dynamic config for Groq/Grok Bot invite flows (placements, min versions, team invite vs start team).")).toBe("Groq/Grok Bot invite flows (placements, min versions, team invite vs start team).");
	expect(displayDescription("Hides the composer / skill list and skips loading skills for it. This machine has the official gate ON, which is why / stopped opening the list. Slash Commands still restores / when this flag has no override; a local override here wins.")).toContain("Hides the composer / skill list");
	expect(displayDescription("Hides the composer / skill list and skips loading skills for it.")).not.toContain("Used via");
	expect(displayDescription("Feature gate for account menu. Used via quoted feature-flag name in the main app chunk.")).toBe("Account menu.");
});

test("officialBadge and overrideIsBoolean distinguish gates from pure configs", () => {
	expect(officialBadge({ kind: "gate", official: { present: true, value: true }, hasConfig: false })).toBe("on");
	expect(officialBadge({ kind: "gate", official: { present: true, value: false }, hasConfig: false })).toBe("off");
	expect(officialBadge({ kind: "gate", official: { present: false, value: undefined }, hasConfig: false })).toBe("not in snapshot");
	expect(officialBadge({ kind: "dynamic_config", official: { present: false, value: undefined }, hasConfig: true })).toBe("config");
	expect(officialBadge({ kind: "dynamic_config", official: { present: false, value: undefined }, hasConfig: false })).toBe("not in snapshot");
	expect(overrideIsBoolean("gate")).toBe(true);
	expect(overrideIsBoolean("gate_and_dynamic_config")).toBe(true);
	expect(overrideIsBoolean("dynamic_config")).toBe(false);
});

test("FlagsPanel JSON and styles use the overlay scroll area, not a gutter scrollbar", async () => {
	const runtime = await Bun.file(new URL("./runtime.ts", import.meta.url)).text();
	const styles = await Bun.file(new URL("./styles.css", import.meta.url)).text();
	expect(runtime).toContain("bgb-ui-scroll-area");
	expect(runtime).toContain("bgb-experiment-flags__config-scroll");
	expect(runtime).toContain('data-native-scrollbar": "none"');
	expect(runtime).not.toContain('className: "bgb-experiment-flags__config"');
	expect(styles).toContain(".bgb-experiment-flags__config-scroll");
	expect(styles).toContain("max-height: 160px");
	expect(styles).not.toContain("overflow: auto");
	expect(styles).not.toContain("overflow-y: auto");
	expect(styles).not.toContain("::-webkit-scrollbar");
});
