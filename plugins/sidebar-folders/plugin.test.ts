import { expect, test } from "bun:test";
import { compileFind } from "../../sdk/index.ts";
import definition from "./plugin.ts";

const APP_13 = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/index.eager-app-BrdVnhlw.js";
const APP_14 = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.4.0/assets/index.eager-app-N3gghPKR.js";
const PLATFORM_14 =
	"/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.4.0/assets/index.eager-platform-CYjVeB6S.js";

const APP_OR_PLATFORM = /^assets\/index\.eager-(?:app|platform)-[\w-]+\.js$/;

const movedToPlatform = [
	"sections-storage",
	"default-name",
	"labels",
	"label-create",
	"label-move",
	"label-actions",
	"label-empty",
	"section-agent-order",
] as const;

test("sections-store patches use the app-or-platform glob and skip agent catalog chunks", () => {
	for (const id of movedToPlatform) {
		const patch = definition.patches?.find((entry) => entry.id === id);
		expect(patch?.file).toEqual(APP_OR_PLATFORM);
		if (!(patch?.file instanceof RegExp)) continue;
		expect(patch.file.test("assets/index.eager-app-BrdVnhlw.js")).toBe(true);
		expect(patch.file.test("assets/index.eager-platform-CYjVeB6S.js")).toBe(true);
		expect(patch.file.test("assets/index.eager-common-B1NUW-pF.js")).toBe(false);
		expect(patch.file.test("assets/chunk-agents-DLP4FJnL.js")).toBe(false);
	}
});

async function assertOnce(id: string, path: string): Promise<void> {
	const patch = definition.patches?.find((entry) => entry.id === id);
	expect(patch).toBeDefined();
	if (patch === undefined) return;
	const source = await Bun.file(path).text();
	const find = compileFind(patch.find);
	expect([...source.matchAll(find)]).toHaveLength(patch.expect ?? 1);
}

for (const id of movedToPlatform) {
	test(`${id} matches once in the 1.3.0 eager-app chunk`, async () => {
		await assertOnce(id, APP_13);
	});
	test(`${id} matches once in the 1.4.0 eager-platform chunk and not eager-app`, async () => {
		await assertOnce(id, PLATFORM_14);
		const patch = definition.patches?.find((entry) => entry.id === id);
		if (patch === undefined) return;
		const source = await Bun.file(APP_14).text();
		expect([...source.matchAll(compileFind(patch.find))]).toHaveLength(0);
	});
}
