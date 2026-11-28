import { definePlugin, type PatchMatch } from "@better-grok-bot/sdk";

const ENTRY_CHUNK = /^assets\/index\.eager-app-[\w-]+\.js$/;

export default definePlugin({
	id: "weekly-usage",
	name: "Weekly Usage",
	description:
		"Shows weekly usage as a Void++-style ring in the composer, from the same usage summary as Settings → Usage. Click opens the local daily usage chart.",
	version: "0.1.8",
	apiVersion: 1,
	runtime: "runtime.ts",
	styles: "styles.css",
	settings: {
		usageStats: {
			type: "boolean",
			label: "Daily usage stats",
			description: "Record daily usage on this device. Hover shows the week; click opens the history chart.",
			default: true,
		},
		showPercent: {
			type: "boolean",
			label: "Show used percent beside the ring",
			description: "Show the used-percent label next to the ring.",
			default: false,
		},
		retainDays: {
			type: "number",
			label: "Days of usage history to keep",
			default: 90,
			min: 7,
			max: 180,
			step: 1,
		},
	},
	patches: [
		{
			// Composer trailing cluster (voice buttons). Prepend the ring as a sibling of those controls.
			id: "composer-usage-ring",
			file: ENTRY_CHUNK,
			find: /sand-prompt-actions-trailing`,\i\.className\)[^]*?\(0,(\i)\.jsx\)\(`div`,\{className:\i,ref:\i,style:\i\.style,children:(\i)\}\)/,
			replace: (m: PatchMatch) => {
				const jsx = m.groups[0] ?? "";
				const kids = m.groups[1] ?? "";
				return m.match.replace(
					`children:${kids}}`,
					`children:[globalThis.BetterGrokBot?${jsx}.jsx(globalThis.BetterGrokBot.component("weekly-usage","ComposerRing",{jsx:${jsx}.jsx}),{}):null,${kids}]}`,
				);
			},
			expect: 1,
		},
	],
});
