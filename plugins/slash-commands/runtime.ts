import { slashCommandsEnabled, type Override } from "../experiment-flags/logic.ts";

/**
 * Keep the official / skill list enabled and load its skills, overriding
 * `sand_hide_slash_commands` — unless Experiment Flags has a local override for that gate.
 */
function hideSlashOverride(): Override | undefined {
	const value = globalThis.BetterGrokBot?.call("experiment-flags", "override", "sand_hide_slash_commands");
	return value === "on" || value === "off" ? value : undefined;
}

globalThis.BetterGrokBot?.define("slash-commands", () => ({
	slashEnabled: () => slashCommandsEnabled(hideSlashOverride()),
	loadSkills: () => slashCommandsEnabled(hideSlashOverride()),
}));
