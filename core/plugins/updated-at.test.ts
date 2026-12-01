import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import {
	isBulkImportSubject,
	isSkippedUpdateSubject,
	isVendoredShippedCopy,
	newestPluginSourceMtime,
	resolvePluginUpdatedAt,
	sourceDirForPackage,
	type GitLogLine,
} from "./updated-at.ts";

const dirs: string[] = [];

afterEach(async () => {
	await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(prefix: string): Promise<string> {
	const dir = await mkdtemp(path.join(tmpdir(), prefix));
	dirs.push(dir);
	return dir;
}

function log(lines: GitLogLine[]): (sourceDir: string) => GitLogLine[] {
	return () => lines;
}

test("skips chore-like subjects and strips a [scope] prefix the way Void++ does", () => {
	expect(isSkippedUpdateSubject("chore: bump")).toBe(true);
	expect(isSkippedUpdateSubject("docs: readme")).toBe(true);
	expect(isSkippedUpdateSubject("test: cover")).toBe(true);
	expect(isSkippedUpdateSubject("build: embed")).toBe(true);
	expect(isSkippedUpdateSubject("[plugins] chore: tidy")).toBe(true);
	expect(isSkippedUpdateSubject("fix: retarget patches")).toBe(false);
	expect(isBulkImportSubject("Initial commit: Void++ features as Better Grok Bot plugins")).toBe(true);
	expect(isBulkImportSubject("feat: auto-mount Void++ plugins and ship the author's enable/disable defaults")).toBe(true);
	expect(isBulkImportSubject("fix: one plugin")).toBe(false);
});

test("explicit updatedAt wins over git, mtime, baked, and installedAt", () => {
	expect(
		resolvePluginUpdatedAt(
			{ explicit: 100, sourceDir: "/nope", bakedUpdatedAt: 200, installedAt: "2026-11-29T00:00:00.000Z" },
			{ gitLog: log([{ at: 300, subject: "fix: later" }]), newestSourceMtime: () => 400 },
		),
	).toBe(100);
	expect(resolvePluginUpdatedAt({ explicit: Number.NaN, bakedUpdatedAt: 200 })).toBe(200);
});

test("git log skips chore subjects and uses the newest remaining commit", () => {
	const at = resolvePluginUpdatedAt(
		{ sourceDir: "/plugin" },
		{
			gitLog: log([
				{ at: 3, subject: "chore: format" },
				{ at: 2, subject: "fix: real change" },
				{ at: 1, subject: "Initial commit" },
			]),
			newestSourceMtime: () => 99,
		},
	);
	expect(at).toBe(2);
});

test("a lone bulk-import commit is ignored and mtime is used instead", () => {
	expect(
		resolvePluginUpdatedAt(
			{ sourceDir: "/plugin" },
			{
				gitLog: log([{ at: 1, subject: "Initial commit: imported every plugin", hash: "abc" }]),
				newestSourceMtime: () => 50,
			},
		),
	).toBe(50);
	expect(
		resolvePluginUpdatedAt(
			{ sourceDir: "/plugin" },
			{
				gitLog: log([{ at: 1, subject: "feat: update one plugin", hash: "abc", bulkImport: true }]),
				newestSourceMtime: () => 50,
			},
		),
	).toBe(50);
});

test("a later per-plugin commit wins even when an older bulk-import exists", () => {
	expect(
		resolvePluginUpdatedAt(
			{ sourceDir: "/plugin" },
			{
				gitLog: log([
					{ at: 20, subject: "fix: just this plugin" },
					{ at: 1, subject: "Initial commit", hash: "abc", bulkImport: true },
				]),
				newestSourceMtime: () => 99,
			},
		),
	).toBe(20);
});

test("mtime then installedAt when git yields no usable date; vendored copies are not walked", async () => {
	const root = await tempDir("bgb-updated-at-");
	const source = path.join(root, "plugins", "demo");
	await mkdir(source, { recursive: true });
	const file = path.join(source, "plugin.ts");
	await writeFile(file, "export default {};\n");
	await writeFile(path.join(source, "plugin.test.ts"), "test.skip");
	await utimes(file, 1_000, 1_700);
	const testFile = path.join(source, "plugin.test.ts");
	await utimes(testFile, 9_000, 9_000);
	const mtime = newestPluginSourceMtime(source);
	expect(mtime).toBeGreaterThanOrEqual(1_700_000);
	expect(mtime).toBeLessThan(9_000_000);

	expect(
		resolvePluginUpdatedAt(
			{ sourceDir: source, installedAt: "2026-11-28T00:00:00.000Z" },
			{ gitLog: () => [] },
		),
	).toBe(mtime);

	expect(resolvePluginUpdatedAt({ installedAt: "2026-11-28T15:16:29.177Z" })).toBe(Date.parse("2026-11-28T15:16:29.177Z"));
	expect(resolvePluginUpdatedAt({ installedAt: "not-a-date", bakedUpdatedAt: 7 })).toBe(7);
	expect(resolvePluginUpdatedAt({ bakedUpdatedAt: 8, installedAt: "2026-11-28T00:00:00.000Z" })).toBe(8);

	const vendored = path.join(root, "community", "voidpp-grok-bot", "vpp-demo");
	await mkdir(vendored, { recursive: true });
	await writeFile(path.join(vendored, "plugin.json"), "{}\n");
	await utimes(path.join(vendored, "plugin.json"), 9_000, 9_000);
	expect(isVendoredShippedCopy(vendored)).toBe(true);
	expect(newestPluginSourceMtime(vendored)).toBeUndefined();
	expect(
		resolvePluginUpdatedAt(
			{ sourceDir: vendored, installedAt: "2026-11-08T00:00:00.000Z" },
			{ gitLog: log([{ at: 99, subject: "feat: auto-mount Void++ plugins and ship the author's enable/disable defaults" }]) },
		),
	).toBe(Date.parse("2026-11-08T00:00:00.000Z"));
});

test("sourceDirForPackage prefers real source and never the vendored community copy", async () => {
	const workspace = await tempDir("bgb-src-");
	const checkout = path.join(workspace, "voidpp-grok-bot", "plugins", "vpp-demo");
	await mkdir(checkout, { recursive: true });
	await writeFile(path.join(checkout, "plugin.ts"), "");
	const vendored = path.join(workspace, "better-grok-bot", "community", "voidpp-grok-bot", "vpp-demo");
	await mkdir(vendored, { recursive: true });
	await writeFile(path.join(vendored, "plugin.json"), "{}");
	expect(sourceDirForPackage("vpp-demo", vendored, [path.join(workspace, "voidpp-grok-bot")])).toBe(checkout);
	expect(sourceDirForPackage("vpp-demo", checkout, [])).toBe(checkout);
});

test("a temp git repo's Initial commit is ignored when it is the only date", async () => {
	const repo = await tempDir("bgb-git-");
	const a = path.join(repo, "plugins", "alpha");
	const b = path.join(repo, "plugins", "beta");
	await mkdir(a, { recursive: true });
	await mkdir(b, { recursive: true });
	await writeFile(path.join(a, "plugin.ts"), "a\n");
	await writeFile(path.join(b, "plugin.ts"), "b\n");
	const git = (args: string[]) => {
		const result = Bun.spawnSync(["git", ...args], { cwd: repo, stderr: "pipe", stdout: "pipe" });
		if (!result.success) throw new Error(result.stderr.toString() || `git ${args.join(" ")} failed`);
		return result.stdout.toString();
	};
	git(["init"]);
	git(["config", "user.email", "test@example.com"]);
	git(["config", "user.name", "Test"]);
	git(["add", "."]);
	git(["commit", "-m", "Initial commit"]);
	await utimes(path.join(a, "plugin.ts"), 1_800, 1_800);
	const at = resolvePluginUpdatedAt({ sourceDir: a });
	expect(at).toBe(newestPluginSourceMtime(a));

	await writeFile(path.join(a, "runtime.ts"), "export {}\n");
	git(["add", "."]);
	git(["commit", "-m", "fix: alpha only"]);
	const later = resolvePluginUpdatedAt({ sourceDir: a });
	const log = git(["log", "-1", "--format=%ct", "--", "plugins/alpha"]);
	expect(later).toBe(Number.parseInt(log.trim(), 10) * 1000);
	expect(later).not.toBe(resolvePluginUpdatedAt({ sourceDir: b }));
});
