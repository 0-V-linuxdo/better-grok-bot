import { chmod, copyFile, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import * as path from "node:path";
import { RENDERER_URL_ENV } from "../../sdk/index.ts";
import { readAppPackage } from "../app/package.ts";
import { errorMessage } from "../errors.ts";
import type { DataPaths } from "../paths.ts";
import { stopAgentProcess } from "./agent-control.ts";
import {
	type CommandRunner,
	type DetachedSpawner,
	failureText,
	pointCurrentSymlink,
	runCommand,
	spawnDetached,
	waitForExit,
} from "./common.ts";
import { type AppInstall, HookConflictError, type HookRecord, type PlatformAdapter, isOwnHookValue } from "./types.ts";

export const APP_BUNDLE_ID = "com.anysphere.sand";
export const AGENT_LABEL = "io.github.unravl.bettergrokbot.agent";
export const LOGIN_LABEL = "io.github.unravl.bettergrokbot.login";
export const HOOK_LABEL = "io.github.unravl.bettergrokbot.hook";
export const HELPER_LABEL = "io.github.unravl.bettergrokbot.helper";
export const WRAPPER_APP_NAME = "Better Grok Bot.app";
export const WRAPPER_BUNDLE_ID = "io.github.unravl.bettergrokbot.launcher";
const WRAPPER_HOOK_URL_FILE = "Contents/Resources/hook-url";

/** `~/Applications/Better Grok Bot.app`: Launch Services wrapper that `open --env`s only Grok Bot. */
export function wrapperAppPath(home: string): string {
	return path.join(home, "Applications", WRAPPER_APP_NAME);
}

function shSingleQuote(value: string): string {
	return `'${value.replaceAll("'", "'\\''")}'`;
}

/** Shell body of the wrapper executable: `open -na <Grok Bot.app> --env VITE_DEV_SERVER_URL=…`. */
export function wrapperLauncherScript(appRoot: string, url: string): string {
	return `#!/bin/sh\nexec /usr/bin/open -na ${shSingleQuote(appRoot)} --env ${shSingleQuote(`${RENDERER_URL_ENV}=${url}`)}\n`;
}

/** Path of the remount watcher executable inside the wrapper bundle. */
export function remountWatchPath(dest: string): string {
	return path.join(dest, "Contents", "MacOS", "remount-watch");
}

/** True when a hook LaunchAgent plist is the old session-wide `launchctl setenv` job. */
export function isLegacySetenvHookPlist(text: string): boolean {
	return text.includes("setenv") && text.includes(RENDERER_URL_ENV);
}

/** LaunchAgent that runs the remount watcher (not a session-wide setenv). */
export function hookWatcherPlist(wrapperPath: string, home: string): string {
	const log = path.join(home, "Library", "Logs", "BetterGrokBot", "hook.log");
	return plistXml({
		Label: HOOK_LABEL,
		ProgramArguments: [remountWatchPath(wrapperPath)],
		// Background is App-Napped / timer-coalesced (priority 4, "inefficient") and
		// can miss a several-second official launch. Interactive keeps the 0.5s loop awake.
		ProcessType: "Interactive",
		// Default launchd timers are coalesced; keep the 0.5s poll from being batched.
		LegacyTimers: true,
		EnvironmentVariables: {
			HOME: home,
			PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
		},
		RunAtLoad: true,
		KeepAlive: true,
		StandardOutPath: log,
		StandardErrorPath: log,
	});
}

/**
 * Long-running watcher: if official Grok Bot is running without this install's
 * renderer URL (Dock, Spotlight, Finder, or a Sparkle relaunch), quit it and
 * relaunch with `open --env` only. `BGB_REMOUNT_ONCE=1` runs a single tick (tests).
 */
export function wrapperRemountScript(): string {
	const envName = RENDERER_URL_ENV;
	return [
		"#!/bin/sh",
		"# Better Grok Bot remount watcher.",
		"# Dock / Spotlight / Finder / Sparkle start /Applications/Grok Bot.app without",
		"# the renderer URL. Quit that vanilla process and relaunch with --env so only",
		"# this process sees it. Never export a session-wide renderer URL.",
		"# Do not call /usr/bin/python3: on this machine it is an Xcode stub and can stall for tens of seconds.",
		"set -eu",
		"",
		"PS_CMD=\"${BGB_PS:-/bin/ps}\"",
		"OPEN_CMD=\"${BGB_OPEN:-/usr/bin/open}\"",
		"SLEEP_CMD=\"${BGB_SLEEP:-/bin/sleep}\"",
		"KILL_CMD=\"${BGB_KILL:-/bin/kill}\"",
		"INTERVAL=\"${BGB_REMOUNT_INTERVAL:-0.5}\"",
		"SETTLE=\"${BGB_REMOUNT_SETTLE:-1}\"",
		`ENV_NAME=${envName}`,
		"",
		"if [ \"${BGB_REMOUNT_ONCE:-}\" = \"1\" ]; then",
		"\tINTERVAL=\"${BGB_REMOUNT_INTERVAL:-0}\"",
		"\tSETTLE=\"${BGB_REMOUNT_SETTLE:-0}\"",
		"fi",
		"",
		"SELF_DIR=$(CDPATH= cd -- \"$(dirname -- \"$0\")\" && pwd)",
		"RES=$(CDPATH= cd -- \"$SELF_DIR/../Resources\" && pwd)",
		"URL_FILE=\"$RES/hook-url\"",
		"TARGET_FILE=\"$RES/target\"",
		"EXEC_FILE=\"$RES/executable\"",
		"LOCK_DIR=\"$RES/remount.lock\"",
		"PENDING=\"$RES/remount.pending\"",
		"HOOK_LOG=\"$HOME/Library/Logs/BetterGrokBot/hook.log\"",
		"",
		"log() {",
		"\tprintf '%s\\n' \"bgb-remount: $*\"",
		"\tif [ \"${BGB_REMOUNT_ONCE:-}\" != \"1\" ] && [ -d \"$(dirname \"$HOOK_LOG\")\" ]; then",
		"\t\tprintf '%s\\n' \"bgb-remount: $*\" >> \"$HOOK_LOG\"",
		"\tfi",
		"}",
		"",
		"read_config() {",
		"\tif [ ! -f \"$URL_FILE\" ] || [ ! -f \"$TARGET_FILE\" ]; then",
		"\t\treturn 1",
		"\tfi",
		"\tURL=$(tr -d '\\n' < \"$URL_FILE\")",
		"\tTARGET=$(tr -d '\\n' < \"$TARGET_FILE\")",
		"\tif [ -f \"$EXEC_FILE\" ]; then",
		"\t\tEXE=$(tr -d '\\n' < \"$EXEC_FILE\")",
		"\telse",
		"\t\tEXE=\"$TARGET/Contents/MacOS/Grok Bot\"",
		"\tfi",
		"\tif [ -z \"$URL\" ] || [ -z \"$TARGET\" ] || [ -z \"$EXE\" ]; then",
		"\t\treturn 1",
		"\tfi",
		"\treturn 0",
		"}",
		"",
		"main_pid() {",
		"\t\"$PS_CMD\" -axww -o pid=,args= 2>/dev/null | EXE=\"$EXE\" awk '",
		"\tBEGIN { exe = ENVIRON[\"EXE\"] }",
		"\t{",
		"\t\tline = $0",
		"\t\tsub(/^[[:space:]]+/, \"\", line)",
		"\t\tsp = index(line, \" \")",
		"\t\tif (sp == 0) { pid = line; args = \"\" } else { pid = substr(line, 1, sp - 1); args = substr(line, sp + 1) }",
		"\t\tif ((args == exe || index(args, exe \" \") == 1) && index(args, \" --type=\") == 0) {",
		"\t\t\tprint pid",
		"\t\t\texit",
		"\t\t}",
		"\t}'",
		"}",
		"",
		"env_value() {",
		"\tpid=$1",
		"\tcmd=$(\"$PS_CMD\" eww -p \"$pid\" -o command= 2>/dev/null || true)",
		"\tprintf '%s\\n' \"$cmd\" | tr ' ' '\\n' | ENV_NAME=\"$ENV_NAME\" awk '",
		"\t\tBEGIN { key = ENVIRON[\"ENV_NAME\"] }",
		"\t\tindex($0, key \"=\") == 1 { print substr($0, length(key) + 2); exit }",
		"\t'",
		"}",
		"",
		"is_alive() {",
		"\t\"$KILL_CMD\" -0 \"$1\" 2>/dev/null",
		"}",
		"",
		"wait_gone() {",
		"\tpid=$1",
		"\tn=0",
		"\twhile [ \"$n\" -lt 30 ]; do",
		"\t\tif ! is_alive \"$pid\"; then",
		"\t\t\treturn 0",
		"\t\tfi",
		"\t\t\"$SLEEP_CMD\" 0.1",
		"\t\tn=$((n + 1))",
		"\tdone",
		"\tif is_alive \"$pid\"; then",
		"\t\t\"$KILL_CMD\" -KILL \"$pid\" 2>/dev/null || true",
		"\t\t\"$SLEEP_CMD\" 0.2",
		"\tfi",
		"\tif is_alive \"$pid\"; then",
		"\t\treturn 1",
		"\tfi",
		"\treturn 0",
		"}",
		"",
		"release_lock() {",
		"\trmdir \"$LOCK_DIR\" 2>/dev/null || true",
		"}",
		"",
		"launch_hooked() {",
		"\tif ! read_config; then",
		"\t\treturn 1",
		"\tfi",
		"\tlog \"launching $TARGET with hook\"",
		"\t\"$OPEN_CMD\" -na \"$TARGET\" --env \"$ENV_NAME=$URL\"",
		"\trm -f \"$PENDING\"",
		"\t\"$SLEEP_CMD\" \"$SETTLE\"",
		"}",
		"",
		"remount_pid() {",
		"\tpid=$1",
		"\tif ! mkdir \"$LOCK_DIR\" 2>/dev/null; then",
		"\t\treturn 0",
		"\tfi",
		"\ttrap release_lock EXIT INT TERM",
		"\tprintf '%s\\n' \"$pid\" > \"$PENDING\"",
		"\tlog \"vanilla pid $pid; remounting\"",
		"\t\"$KILL_CMD\" -TERM \"$pid\" 2>/dev/null || true",
		"\tif ! wait_gone \"$pid\"; then",
		"\t\tlog \"pid $pid did not exit\"",
		"\t\trm -f \"$PENDING\"",
		"\t\trelease_lock",
		"\t\ttrap - EXIT INT TERM",
		"\t\treturn 1",
		"\tfi",
		"\tif ! launch_hooked; then",
		"\t\trelease_lock",
		"\t\ttrap - EXIT INT TERM",
		"\t\treturn 1",
		"\tfi",
		"\trelease_lock",
		"\ttrap - EXIT INT TERM",
		"\treturn 0",
		"}",
		"",
		"tick() {",
		"\tif ! read_config; then",
		"\t\treturn 2",
		"\tfi",
		"\tpid=$(main_pid || true)",
		"\tif [ -n \"$pid\" ]; then",
		"\t\tcurrent=$(env_value \"$pid\" || true)",
		"\t\tif [ \"$current\" = \"$URL\" ]; then",
		"\t\t\trm -f \"$PENDING\"",
		"\t\t\treturn 0",
		"\t\tfi",
		"\t\tif [ -n \"$current\" ]; then",
		"\t\t\tlog \"pid $pid has $ENV_NAME=$current; leaving it\"",
		"\t\t\treturn 0",
		"\t\tfi",
		"\t\tremount_pid \"$pid\"",
		"\t\treturn 0",
		"\tfi",
		"\tif [ -f \"$PENDING\" ]; then",
		"\t\tlog \"pending remount with no process; launching\"",
		"\t\tif ! mkdir \"$LOCK_DIR\" 2>/dev/null; then",
		"\t\t\treturn 0",
		"\t\tfi",
		"\t\ttrap release_lock EXIT INT TERM",
		"\t\tlaunch_hooked || true",
		"\t\trelease_lock",
		"\t\ttrap - EXIT INT TERM",
		"\tfi",
		"\treturn 0",
		"}",
		"",
		"if [ \"${BGB_REMOUNT_ONCE:-}\" = \"1\" ]; then",
		"\ttick",
		"\texit $?",
		"fi",
		"",
		"while true; do",
		"\tif ! tick; then",
		"\t\texit 0",
		"\tfi",
		"\tprintf '%s\\n' \"$(date +%s)\" > \"$RES/last-tick\"",
		"\t\"$SLEEP_CMD\" \"$INTERVAL\"",
		"done",
	].join("\n") + "\n";
}

/** `~/Library/LaunchAgents/<label>.plist`. */
export function launchAgentPath(home: string, label: string): string {
	return path.join(home, "Library", "LaunchAgents", `${label}.plist`);
}

export type PlistValue = string | boolean | readonly string[] | { readonly [key: string]: string };

function xmlEscape(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Serializes a flat launchd property list (strings, booleans, string arrays, string dictionaries). */
export function plistXml(dict: Readonly<Record<string, PlistValue>>): string {
	const body = Object.entries(dict).flatMap(([key, value]) => {
		const lines = [`\t<key>${xmlEscape(key)}</key>`];
		if (typeof value === "boolean") lines.push(value ? "\t<true/>" : "\t<false/>");
		else if (typeof value === "string") lines.push(`\t<string>${xmlEscape(value)}</string>`);
		else if (Array.isArray(value)) {
			lines.push("\t<array>", ...value.map((item: string) => `\t\t<string>${xmlEscape(item)}</string>`), "\t</array>");
		} else {
			lines.push("\t<dict>");
			for (const [k, v] of Object.entries(value)) {
				lines.push(`\t\t<key>${xmlEscape(k)}</key>`, `\t\t<string>${xmlEscape(v as string)}</string>`);
			}
			lines.push("\t</dict>");
		}
		return lines;
	});
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
		'<plist version="1.0">',
		"<dict>",
		...body,
		"</dict>",
		"</plist>",
		"",
	].join("\n");
}

/** The agent job: `bgb agent`, kept alive by launchd. */
export function agentPlist(binPath: string, paths: DataPaths): string {
	const log = path.join(paths.logs, "agent.stdout.log");
	return plistXml({
		Label: AGENT_LABEL,
		ProgramArguments: [binPath, "agent"],
		EnvironmentVariables: { BGB_DATA_DIR: paths.root },
		RunAtLoad: true,
		KeepAlive: true,
		ProcessType: "Background",
		StandardOutPath: log,
		StandardErrorPath: log,
	});
}

/** The login job: `bgb login`, once per login session. */
export function loginPlist(binPath: string, paths: DataPaths): string {
	const log = path.join(paths.logs, "login.log");
	return plistXml({
		Label: LOGIN_LABEL,
		ProgramArguments: [binPath, "login"],
		EnvironmentVariables: { BGB_DATA_DIR: paths.root },
		RunAtLoad: true,
		StandardOutPath: log,
		StandardErrorPath: log,
	});
}

/** `launchctl getenv VITE_DEV_SERVER_URL`, or `null` when unset. */
export async function sessionHookValue(run: CommandRunner): Promise<string | null> {
	const result = await run(["launchctl", "getenv", RENDERER_URL_ENV]);
	const value = result.stdout.trim();
	return result.code === 0 && value !== "" ? value : null;
}

/**
 * Unsets a session-wide `VITE_DEV_SERVER_URL` that this install (or grok-mods) owns.
 * Foreign values are left alone so setup can report a conflict.
 */
export async function clearOwnedSessionHook(run: CommandRunner, url: string): Promise<"cleared" | "absent" | "foreign"> {
	const current = await sessionHookValue(run);
	if (current === null) return "absent";
	if (!isOwnHookValue(current, url)) return "foreign";
	const result = await run(["launchctl", "unsetenv", RENDERER_URL_ENV]);
	if (result.code !== 0) throw new Error(`launchctl unsetenv failed: ${failureText(result)}`);
	return "cleared";
}

/** PID of the main process in a `ps -axww -o pid=,args=` listing; helper processes never match. */
export function parsePsMainPid(listing: string, executable: string): number | undefined {
	for (const line of listing.split("\n")) {
		const match = /^\s*(\d+) (.*)$/.exec(line);
		const args = match?.[2];
		if (args === undefined) continue;
		if ((args === executable || args.startsWith(`${executable} `)) && !args.includes(" --type=")) return Number(match?.[1]);
	}
	return undefined;
}

interface InfoPlist {
	CFBundleIdentifier?: string;
	CFBundleExecutable?: string;
}

export interface DarwinDeps {
	run?: CommandRunner;
	spawn?: DetachedSpawner;
	env?: Record<string, string | undefined>;
	home?: string;
	uid?: number;
	/** Bundles checked before Spotlight (default `/Applications` and `~/Applications` `Grok Bot.app`). */
	appLocations?: string[];
	/** Wait after the AppleScript quit (default 15 s) and after `kill -9` (5 s). */
	quitWaitMs?: number;
	killWaitMs?: number;
}

async function isDirectory(candidate: string): Promise<boolean> {
	return (await stat(candidate).catch(() => null))?.isDirectory() ?? false;
}

export function createDarwinAdapter(deps: DarwinDeps = {}): PlatformAdapter {
	const run = deps.run ?? runCommand;
	const spawn = deps.spawn ?? spawnDetached;
	const env = deps.env ?? process.env;
	const home = deps.home ?? homedir();
	const domain = `gui/${deps.uid ?? userInfo().uid}`;
	const agentPlistPath = launchAgentPath(home, AGENT_LABEL);
	const loginPlistPath = launchAgentPath(home, LOGIN_LABEL);
	const hookPlistPath = launchAgentPath(home, HOOK_LABEL);

	const launchctl = async (...args: string[]) => run(["launchctl", ...args]);
	const getenv = () => sessionHookValue(run);
	const wrapperPath = wrapperAppPath(home);

	const readWrapperUrl = async (dest: string): Promise<string | null> => {
		const text = await readFile(path.join(dest, WRAPPER_HOOK_URL_FILE), "utf8").catch(() => null);
		const value = text?.trim() ?? "";
		return value === "" ? null : value;
	};

	const copyBundleIcon = async (appRoot: string, destResources: string): Promise<boolean> => {
		const names = await readdir(path.join(appRoot, "Contents", "Resources")).catch(() => [] as string[]);
		const icns = names.find((name) => name.endsWith(".icns"));
		if (icns === undefined) return false;
		await copyFile(path.join(appRoot, "Contents", "Resources", icns), path.join(destResources, "icon.icns"));
		return true;
	};

	const writeWrapper = async (appRoot: string, url: string, executable: string): Promise<void> => {
		const macos = path.join(wrapperPath, "Contents", "MacOS");
		const resources = path.join(wrapperPath, "Contents", "Resources");
		await rm(wrapperPath, { recursive: true, force: true });
		await mkdir(macos, { recursive: true });
		await mkdir(resources, { recursive: true });
		const launcher = path.join(macos, "launcher");
		await writeFile(launcher, wrapperLauncherScript(appRoot, url));
		await chmod(launcher, 0o755);
		const watch = remountWatchPath(wrapperPath);
		await writeFile(watch, wrapperRemountScript());
		await chmod(watch, 0o755);
		await writeFile(path.join(wrapperPath, WRAPPER_HOOK_URL_FILE), `${url}\n`);
		await writeFile(path.join(resources, "target"), `${appRoot}\n`);
		await writeFile(path.join(resources, "executable"), `${executable}\n`);
		const icon = await copyBundleIcon(appRoot, resources);
		await writeFile(
			path.join(wrapperPath, "Contents", "Info.plist"),
			plistXml({
				CFBundleExecutable: "launcher",
				CFBundleIdentifier: WRAPPER_BUNDLE_ID,
				CFBundleName: "Better Grok Bot",
				CFBundleDisplayName: "Better Grok Bot",
				CFBundlePackageType: "APPL",
				CFBundleVersion: "1",
				CFBundleShortVersionString: "1",
				LSMinimumSystemVersion: "13.0",
				NSHighResolutionCapable: true,
				...(icon ? { CFBundleIconFile: "icon" } : {}),
			}),
		);
	};

	const readApp = async (appPath: string): Promise<AppInstall> => {
		const plistPath = path.join(appPath, "Contents", "Info.plist");
		const result = await run(["plutil", "-convert", "json", "-o", "-", plistPath]);
		if (result.code !== 0) throw new Error(`cannot read ${plistPath}: ${failureText(result)}`);
		const plist = JSON.parse(result.stdout) as InfoPlist;
		if (plist.CFBundleIdentifier !== APP_BUNDLE_ID) {
			throw new Error(`${appPath} has bundle id ${plist.CFBundleIdentifier ?? "(none)"}, expected ${APP_BUNDLE_ID}`);
		}
		if (plist.CFBundleExecutable === undefined) throw new Error(`${plistPath} lacks CFBundleExecutable`);
		const asarPath = path.join(appPath, "Contents", "Resources", "app.asar");
		return {
			kind: "mac-bundle",
			root: appPath,
			executable: path.join(appPath, "Contents", "MacOS", plist.CFBundleExecutable),
			asarPath,
			version: (await readAppPackage(asarPath)).version,
		};
	};

	return {
		id: "darwin",

		async locateApp(explicit) {
			if (explicit !== null) {
				const resolved = path.resolve(explicit);
				if (!(await isDirectory(resolved))) throw new Error(`${explicit}: no such app bundle`);
				return readApp(await realpath(resolved));
			}
			const standard = deps.appLocations ?? [path.join("/Applications", "Grok Bot.app"), path.join(home, "Applications", "Grok Bot.app")];
			for (const candidate of standard) {
				if (await isDirectory(candidate)) return readApp(await realpath(candidate));
			}
			const found = await run(["mdfind", `kMDItemCFBundleIdentifier == '${APP_BUNDLE_ID}'`]);
			const candidates = found.stdout.split("\n").filter((line) => line.endsWith(".app"));
			const failures: string[] = [];
			for (const candidate of candidates) {
				try {
					return await readApp(await realpath(candidate));
				} catch (error) {
					failures.push(errorMessage(error));
				}
			}
			const detail = failures.length > 0 ? `; Spotlight results were unusable: ${failures.join("; ")}` : "";
			throw new Error(`Grok Bot not found in /Applications, ~/Applications or Spotlight${detail}`);
		},

		async findRunningApp(app) {
			const result = await run(["ps", "-axww", "-o", "pid=,args="]);
			if (result.code !== 0) throw new Error(`ps failed: ${failureText(result)}`);
			const pid = parsePsMainPid(result.stdout, app.executable);
			return pid === undefined ? undefined : { pid };
		},

		async quitApp(pid, opts) {
			await run(["osascript", "-e", `tell application id "${APP_BUNDLE_ID}" to quit`]);
			if (await waitForExit(pid, deps.quitWaitMs ?? 15_000)) return true;
			if (!opts.force) return false;
			await run(["kill", "-9", String(pid)]);
			return waitForExit(pid, deps.killWaitMs ?? 5_000);
		},

		async launchApp(app, appEnv, args) {
			const envArgs = Object.entries(appEnv).flatMap(([key, value]) => ["--env", `${key}=${value}`]);
			const passthrough = args.length > 0 ? ["--args", ...args] : [];
			const result = await run(["open", "-a", app.root, ...envArgs, ...passthrough]);
			if (result.code !== 0) throw new Error(`open failed: ${failureText(result)}`);
		},

		async hookInstall(url, app) {
			const current = await getenv();
			if (current !== null && !isOwnHookValue(current, url)) throw new HookConflictError(current);
			await clearOwnedSessionHook(run, url);
			// Stop a running watcher before rewriting the wrapper bundle it lives in.
			await launchctl("bootout", `${domain}/${HOOK_LABEL}`);
			await writeWrapper(app.root, url, app.executable);
			await mkdir(path.dirname(hookPlistPath), { recursive: true });
			await mkdir(path.join(home, "Library", "Logs", "BetterGrokBot"), { recursive: true });
			await writeFile(hookPlistPath, hookWatcherPlist(wrapperPath, home));
			const hookResult = await launchctl("bootstrap", domain, hookPlistPath);
			if (hookResult.code !== 0) throw new Error(`launchctl bootstrap ${HOOK_LABEL} failed: ${failureText(hookResult)}`);
			return { kind: "wrapper-app", value: url, path: wrapperPath };
		},

		async hookRemove(record: HookRecord) {
			if (record.kind === "launchctl") {
				if ((await getenv()) !== record.value) return "not-owned";
				const result = await launchctl("unsetenv", RENDERER_URL_ENV);
				if (result.code !== 0) throw new Error(`launchctl unsetenv failed: ${failureText(result)}`);
				return "removed";
			}
			if (record.kind !== "wrapper-app") return "not-owned";
			if ((await readWrapperUrl(record.path)) !== record.value) return "not-owned";
			await launchctl("bootout", `${domain}/${HOOK_LABEL}`);
			await rm(hookPlistPath, { force: true });
			await rm(record.path, { recursive: true, force: true });
			await clearOwnedSessionHook(run, record.value);
			return "removed";
		},

		async hookStatus(url) {
			const current = await getenv();
			if (current !== null && !isOwnHookValue(current, url)) return { state: "conflict", value: current };
			const written = await readWrapperUrl(wrapperPath);
			if (written === url) {
				const watch = remountWatchPath(wrapperPath);
				const plist = await readFile(hookPlistPath, "utf8").catch(() => null);
				if (plist !== null && plist.includes(watch) && (await Bun.file(watch).exists())) return { state: "active" };
				return { state: "absent" };
			}
			if (written !== null && !isOwnHookValue(written, url)) return { state: "conflict", value: written };
			return { state: "absent" };
		},

		async autostartInstall(binPath, paths) {
			await mkdir(path.dirname(agentPlistPath), { recursive: true });
			await mkdir(paths.logs, { recursive: true });
			await writeFile(agentPlistPath, agentPlist(binPath, paths));
			// launchd loads the login job at the next login; loading it now would run `bgb login` during setup.
			await writeFile(loginPlistPath, loginPlist(binPath, paths));
			// Drop only the old session-wide setenv job. The remount watcher is owned by hookInstall.
			const hookText = await readFile(hookPlistPath, "utf8").catch(() => null);
			if (hookText !== null && isLegacySetenvHookPlist(hookText)) {
				await launchctl("bootout", `${domain}/${HOOK_LABEL}`);
				await rm(hookPlistPath, { force: true });
			}
			await launchctl("bootout", `${domain}/${AGENT_LABEL}`);
			const result = await launchctl("bootstrap", domain, agentPlistPath);
			if (result.code !== 0) throw new Error(`launchctl bootstrap ${AGENT_LABEL} failed: ${failureText(result)}`);
		},

		async autostartRemove() {
			await launchctl("bootout", `${domain}/${AGENT_LABEL}`);
			await launchctl("bootout", `${domain}/${LOGIN_LABEL}`);
			const hookText = await readFile(hookPlistPath, "utf8").catch(() => null);
			if (hookText !== null && isLegacySetenvHookPlist(hookText)) {
				await launchctl("bootout", `${domain}/${HOOK_LABEL}`);
				await rm(hookPlistPath, { force: true });
			}
			await rm(agentPlistPath, { force: true });
			await rm(loginPlistPath, { force: true });
		},

		async startAgent(binPath, paths) {
			if (await Bun.file(agentPlistPath).exists()) {
				// Fails with "already loaded" when the job is loaded; kickstart starts it either way.
				await launchctl("bootstrap", domain, agentPlistPath);
				const result = await launchctl("kickstart", "-k", `${domain}/${AGENT_LABEL}`);
				if (result.code !== 0) throw new Error(`launchctl kickstart failed: ${failureText(result)}`);
				return;
			}
			spawn([binPath, "agent"], { env: { ...env, BGB_DATA_DIR: paths.root } });
		},

		async stopAgent(paths) {
			await stopAgentProcess(paths, {
				requestStop: async () => {
					// Without bootout, KeepAlive would restart the agent right away.
					if (!(await Bun.file(agentPlistPath).exists())) return false;
					await launchctl("bootout", `${domain}/${AGENT_LABEL}`);
					return true;
				},
			});
		},

		pointCurrent: pointCurrentSymlink,

		async notify(title, body) {
			try {
				await run([
					"osascript",
					"-e",
					"on run argv",
					"-e",
					"display notification (item 2 of argv) with title (item 1 of argv)",
					"-e",
					"end run",
					title,
					body,
				]);
			} catch {
				// Best effort.
			}
		},

		async openPath(target) {
			const result = await run(["open", target]);
			if (result.code !== 0) throw new Error(`open ${target} failed: ${failureText(result)}`);
		},

		binName: () => "bgb",
	};
}

export const adapter: PlatformAdapter = createDarwinAdapter();
