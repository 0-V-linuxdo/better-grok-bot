import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";
import type { PluginPackageJson } from "../../sdk/index.ts";
import { type TestContext, makeTestContext } from "../test/build-context.ts";
import {
	SHIPPED_SIBLING_DIRNAME,
	packageFromEmbedded,
	resolveShippedPlugins,
	shippedSiblingCandidates,
	siblingDistDir,
} from "./shipped.ts";

let t: TestContext;

beforeEach(async () => {
	t = await makeTestContext();
});

afterEach(async () => {
	await t.cleanup();
});

async function writePack(
	root: string,
	id: string,
	overrides: Partial<PluginPackageJson> & { runtimeJs?: string; stylesCss?: string } = {},
): Promise<string> {
	const dir = path.join(root, id);
	await mkdir(dir, { recursive: true });
	const { runtimeJs, stylesCss, ...rest } = overrides;
	const json: PluginPackageJson = {
		format: 1,
		id,
		name: id,
		description: "",
		version: "1.0.0",
		authors: [],
		apiVersion: 1,
		permissions: [],
		settings: {},
		patches: [],
		runtime: runtimeJs === undefined ? null : "runtime.js",
		styles: stylesCss === undefined ? null : "styles.css",
		...rest,
	};
	if (runtimeJs !== undefined) json.runtime = "runtime.js";
	if (stylesCss !== undefined) json.styles = "styles.css";
	await writeFile(path.join(dir, "plugin.json"), `${JSON.stringify(json)}\n`);
	if (runtimeJs !== undefined) await writeFile(path.join(dir, "runtime.js"), runtimeJs);
	if (stylesCss !== undefined) await writeFile(path.join(dir, "styles.css"), stylesCss);
	return dir;
}

test("shippedSiblingCandidates are conventional relatives, never a hardcoded machine path", () => {
	const roots = shippedSiblingCandidates("/work/better-grok-bot", "/work/better-grok-bot/dist/bgb", "/work/better-grok-bot/core/plugins");
	expect(roots).toEqual([path.resolve("/work", SHIPPED_SIBLING_DIRNAME)]);
	expect(roots.join("\0")).not.toContain("zhutaiyu");
	expect(siblingDistDir("/no/such/voidpp-grok-bot")).toBeUndefined();
});

test("packageFromEmbedded validates in-memory packs", () => {
	const contents = packageFromEmbedded("demo", {
		pluginJson: JSON.stringify({
			format: 1,
			id: "demo",
			name: "Demo",
			description: "",
			version: "0.1.0",
			authors: [],
			apiVersion: 1,
			permissions: [],
			settings: {},
			patches: [],
			runtime: "runtime.js",
			styles: null,
		}),
		runtimeJs: "console.log('demo')",
		stylesCss: null,
	});
	expect(contents.pkg.id).toBe("demo");
	expect(contents.runtimeJs).toBe("console.log('demo')");
	expect(contents.stylesCss).toBeUndefined();
	expect(() =>
		packageFromEmbedded("demo", {
			pluginJson: JSON.stringify({
				format: 1,
				id: "other",
				name: "Other",
				description: "",
				version: "0.1.0",
				authors: [],
				apiVersion: 1,
				permissions: [],
				settings: {},
				patches: [],
				runtime: null,
				styles: null,
			}),
			runtimeJs: null,
			stylesCss: null,
		}),
	).toThrow("does not match");
});

test("none mode is empty; a pack dir is listed; sibling dist overlays embedded", async () => {
	expect(await resolveShippedPlugins({ mode: "none" })).toEqual([]);

	const pack = path.join(t.dir, "pack");
	await writePack(pack, "alpha", { version: "1.0.0", runtimeJs: "alpha()" });
	await writePack(pack, "beta", { version: "1.0.0" });
	const fromDir = await resolveShippedPlugins({ mode: { dir: pack } });
	expect(fromDir.map((plugin) => [plugin.id, plugin.contents?.pkg.version, plugin.contents?.runtimeJs])).toEqual([
		["alpha", "1.0.0", "alpha()"],
		["beta", "1.0.0", undefined],
	]);

	const sibling = path.join(t.dir, "voidpp-grok-bot");
	await writePack(path.join(sibling, "dist"), "alpha", { version: "2.0.0", runtimeJs: "alpha-v2()" });
	await writePack(path.join(sibling, "dist"), "gamma", { version: "0.1.0" });
	const merged = await resolveShippedPlugins({
		mode: "default",
		siblingRoots: [sibling],
		embedded: {
			alpha: {
				pluginJson: JSON.stringify({
					format: 1,
					id: "alpha",
					name: "Alpha",
					description: "",
					version: "1.0.0",
					authors: [],
					apiVersion: 1,
					permissions: [],
					settings: {},
					patches: [],
					runtime: "runtime.js",
					styles: null,
				}),
				runtimeJs: "alpha-embedded()",
				stylesCss: null,
			},
			omega: {
				pluginJson: JSON.stringify({
					format: 1,
					id: "omega",
					name: "Omega",
					description: "",
					version: "0.9.0",
					authors: [],
					apiVersion: 1,
					permissions: [],
					settings: {},
					patches: [],
					runtime: null,
					styles: null,
				}),
				runtimeJs: null,
				stylesCss: null,
			},
		},
	});
	expect(merged.map((plugin) => [plugin.id, plugin.contents?.pkg.version, plugin.contents?.runtimeJs])).toEqual([
		["alpha", "2.0.0", "alpha-v2()"],
		["gamma", "0.1.0", undefined],
		["omega", "0.9.0", undefined],
	]);
});

test("default mode includes the vendored Void++ packs after embed", async () => {
	const plugins = await resolveShippedPlugins({ mode: "default", siblingRoots: [] });
	const ids = plugins.map((plugin) => plugin.id);
	expect(ids).toContain("vpp-message-stars");
	expect(ids).toContain("vpp-export-chat");
	expect(ids).toContain("vpp-composer-opacity");
	expect(ids).toContain("vpp-no-dictation");
	expect(plugins.every((plugin) => plugin.errors.length === 0 && plugin.contents !== undefined)).toBe(true);
});
