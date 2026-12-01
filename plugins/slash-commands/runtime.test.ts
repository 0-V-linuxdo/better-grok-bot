import { expect, test } from "bun:test";
import definition from "./plugin.ts";

test("slash-commands is enabled by default and hooks the official / shortcut", () => {
	expect(definition.id).toBe("slash-commands");
	expect(definition.name).toBe("Slash Commands");
	expect(definition.runtime).toBe("runtime.ts");
	const ids = (definition.patches ?? []).map((patch) => patch.id);
	expect(ids).toEqual(["slash-commands-trigger", "slash-commands-load-skills"]);
});

test("slash-commands defers to an Experiment Flags override of sand_hide_slash_commands", async () => {
	const { slashCommandsEnabled } = await import("../experiment-flags/logic.ts");
	expect(slashCommandsEnabled(undefined)).toBe(true);
	expect(slashCommandsEnabled("off")).toBe(true);
	expect(slashCommandsEnabled("on")).toBe(false);
});
