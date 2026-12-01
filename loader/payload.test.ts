import { expect, test } from "bun:test";
import { BOOT_GLOBAL } from "../sdk/index.ts";
import { takeBootPayload } from "./payload.ts";
import { manifestWith, pluginStatus, recordingLogger } from "./test/fakes.ts";

function payload(plugins: ReturnType<typeof pluginStatus>[], override: Record<string, unknown> = {}) {
	return {
		manifest: manifestWith(plugins),
		bridge: { port: 12_345, token: "token" },
		styles: [],
		...override,
	};
}

test("takeBootPayload accepts a plugin status with or without updatedAt", () => {
	const log = recordingLogger();
	const global = { [BOOT_GLOBAL]: payload([pluginStatus({ id: "startup" }), pluginStatus({ id: "weekly-usage", updatedAt: 1_800 })]) };
	const loaded = takeBootPayload(global as unknown as typeof globalThis, "Macintosh", log);
	expect(loaded.bridge).toEqual({ port: 12_345, token: "token" });
	expect(loaded.manifest.plugins.map((plugin) => [plugin.id, plugin.updatedAt])).toEqual([
		["startup", undefined],
		["weekly-usage", 1_800],
	]);
	expect(log.lines).toEqual([]);
});

test("takeBootPayload treats a non-finite updatedAt as a malformed payload", () => {
	const log = recordingLogger();
	const plugins = [pluginStatus({ id: "startup" })];
	(plugins[0] as { updatedAt: unknown }).updatedAt = Number.NaN;
	const global = { [BOOT_GLOBAL]: payload(plugins) };
	const loaded = takeBootPayload(global as unknown as typeof globalThis, "Macintosh", log);
	expect(loaded.manifest.plugins).toEqual([]);
	expect(log.lines.some((line) => line.includes("malformed"))).toBe(true);
});
