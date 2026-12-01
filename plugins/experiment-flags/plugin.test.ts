import { expect, test } from "bun:test";
import { compileFind } from "../../sdk/index.ts";
import definition from "./plugin.ts";

const APP = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/index.eager-app-BrdVnhlw.js";

test("experiment-flags-wrap-store wraps the 1.3.0 experiments snapshot store once", async () => {
	const patch = definition.patches?.find((entry) => entry.id === "experiment-flags-wrap-store");
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(APP).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0];
	expect(original).toContain("return{snapshots:");
	expect(original).toContain("egressTunnelAvailableGate:");
	const next = source.replace(find, patch.replace);
	expect(next).toContain('BetterGrokBot?.call("experiment-flags","wrapStore"');
	expect(next).toContain("??");
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
});

const PLATFORM_1_4 =
	"/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.4.0/assets/index.eager-platform-CYjVeB6S.js";

test("experiment-flags-wrap-store file pattern covers eager-app and eager-platform entry chunks", () => {
	const patch = definition.patches?.find((entry) => entry.id === "experiment-flags-wrap-store");
	expect(patch).toBeDefined();
	if (patch === undefined || !(patch.file instanceof RegExp)) return;
	expect(patch.file.test("assets/index.eager-app-BrdVnhlw.js")).toBe(true);
	expect(patch.file.test("assets/index.eager-platform-CYjVeB6S.js")).toBe(true);
	expect(patch.file.test("assets/index.eager-common-B1NUW-pF.js")).toBe(false);
});

test("experiment-flags-wrap-store wraps the 1.4.0 experiments snapshot store once", async () => {
	const patch = definition.patches?.find((entry) => entry.id === "experiment-flags-wrap-store");
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(PLATFORM_1_4).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0];
	expect(original).toContain("return{snapshots:");
	expect(original).toContain("egressTunnelAvailableGate:");
	const next = source.replace(find, patch.replace);
	expect(next).toContain('BetterGrokBot?.call("experiment-flags","wrapStore"');
	expect(next).toContain("??");
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
});
