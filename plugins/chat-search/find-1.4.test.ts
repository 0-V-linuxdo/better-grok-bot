import { expect, test } from "bun:test";
import { compileFind } from "../../sdk/index.ts";
import definition from "./plugin.ts";

const APP_13 = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/index.eager-app-BrdVnhlw.js";
const APP_14 = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.4.0/assets/index.eager-app-N3gghPKR.js";

async function assertOpenCommand(path: string, wants: string[]): Promise<void> {
	const patch = definition.patches?.find((entry) => entry.id === "native-open-command");
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(path).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0] ?? "";
	for (const want of wants) expect(original).toContain(want);
	expect(matches[0]?.[2]).toMatch(/^[\w$]+$/);
	const next = source.replace(find, patch.replace);
	const ident = matches[0]?.[2];
	expect(next).toContain(
		`openFindInChat:(globalThis.BetterGrokBot?.call("chat-search","captureOpen",${ident})??${ident}),isTeamAgentsEnabled:`,
	);
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
}

test("native-open-command matches the 1.3.0 root command object once", async () => {
	await assertOpenCommand(APP_13, [".isAnysphereUser", "chatColumn:"]);
});

test("native-open-command matches the 1.4.0 root command object once", async () => {
	await assertOpenCommand(APP_14, [".isRawAnysphereUser", "isChatSurfaceVisible:()=>", "chatColumn:"]);
});
