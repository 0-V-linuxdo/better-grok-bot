import { expect, test } from "bun:test";
import { compileFind } from "../../sdk/index.ts";
import definition from "./plugin.ts";

const APP = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/index.eager-app-BrdVnhlw.js";
const EDITOR = "/Users/zhutaiyu/.hermes/cache/scratch/grokbot-renderer-1.3.0/assets/chunk-prompt-editor-BPWHNhTi.js";

test("slash-commands-trigger restores isEnabled in the 1.3.0 prompt editor once", async () => {
	const patch = definition.patches?.find((entry) => entry.id === "slash-commands-trigger");
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(EDITOR).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0];
	expect(original).toContain("[`/`]");
	expect(original).toContain("!le.isOn()");
	const next = source.replace(find, patch.replace);
	expect(next).toContain('BetterGrokBot?.call("slash-commands","slashEnabled")');
	expect(next).toContain("??!le.isOn()");
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
});

test("slash-commands-load-skills keeps skill loading on in the 1.3.0 app chunk once", async () => {
	const patch = definition.patches?.find((entry) => entry.id === "slash-commands-load-skills");
	expect(patch).toBeDefined();
	if (patch === undefined || typeof patch.replace !== "string") return;
	const source = await Bun.file(APP).text();
	const find = compileFind(patch.find);
	const matches = [...source.matchAll(find)];
	expect(matches).toHaveLength(patch.expect ?? 1);
	const original = matches[0]?.[0];
	expect(original).toContain("sand_hide_slash_commands");
	expect(original).toContain("===`off`");
	const next = source.replace(find, patch.replace);
	expect(next).toContain('BetterGrokBot?.call("slash-commands","loadSkills")');
	expect(next).toContain("sand_hide_slash_commands`)===`off`");
	expect(next).not.toContain(original);
	new Bun.Transpiler({ loader: "js" }).scan(next);
});
