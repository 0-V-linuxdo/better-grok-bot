import { expect, test } from "bun:test";
import { compileFind } from "../../sdk/index.ts";
import { clientHook } from "./client.ts";

const APP_1_3 = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/index.eager-app-BrdVnhlw.js";
const PLATFORM_1_4 =
	"/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.4.0/assets/index.eager-platform-CYjVeB6S.js";

const patch = clientHook.patches?.find((entry) => entry.id === "sand-client");

test("sand-client file pattern covers eager-app and eager-platform entry chunks", () => {
	expect(patch).toBeDefined();
	if (patch === undefined || !(patch.file instanceof RegExp)) return;
	expect(patch.file.test("assets/index.eager-app-BrdVnhlw.js")).toBe(true);
	expect(patch.file.test("assets/index.eager-platform-CYjVeB6S.js")).toBe(true);
	expect(patch.file.test("assets/index.eager-common-B1NUW-pF.js")).toBe(false);
	expect(patch.file.test("assets/chunk-view-C0j1bSBE.js")).toBe(false);
});

async function assertProviderWrap(path: string): Promise<void> {
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(path).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0];
	expect(original).toContain("createElement)(");
	expect(original).toContain("{value:");
	expect(original).toContain(".client");
	const next = source.replace(find, patch.replace);
	expect(next).toContain("BetterGrokBot?.provideClient(");
	expect(next).toContain("??");
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
}

test("sand-client wraps the 1.3.0 eager-app SandClientProvider once", async () => {
	await assertProviderWrap(APP_1_3);
});

test("sand-client wraps the 1.4.0 eager-platform SandClientProvider once", async () => {
	await assertProviderWrap(PLATFORM_1_4);
});
