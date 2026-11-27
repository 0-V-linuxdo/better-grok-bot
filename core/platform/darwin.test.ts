import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { dataPaths, rendererUrl } from "../paths.ts";
import { makeFixtureAsar } from "../test/fixtures.ts";
import type { CommandResult, CommandRunner } from "./common.ts";
import {
	AGENT_LABEL,
	HOOK_LABEL,
	LOGIN_LABEL,
	WRAPPER_BUNDLE_ID,
	agentPlist,
	clearOwnedSessionHook,
	createDarwinAdapter,
	hookWatcherPlist,
	isLegacySetenvHookPlist,
	launchAgentPath,
	loginPlist,
	parsePsMainPid,
	plistXml,
	remountWatchPath,
	wrapperAppPath,
	wrapperLauncherScript,
	wrapperRemountScript,
} from "./darwin.ts";
import { type AppInstall, HookConflictError } from "./types.ts";

let tmp: string;
let calls: string[][];
let spawned: { argv: string[]; env: Record<string, string | undefined> }[];
let launchdEnv: string | null;

const ok = (stdout = ""): CommandResult => ({ code: 0, stdout, stderr: "" });

/** A fake `launchctl` with one GUI-domain variable; every other command succeeds silently. */
const run: CommandRunner = async (argv) => {
	calls.push(argv);
	if (argv[0] === "launchctl" && argv[1] === "getenv") return launchdEnv === null ? { code: 1, stdout: "", stderr: "" } : ok(`${launchdEnv}\n`);
	if (argv[0] === "launchctl" && argv[1] === "setenv") launchdEnv = argv[3] ?? null;
	if (argv[0] === "launchctl" && argv[1] === "unsetenv") launchdEnv = null;
	return ok();
};

beforeEach(async () => {
	tmp = await realpath(await mkdtemp(path.join(tmpdir(), "bgb-darwin-")));
	calls = [];
	spawned = [];
	launchdEnv = null;
});
afterEach(async () => {
	await rm(tmp, { recursive: true, force: true });
});

function adapter(overrides: { run?: CommandRunner; appLocations?: string[] } = {}) {
	return createDarwinAdapter({
		run: overrides.run ?? run,
		spawn: (argv, opts) => spawned.push({ argv, env: opts.env }),
		env: { PATH: "/usr/bin" },
		home: path.join(tmp, "home"),
		uid: 501,
		appLocations: overrides.appLocations,
	});
}

const paths = dataPaths("/Users/u/Library/Application Support/BetterGrokBot");
const URL = rendererUrl(paths);
const APP: AppInstall = {
	kind: "mac-bundle",
	root: "/Applications/Grok Bot.app",
	executable: "/Applications/Grok Bot.app/Contents/MacOS/Grok Bot",
	asarPath: "/Applications/Grok Bot.app/Contents/Resources/app.asar",
	version: "0.68.1",
};

describe("hook (wrapper app)", () => {
	test("installs a Grok-Bot-only wrapper, unsets a leftover session env, removes only our wrapper", async () => {
		launchdEnv = URL;
		const darwin = adapter();
		const home = path.join(tmp, "home");
		const dest = wrapperAppPath(home);
		expect(await darwin.hookStatus(URL, APP)).toEqual({ state: "absent" });
		const record = await darwin.hookInstall(URL, APP, null);
		expect(record).toEqual({ kind: "wrapper-app", value: URL, path: dest });
		expect(launchdEnv).toBeNull();
		expect(calls.some((argv) => argv[1] === "setenv")).toBe(false);
		expect(await readFile(path.join(dest, "Contents/Resources/hook-url"), "utf8")).toBe(`${URL}\n`);
		expect(await readFile(path.join(dest, "Contents/Resources/executable"), "utf8")).toBe(`${APP.executable}\n`);
		expect(await readFile(path.join(dest, "Contents/MacOS/launcher"), "utf8")).toBe(wrapperLauncherScript(APP.root, URL));
		expect(await readFile(remountWatchPath(dest), "utf8")).toBe(wrapperRemountScript());
		const hookPlist = launchAgentPath(home, HOOK_LABEL);
		expect(await readFile(hookPlist, "utf8")).toBe(hookWatcherPlist(dest, home));
		expect(calls).toContainEqual(["launchctl", "bootout", `gui/501/${HOOK_LABEL}`]);
		expect(calls).toContainEqual(["launchctl", "bootstrap", "gui/501", hookPlist]);
		expect(await darwin.hookStatus(URL, APP)).toEqual({ state: "active" });
		expect(await darwin.hookRemove(record)).toBe("removed");
		expect(await Bun.file(dest).exists()).toBe(false);
		expect(await Bun.file(hookPlist).exists()).toBe(false);
	});

	test("a foreign session value is a conflict and is never overwritten", async () => {
		launchdEnv = "http://localhost:5173/";
		const darwin = adapter();
		expect(await darwin.hookStatus(URL, APP)).toEqual({ state: "conflict", value: "http://localhost:5173/" });
		await expect(darwin.hookInstall(URL, APP, null)).rejects.toBeInstanceOf(HookConflictError);
		expect(calls.some((argv) => argv[1] === "setenv")).toBe(false);
		expect(calls.some((argv) => argv[1] === "unsetenv")).toBe(false);
		expect(await darwin.hookRemove({ kind: "launchctl", value: URL })).toBe("not-owned");
		expect(launchdEnv).toBe("http://localhost:5173/");
	});

	test("a grok-mods session value is cleared and replaced by the wrapper", async () => {
		launchdEnv = "file:///Users/u/Library/Application%20Support/GrokMods/current/renderer/index.html";
		const darwin = adapter();
		expect(await darwin.hookStatus(URL, APP)).toEqual({ state: "absent" });
		await darwin.hookInstall(URL, APP, null);
		expect(launchdEnv).toBeNull();
		expect(await darwin.hookStatus(URL, APP)).toEqual({ state: "active" });
	});

	test("an old launchctl record still unsets only our session value", async () => {
		launchdEnv = URL;
		const darwin = adapter();
		expect(await darwin.hookRemove({ kind: "launchctl", value: URL })).toBe("removed");
		expect(launchdEnv).toBeNull();
	});
});

test("wrapperLauncherScript quotes the app path and URL", () => {
	const script = wrapperLauncherScript("/Applications/Grok Bot.app", "file:///tmp/a'b?bgb");
	expect(script.startsWith("#!/bin/sh\n")).toBe(true);
	expect(script).toContain("open -na '/Applications/Grok Bot.app'");
	expect(script).toContain(`VITE_DEV_SERVER_URL=file:///tmp/a'\\''b?bgb`);
	expect(script).not.toContain("launchctl");
});

test("wrapperRemountScript never setenv's and remounts only a vanilla official process", async () => {
	const script = wrapperRemountScript();
	expect(script.startsWith("#!/bin/sh\n")).toBe(true);
	expect(script).toContain('"$OPEN_CMD" -na "$TARGET" --env');
	expect(script).toContain("VITE_DEV_SERVER_URL");
	expect(script).toContain("remount.pending");
	expect(script).not.toContain("setenv");
	expect(script).not.toContain("launchctl");
	expect(isLegacySetenvHookPlist(`ProgramArguments setenv ${"VITE_DEV_SERVER_URL"}`)).toBe(true);
	expect(isLegacySetenvHookPlist(hookWatcherPlist("/tmp/Better Grok Bot.app", "/tmp/home"))).toBe(false);
	const hookPlist = hookWatcherPlist("/tmp/Better Grok Bot.app", "/tmp/home");
	expect(hookPlist).toContain("<string>Interactive</string>");
	expect(hookPlist).toContain("<key>LegacyTimers</key>\n\t<true/>");
	expect(hookPlist).toContain("<key>HOME</key>");
	expect(hookPlist).not.toContain("<string>Background</string>");


	const wrap = path.join(tmp, "Better Grok Bot.app");
	const macos = path.join(wrap, "Contents", "MacOS");
	const res = path.join(wrap, "Contents", "Resources");
	const bin = path.join(tmp, "bin");
	await mkdir(macos, { recursive: true });
	await mkdir(res, { recursive: true });
	await mkdir(bin, { recursive: true });
	await writeFile(path.join(res, "hook-url"), `${URL}\n`);
	await writeFile(path.join(res, "target"), `${APP.root}\n`);
	await writeFile(path.join(res, "executable"), `${APP.executable}\n`);
	const watch = remountWatchPath(wrap);
	await writeFile(watch, script);
	await chmod(watch, 0o755);

	const stateFile = path.join(tmp, "proc-state");
	const openLog = path.join(tmp, "open.log");
	const killLog = path.join(tmp, "kill.log");
	await writeFile(path.join(bin, "ps"), `#!/bin/sh
read state < "$BGB_TEST_STATE"
if [ "$1" = "eww" ]; then
	if [ "$state" = "hooked" ]; then
		printf '%s\n' "${APP.executable} OSLogRateLimit=64 VITE_DEV_SERVER_URL=${URL} USER=u"
	else
		printf '%s\n' "${APP.executable} OSLogRateLimit=64 USER=u"
	fi
	exit 0
fi
if [ "$state" = "dead" ]; then exit 0; fi
printf ' 4242 %s\n' "${APP.executable}"
`)
	await writeFile(path.join(bin, "kill"), `#!/bin/sh
echo "$*" >> "$BGB_TEST_KILL"
if [ "$1" = "-0" ]; then
	read state < "$BGB_TEST_STATE"
	if [ "$state" = "dead" ]; then exit 1; fi
	exit 0
fi
if [ "$1" = "-TERM" ] || [ "$1" = "-KILL" ]; then
	printf 'dead\n' > "$BGB_TEST_STATE"
fi
exit 0
`)
	await writeFile(path.join(bin, "open"), `#!/bin/sh
echo "$*" >> "$BGB_TEST_OPEN"
printf 'hooked\n' > "$BGB_TEST_STATE"
exit 0
`)
	await writeFile(path.join(bin, "sleep"), "#!/bin/sh\nexit 0\n")
	for (const name of ["ps", "kill", "open", "sleep"]) await chmod(path.join(bin, name), 0o755);

	const env = {
		BGB_PS: path.join(bin, "ps"),
		BGB_OPEN: path.join(bin, "open"),
		BGB_SLEEP: path.join(bin, "sleep"),
		BGB_KILL: path.join(bin, "kill"),
		BGB_REMOUNT_ONCE: "1",
		BGB_REMOUNT_SETTLE: "0",
		BGB_TEST_STATE: stateFile,
		BGB_TEST_OPEN: openLog,
		BGB_TEST_KILL: killLog,
	};

	await writeFile(stateFile, "vanilla\n");
	const vanilla = Bun.spawn([watch], { env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
	expect(await vanilla.exited).toBe(0);
	expect((await Bun.file(openLog).text()).trim()).toBe(`-na ${APP.root} --env VITE_DEV_SERVER_URL=${URL}`);
	expect(await Bun.file(stateFile).text()).toBe("hooked\n");
	expect(await Bun.file(killLog).text()).toContain("-TERM 4242");

	await rm(openLog, { force: true });
	await rm(killLog, { force: true });
	const hooked = Bun.spawn([watch], { env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
	expect(await hooked.exited).toBe(0);
	expect(await Bun.file(openLog).exists()).toBe(false);
	expect(await Bun.file(killLog).exists()).toBe(false);

	await writeFile(stateFile, "dead\n");
	await writeFile(path.join(res, "remount.pending"), "4242\n");
	const pending = Bun.spawn([watch], { env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
	expect(await pending.exited).toBe(0);
	expect((await Bun.file(openLog).text()).trim()).toBe(`-na ${APP.root} --env VITE_DEV_SERVER_URL=${URL}`);
	expect(await Bun.file(path.join(res, "remount.pending")).exists()).toBe(false);
}, 15_000);
test("clearOwnedSessionHook unsets ours and leaves a foreign value", async () => {
	launchdEnv = URL;
	expect(await clearOwnedSessionHook(run, URL)).toBe("cleared");
	expect(launchdEnv).toBeNull();
	launchdEnv = "http://localhost:5173/";
	expect(await clearOwnedSessionHook(run, URL)).toBe("foreign");
	expect(launchdEnv).toBe("http://localhost:5173/");
	launchdEnv = null;
	expect(await clearOwnedSessionHook(run, URL)).toBe("absent");
});

test("parsePsMainPid ignores helpers and other apps", () => {
	const exe = "/Applications/Grok Bot.app/Contents/MacOS/Grok Bot";
	const listing = [
		"  101 /sbin/launchd",
		`  202 /Applications/Grok Bot.app/Contents/Frameworks/Grok Bot Helper (Renderer).app/Contents/MacOS/Grok Bot Helper (Renderer) --type=renderer`,
		`  303 ${exe} --type=gpu-process`,
		`  404 ${exe} --remote-debugging-port=9333`,
		`  505 ${exe}`,
	].join("\n");
	expect(parsePsMainPid(listing, exe)).toBe(404);
	expect(parsePsMainPid("  1 /sbin/launchd\n", exe)).toBeUndefined();
});

describe("plists", () => {
	test("agent and login plists carry the data dir and the right arguments", () => {
		const bin = path.join(paths.bin, "bgb");
		const agent = agentPlist(bin, paths);
		expect(agent).toContain(`<key>Label</key>\n\t<string>${AGENT_LABEL}</string>`);
		expect(agent).toContain(`<key>ProgramArguments</key>\n\t<array>\n\t\t<string>${bin}</string>\n\t\t<string>agent</string>\n\t</array>`);
		expect(agent).toContain(`<key>EnvironmentVariables</key>\n\t<dict>\n\t\t<key>BGB_DATA_DIR</key>\n\t\t<string>${paths.root}</string>\n\t</dict>`);
		expect(agent).toContain("<key>KeepAlive</key>\n\t<true/>");
		expect(agent).toContain("<key>ProcessType</key>\n\t<string>Background</string>");
		expect(agent).toContain(`<string>${path.join(paths.logs, "agent.stdout.log")}</string>`);
		const login = loginPlist(bin, paths);
		expect(login).toContain(`<string>${LOGIN_LABEL}</string>`);
		expect(login).toContain("<string>login</string>");
		expect(login).toContain("<key>RunAtLoad</key>\n	<true/>");
		expect(login).not.toContain("KeepAlive");
		expect(login).not.toContain("setenv");
		expect(WRAPPER_BUNDLE_ID).toContain("bettergrokbot.launcher");
	});

	test("values are XML-escaped", () => {
		expect(plistXml({ A: "a & <b>" })).toContain("<string>a &amp; &lt;b&gt;</string>");
	});

	test.skipIf(process.platform !== "darwin")("plutil accepts the generated plist", async () => {
		const file = path.join(tmp, "agent.plist");
		await writeFile(file, agentPlist("/x/b&b/bgb", dataPaths("/x/b&b")));
		const proc = Bun.spawn(["plutil", "-convert", "json", "-o", "-", file], { stdout: "pipe" });
		const json = JSON.parse(await new Response(proc.stdout).text()) as Record<string, unknown>;
		expect(json.ProgramArguments).toEqual(["/x/b&b/bgb", "agent"]);
		expect(json.EnvironmentVariables).toEqual({ BGB_DATA_DIR: "/x/b&b" });
		expect(json.KeepAlive).toBe(true);
	});
});

describe("autostart and agent", () => {
	test("autostartInstall writes agent and login plists, drops the old setenv job, loads agent", async () => {
		const darwin = adapter();
		const data = dataPaths(path.join(tmp, "data"));
		const home = path.join(tmp, "home");
		await mkdir(path.dirname(launchAgentPath(home, HOOK_LABEL)), { recursive: true });
		await writeFile(launchAgentPath(home, HOOK_LABEL), "stale setenv VITE_DEV_SERVER_URL job\n");
		await darwin.autostartInstall(path.join(data.bin, "bgb"), data);
		expect(await readFile(launchAgentPath(home, AGENT_LABEL), "utf8")).toBe(agentPlist(path.join(data.bin, "bgb"), data));
		expect(await readFile(launchAgentPath(home, LOGIN_LABEL), "utf8")).toBe(loginPlist(path.join(data.bin, "bgb"), data));
		expect(await Bun.file(launchAgentPath(home, HOOK_LABEL)).exists()).toBe(false);
		expect(calls).toEqual([
			["launchctl", "bootout", `gui/501/${HOOK_LABEL}`],
			["launchctl", "bootout", `gui/501/${AGENT_LABEL}`],
			["launchctl", "bootstrap", "gui/501", launchAgentPath(home, AGENT_LABEL)],
		]);
		await darwin.autostartRemove();
		expect(await Bun.file(launchAgentPath(home, AGENT_LABEL)).exists()).toBe(false);
		expect(await Bun.file(launchAgentPath(home, LOGIN_LABEL)).exists()).toBe(false);
		expect(calls).toContainEqual(["launchctl", "bootout", `gui/501/${LOGIN_LABEL}`]);
		// hook already dropped during install; autostartRemove must not require another bootout
		expect(await Bun.file(launchAgentPath(home, HOOK_LABEL)).exists()).toBe(false);
	});

	test("autostart leaves a remount watcher hook in place", async () => {
		const darwin = adapter();
		const data = dataPaths(path.join(tmp, "data"));
		const home = path.join(tmp, "home");
		const dest = wrapperAppPath(home);
		const hookPlist = launchAgentPath(home, HOOK_LABEL);
		const watcher = hookWatcherPlist(dest, home);
		await mkdir(path.dirname(hookPlist), { recursive: true });
		await writeFile(hookPlist, watcher);
		await darwin.autostartInstall(path.join(data.bin, "bgb"), data);
		expect(await readFile(hookPlist, "utf8")).toBe(watcher);
		expect(calls.some((argv) => argv[1] === "bootout" && argv[2]?.endsWith(HOOK_LABEL))).toBe(false);
		calls.length = 0;
		await darwin.autostartRemove();
		expect(await readFile(hookPlist, "utf8")).toBe(watcher);
		expect(calls.some((argv) => argv[1] === "bootout" && argv[2]?.endsWith(HOOK_LABEL))).toBe(false);
		expect(calls).toContainEqual(["launchctl", "bootout", `gui/501/${AGENT_LABEL}`]);
		expect(calls).toContainEqual(["launchctl", "bootout", `gui/501/${LOGIN_LABEL}`]);
	});

	test("startAgent spawns detached with BGB_DATA_DIR without a plist, kickstarts with one", async () => {
		const darwin = adapter();
		const data = dataPaths(path.join(tmp, "data"));
		await darwin.startAgent("/bin/bgb", data);
		expect(spawned).toEqual([{ argv: ["/bin/bgb", "agent"], env: { PATH: "/usr/bin", BGB_DATA_DIR: data.root } }]);
		expect(calls).toEqual([]);
		const plist = launchAgentPath(path.join(tmp, "home"), AGENT_LABEL);
		await mkdir(path.dirname(plist), { recursive: true });
		await writeFile(plist, agentPlist("/bin/bgb", data));
		await darwin.startAgent("/bin/bgb", data);
		expect(spawned.length).toBe(1);
		expect(calls).toEqual([
			["launchctl", "bootstrap", "gui/501", plist],
			["launchctl", "kickstart", "-k", `gui/501/${AGENT_LABEL}`],
		]);
	});
});

test("locateApp reads an explicit bundle", async () => {
	const bundle = path.join(tmp, "Grok Bot.app");
	const asarPath = path.join(bundle, "Contents", "Resources", "app.asar");
	await makeFixtureAsar(path.dirname(asarPath), { version: "0.68.1", renderer: { "index.html": "" }, asarPath });
	const plistJson = JSON.stringify({ CFBundleIdentifier: "com.anysphere.sand", CFBundleExecutable: "Grok Bot" });
	const darwin = adapter({
		run: async (argv) => (argv[0] === "plutil" && argv[5] === path.join(bundle, "Contents", "Info.plist") ? ok(plistJson) : ok()),
	});
	expect(await darwin.locateApp(bundle)).toEqual({
		kind: "mac-bundle",
		root: bundle,
		executable: path.join(bundle, "Contents", "MacOS", "Grok Bot"),
		asarPath,
		version: "0.68.1",
	});
	const wrongId = adapter({ run: async () => ok(JSON.stringify({ CFBundleIdentifier: "com.other", CFBundleExecutable: "x" })) });
	await expect(wrongId.locateApp(bundle)).rejects.toThrow("expected com.anysphere.sand");
	await expect(darwin.locateApp(path.join(tmp, "missing.app"))).rejects.toThrow("no such app bundle");
});

test("launchApp passes the env and app args to open", async () => {
	await adapter().launchApp(APP, { VITE_DEV_SERVER_URL: URL }, ["--remote-debugging-port=9333"]);
	expect(calls).toEqual([
		["open", "-a", APP.root, "--env", `VITE_DEV_SERVER_URL=${URL}`, "--args", "--remote-debugging-port=9333"],
	]);
});

test("notify never throws", async () => {
	const darwin = adapter({
		run: async () => {
			throw new Error("boom");
		},
	});
	await expect(darwin.notify("t", "b")).resolves.toBeUndefined();
});

test("locateApp falls through unusable Spotlight results", async () => {
	const stale = path.join(tmp, "Stale.app");
	const other = path.join(tmp, "Other.app");
	const bundle = path.join(tmp, "Grok Bot.app");
	const asarPath = path.join(bundle, "Contents", "Resources", "app.asar");
	await mkdir(other);
	await makeFixtureAsar(path.dirname(asarPath), { version: "0.68.1", renderer: { "index.html": "" }, asarPath });
	const plist = (appPath: string) => path.join(appPath, "Contents", "Info.plist");
	const darwin = adapter({
		appLocations: [],
		run: async (argv) => {
			if (argv[0] === "mdfind") return ok(`${stale}\n${other}\n${bundle}\n`);
			if (argv[0] === "plutil" && argv[5] === plist(other)) return ok(JSON.stringify({ CFBundleIdentifier: "com.other", CFBundleExecutable: "x" }));
			if (argv[0] === "plutil" && argv[5] === plist(bundle)) return ok(JSON.stringify({ CFBundleIdentifier: "com.anysphere.sand", CFBundleExecutable: "Grok Bot" }));
			return ok();
		},
	});
	expect((await darwin.locateApp(null)).root).toBe(bundle);

	const none = adapter({
		appLocations: [],
		run: async (argv) => (argv[0] === "mdfind" ? ok(`${stale}\n${other}\n`) : ok(JSON.stringify({ CFBundleIdentifier: "com.other", CFBundleExecutable: "x" }))),
	});
	await expect(none.locateApp(null)).rejects.toThrow(/Spotlight results were unusable: .*Stale\.app.*; .*expected com\.anysphere\.sand/);
});
