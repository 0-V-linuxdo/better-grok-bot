// The app resolver loads per command (literal specifier, so the compiled binary bundles it).
import { RENDERER_URL_ENV } from "../../sdk/index.ts";
import { readLiveAgent, waitForAgent } from "../agent-record.ts";
import { readConfig } from "../config.ts";
import type { CoreContext } from "../context.ts";
import { errorMessage } from "../errors.ts";
import { rendererUrl } from "../paths.ts";
import { runCommand } from "../platform/common.ts";
import { readState } from "../state.ts";
import { parseArgs } from "./args.ts";
import { type CommandEnv, installedBinary } from "./env.ts";

/**
 * `bgb login`, run once per login session by the autostart artifacts only: make sure the agent (and on
 * macOS, clear a leftover session-wide renderer URL) is up, then open Grok Bot when `openAtLogin` is
 * set and it isn't running yet. Grok Bot is launched with `--env` so only that process sees the URL.
 */
export async function runLogin(env: CommandEnv, argv: readonly string[]): Promise<number> {
	parseArgs(argv, { usage: "bgb login" });
	const ctx = await env.context();
	const config = await readConfig(ctx.paths);
	const url = rendererUrl(ctx.paths);
	let failed = false;
	try {
		if (ctx.platform.id === "darwin") {
			if ((await readState(ctx.paths)).hook) {
				const { clearOwnedSessionHook } = await import("../platform/darwin.ts");
				const result = await clearOwnedSessionHook(runCommand, url);
				if (result === "foreign") {
					const { sessionHookValue } = await import("../platform/darwin.ts");
					throw new Error(`${RENDERER_URL_ENV} is set to ${await sessionHookValue(runCommand)} by something else`);
				}
				if (result === "cleared") ctx.log.info(`login: cleared leftover session ${RENDERER_URL_ENV}`);
			}
		} else {
			if (!(await readLiveAgent(ctx.paths))) await ctx.platform.startAgent(installedBinary(ctx), ctx.paths);
			await waitForAgent(ctx.paths, config.bridgePort, { timeoutMs: 60_000 });
		}
	} catch (error) {
		// Grok Bot still opens; its Settings section reports the missing agent.
		ctx.log.error(`login: ${errorMessage(error)}`);
		failed = true;
	}
	if (config.openAtLogin) {
		try {
			const { resolveApp } = await import("../app/resolve.ts");
			const app = await resolveApp(ctx, config.appPath);
			if (await ctx.platform.findRunningApp(app)) {
				ctx.log.info("login: Grok Bot is already running");
			} else {
				await ctx.platform.launchApp(app, { [RENDERER_URL_ENV]: url }, []);
				ctx.log.info(`login: opened Grok Bot ${app.version}`);
			}
		} catch (error) {
			ctx.log.error(`login: cannot open Grok Bot: ${errorMessage(error)}`);
			failed = true;
		}
	}
	return failed ? 1 : 0;
}
