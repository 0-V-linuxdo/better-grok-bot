import { definePlugin } from "../../sdk/index.ts";

/** 1.3.0 keeps SandClientProvider in the eager-app chunk; 1.4.0 moved it to eager-platform. */
const CLIENT_CHUNK = /^assets\/index\.eager-(?:app|platform)-[\w-]+\.js$/;

/** `SandClientProvider`: hands the app's client (roster, auth, voice call, …) to the loader. */
export const clientHook = definePlugin({
	id: "bgb-client",
	name: "App client",
	description: "Gives plugins the app's client.",
	version: "1.0.0",
	apiVersion: 1,
	patches: [
		{
			id: "sand-client",
			file: CLIENT_CHUNK,
			// 0.79.3–1.4.0: createElement(Context, {value: e.client}, …) — no `.Provider`.
			find: /(\(0,\i\.createElement\)\(\i,\{value:)(\i)\.client/,
			replace: "$1globalThis.BetterGrokBot?.provideClient($2.client)??$2.client",
			expect: 1,
		},
	],
});
