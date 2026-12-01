import { definePlugin } from "@better-grok-bot/sdk";

/** 1.3.0: experiments store in eager-app; 1.4.0 moved it to eager-platform. */
const APP_CHUNK = /^assets\/index\.eager-(?:app|platform)-[\w-]+\.js$/;

/**
 * Catalogs official Statsig / sand_ feature gates from the official renderer and
 * lets the user override them on this device. One guarded wrap of the experiments
 * snapshot store covers dp(), pp(), fp()/isOn(), and direct featureGates reads.
 */
export default definePlugin({
	id: "experiment-flags",
	name: "Experiment Flags",
	description:
		"See official experiment gates and override them on this device. Off = official Statsig values, no overrides.",
	version: "0.1.0",
	apiVersion: 1,
	runtime: "runtime.ts",
	styles: "styles.css",
	patches: [
		{
			id: "experiment-flags-wrap-store",
			file: APP_CHUNK,
			find: /return\{snapshots:(\i),egressTunnelAvailableGate:/,
			replace:
				'return{snapshots:globalThis.BetterGrokBot?.call("experiment-flags","wrapStore",$1)??$1,egressTunnelAvailableGate:',
			expect: 1,
		},
	],
});
