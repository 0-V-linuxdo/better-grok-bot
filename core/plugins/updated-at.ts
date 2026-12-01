import { existsSync, type Dirent, readdirSync, realpathSync, statSync } from "node:fs";
import * as path from "node:path";

/** Subjects Void++ skips when stamping `plugin.updatedAt` from `git log`. */
export const SKIP_UPDATE_SUBJECT = /^(chore|brand|docs|ci|style|test|build):/i;

/** A one-shot import of every plugin, not a per-plugin change. */
const BULK_IMPORT_SUBJECT = /^(initial commit\b|feat: auto-mount void\+\+ plugins\b)/i;

const SKIP_MTIME_DIRS = new Set(["node_modules", "dist", ".git", "coverage"]);

export interface GitLogLine {
	/** Commit unix time in milliseconds. */
	at: number;
	subject: string;
	hash?: string;
	/** When set, overrides filesystem/subject heuristics. */
	bulkImport?: boolean;
}

export interface PluginUpdatedAtDeps {
	gitLog?: (sourceDir: string) => GitLogLine[] | undefined;
	isBulkImport?: (sourceDir: string, line: GitLogLine, remaining: readonly GitLogLine[]) => boolean;
	newestSourceMtime?: (sourceDir: string) => number | undefined;
}

export interface PluginUpdatedAtInput {
	/** Author- or pack-supplied timestamp (ms). */
	explicit?: number;
	/** Real plugin source (`plugins/<id>` or a Void++ checkout), never a vendored `community/` copy. */
	sourceDir?: string;
	/** Embed-time stamp from the shipped/bundled pack in this binary. */
	bakedUpdatedAt?: number;
	/** ISO `SourceRecord.installedAt` for an already-installed community plugin. */
	installedAt?: string;
}

/** True for `…/community/voidpp-grok-bot/<id>` (the auto-mount vendor tree, not the plugin's git history). */
export function isVendoredShippedCopy(dir: string): boolean {
	return /(?:^|\/)community\/voidpp-grok-bot\/[^/]+\/?$/.test(path.resolve(dir).replaceAll("\\", "/"));
}

export function normalizeGitSubject(subject: string): string {
	const bracket = subject.indexOf("] ");
	if (subject.startsWith("[") && bracket !== -1) return subject.slice(bracket + 2);
	return subject;
}

export function isSkippedUpdateSubject(subject: string): boolean {
	return SKIP_UPDATE_SUBJECT.test(normalizeGitSubject(subject));
}

export function isBulkImportSubject(subject: string): boolean {
	return BULK_IMPORT_SUBJECT.test(normalizeGitSubject(subject));
}

function finiteMs(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseInstalledAt(value: string | undefined): number | undefined {
	if (value === undefined || value === "") return undefined;
	const at = Date.parse(value);
	return Number.isFinite(at) ? at : undefined;
}

function resolvedPath(dir: string): string {
	try {
		return realpathSync(dir);
	} catch {
		return path.resolve(dir);
	}
}

function runGit(cwd: string, args: readonly string[]): string | undefined {
	const result = Bun.spawnSync(["git", ...args], { cwd, stderr: "pipe", stdout: "pipe" });
	if (!result.success) return undefined;
	return result.stdout.toString();
}

function gitTopLevel(dir: string): string | undefined {
	const out = runGit(dir, ["rev-parse", "--show-toplevel"]);
	const top = out?.trim();
	return top === undefined || top === "" ? undefined : top;
}

function defaultGitLog(sourceDir: string): GitLogLine[] | undefined {
	const top = gitTopLevel(sourceDir);
	if (top === undefined) return undefined;
	const rel = path.relative(resolvedPath(top), resolvedPath(sourceDir)).replaceAll("\\", "/") || ".";
	const out = runGit(top, ["log", "--format=%H %ct %s", "--", rel]);
	if (out === undefined) return undefined;
	const lines: GitLogLine[] = [];
	for (const line of out.split("\n")) {
		if (line === "") continue;
		const first = line.indexOf(" ");
		if (first < 0) continue;
		const second = line.indexOf(" ", first + 1);
		if (second < 0) continue;
		const sec = Number.parseInt(line.slice(first + 1, second), 10);
		if (!Number.isFinite(sec)) continue;
		lines.push({ hash: line.slice(0, first), at: sec * 1000, subject: line.slice(second + 1) });
	}
	return lines;
}

function pluginSourceNames(parent: string): string[] {
	try {
		return readdirSync(parent, { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && isPluginSourceDir(path.join(parent, entry.name)))
			.map((entry) => entry.name);
	} catch {
		return [];
	}
}

/** A directory that holds a plugin definition or a built pack. */
export function isPluginSourceDir(dir: string): boolean {
	return existsSync(path.join(dir, "plugin.ts")) || existsSync(path.join(dir, "plugin.tsx")) || existsSync(path.join(dir, "plugin.json"));
}

function commitTouchesEveryPlugin(sourceDir: string, hash: string): boolean {
	const top = gitTopLevel(sourceDir);
	if (top === undefined) return false;
	const siblings = pluginSourceNames(path.dirname(sourceDir));
	if (siblings.length < 2) return false;
	const out = runGit(top, ["diff-tree", "--no-commit-id", "--name-only", "-r", hash]);
	if (out === undefined) return false;
	const parentRel = path.relative(resolvedPath(top), resolvedPath(path.dirname(sourceDir))).replaceAll("\\", "/");
	const prefix = parentRel === "" || parentRel === "." ? "" : `${parentRel}/`;
	const touched = new Set<string>();
	for (const file of out.split("\n")) {
		if (file === "") continue;
		const normalized = file.replaceAll("\\", "/");
		if (prefix !== "" && !normalized.startsWith(prefix)) continue;
		const name = (prefix === "" ? normalized : normalized.slice(prefix.length)).split("/")[0];
		if (name !== undefined && name !== "") touched.add(name);
	}
	return siblings.every((name) => touched.has(name));
}

function defaultIsBulkImport(sourceDir: string, line: GitLogLine, remaining: readonly GitLogLine[]): boolean {
	if (line.bulkImport === true) return true;
	if (line.bulkImport === false) return false;
	if (isBulkImportSubject(line.subject)) return true;
	// A commit that imported every sibling plugin at once, but only when it is the sole remaining date.
	if (remaining.length !== 1 || line.hash === undefined) return false;
	return commitTouchesEveryPlugin(sourceDir, line.hash);
}

/** Newest mtime among a plugin's source files, excluding tests and build output. */
export function newestPluginSourceMtime(sourceDir: string): number | undefined {
	if (!existsSync(sourceDir) || isVendoredShippedCopy(sourceDir)) return undefined;
	let newest: number | undefined;
	const visit = (dir: string): void => {
		let entries: Dirent[];
		try {
			entries = readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			if (entry.name.startsWith(".")) continue;
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				if (SKIP_MTIME_DIRS.has(entry.name)) continue;
				visit(full);
				continue;
			}
			if (!entry.isFile()) continue;
			if (entry.name.endsWith(".test.ts") || entry.name.endsWith(".test.tsx")) continue;
			try {
				const mtime = statSync(full).mtimeMs;
				if (Number.isFinite(mtime) && (newest === undefined || mtime > newest)) newest = mtime;
			} catch {
				// skip unreadable files
			}
		}
	};
	visit(sourceDir);
	return newest;
}

function usableSourceDir(sourceDir: string | undefined): string | undefined {
	if (sourceDir === undefined || sourceDir === "" || isVendoredShippedCopy(sourceDir)) return undefined;
	return sourceDir;
}

/**
 * Resolves a plugin's `updatedAt` (ms) in Void++-aligned order: an explicit stamp, then `git log`
 * of the real source (skipping chore-like subjects and a lone bulk-import commit), then newest
 * source mtime, then a date baked into this binary, then `installedAt`.
 */
export function resolvePluginUpdatedAt(input: PluginUpdatedAtInput, deps: PluginUpdatedAtDeps = {}): number | undefined {
	const explicit = finiteMs(input.explicit);
	if (explicit !== undefined) return explicit;

	const sourceDir = usableSourceDir(input.sourceDir);
	if (sourceDir !== undefined) {
		const gitLog = deps.gitLog ?? defaultGitLog;
		const isBulk = deps.isBulkImport ?? defaultIsBulkImport;
		const lines = gitLog(sourceDir);
		if (lines !== undefined) {
			const remaining = lines.filter((line) => Number.isFinite(line.at) && !isSkippedUpdateSubject(line.subject));
			const dated = remaining.filter((line) => !isBulk(sourceDir, line, remaining));
			const first = dated[0];
			if (first !== undefined) return first.at;
		}
		const mtime = (deps.newestSourceMtime ?? newestPluginSourceMtime)(sourceDir);
		const mtimeMs = finiteMs(mtime);
		if (mtimeMs !== undefined) return mtimeMs;
	}

	const baked = finiteMs(input.bakedUpdatedAt);
	if (baked !== undefined) return baked;
	return parseInstalledAt(input.installedAt);
}

export function defaultRepoRoots(
	cwd: string = process.cwd(),
	execPath: string = process.execPath,
	moduleDir: string = import.meta.dir,
): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	const add = (candidate: string): void => {
		const resolved = path.resolve(candidate);
		if (seen.has(resolved)) return;
		seen.add(resolved);
		out.push(resolved);
	};
	add(cwd);
	add(path.dirname(execPath));
	add(path.join(path.dirname(execPath), ".."));
	add(path.join(moduleDir, "..", ".."));
	return out;
}

export function bundledPluginSourceDir(id: string, repoRoots: readonly string[] = defaultRepoRoots()): string | undefined {
	for (const root of repoRoots) {
		const dir = path.join(root, "plugins", id);
		if (existsSync(path.join(dir, "plugin.ts")) || existsSync(path.join(dir, "plugin.tsx"))) return dir;
	}
	return undefined;
}

export function communityPluginSourceDir(id: string, siblingRoots: readonly string[]): string | undefined {
	for (const root of siblingRoots) {
		const dir = path.join(root, "plugins", id);
		if (existsSync(path.join(dir, "plugin.ts")) || existsSync(path.join(dir, "plugin.tsx"))) return dir;
	}
	return undefined;
}

/** Prefer the pack dir when it is real source; never the vendored `community/` copy. */
export function sourceDirForPackage(id: string, packDir: string, siblingRoots: readonly string[]): string | undefined {
	if (!isVendoredShippedCopy(packDir) && (existsSync(path.join(packDir, "plugin.ts")) || existsSync(path.join(packDir, "plugin.tsx")))) {
		return packDir;
	}
	return communityPluginSourceDir(id, siblingRoots);
}
