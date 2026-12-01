import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import * as path from "node:path";
import type { CoreContext } from "../context.ts";
import { errorMessage } from "../errors.ts";
import { SHIPPED_PLUGINS, type ShippedPluginPack } from "../generated/embedded.ts";
import { type CommunityPlugin, type PackageContents, readPackageContents } from "./community.ts";
import { compareNames } from "./package.ts";
import { isRecord, validatePackageJson } from "./validate.ts";

/** Directory name of the Void++ plugin checkout when it sits next to this repo or `dist/bgb`. */
export const SHIPPED_SIBLING_DIRNAME = "voidpp-grok-bot";
/** Vendored pack name, also used in virtual `shipped:<pack>/<id>` paths. */
export const SHIPPED_PACK_NAME = "voidpp-grok-bot";

/**
 * Where auto-mounted fork plugins are resolved from.
 * `default`: embedded packs, overlaid by a sibling `voidpp-grok-bot/dist` when one exists.
 * `none`: nothing (tests). `{ dir }`: a pack directory of `<id>/plugin.json` trees.
 */
export type ShippedMode = "default" | "none" | { dir: string };

export interface ResolveShippedOptions {
	mode: ShippedMode;
	/** Candidate checkout roots (the folder named `voidpp-grok-bot`). Used only for `default`. */
	siblingRoots?: readonly string[];
	embedded?: Record<string, ShippedPluginPack>;
}

function utf8Bytes(text: string): number {
	return new TextEncoder().encode(text).byteLength;
}

/** Validates an embedded (in-memory) pack and returns its package contents. */
export function packageFromEmbedded(id: string, pack: ShippedPluginPack): PackageContents {
	let parsed: unknown;
	try {
		parsed = JSON.parse(pack.pluginJson);
	} catch (error) {
		throw new Error(`shipped plugin "${id}": invalid plugin.json: ${errorMessage(error)}`);
	}
	const pkg = validatePackageJson(parsed, {
		runtimeBytes: pack.runtimeJs === null ? undefined : utf8Bytes(pack.runtimeJs),
		stylesBytes: pack.stylesCss === null ? undefined : utf8Bytes(pack.stylesCss),
	});
	if (pkg.id !== id) throw new Error(`shipped plugin "${id}": plugin.json id "${pkg.id}" does not match its key`);
	return {
		pkg,
		runtimeJs: pack.runtimeJs === null ? undefined : pack.runtimeJs,
		stylesCss: pack.stylesCss === null ? undefined : pack.stylesCss,
	};
}

/** `updatedAt` already stamped into an embedded shipped pack, if any. */
export function embeddedPluginUpdatedAt(id: string, embedded: Record<string, ShippedPluginPack> = SHIPPED_PLUGINS): number | undefined {
	const pack = embedded[id];
	if (pack === undefined) return undefined;
	try {
		const parsed: unknown = JSON.parse(pack.pluginJson);
		if (isRecord(parsed) && typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt)) return parsed.updatedAt;
	} catch {
		return undefined;
	}
	return undefined;
}

/**
 * Conventional sibling locations, without any machine-specific path: next to the current
 * working directory, next to the repo when running `./dist/bgb`, and next to the source
 * checkout when this module is loaded from `core/plugins`.
 */
export function shippedSiblingCandidates(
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
	add(path.join(cwd, "..", SHIPPED_SIBLING_DIRNAME));
	add(path.join(path.dirname(execPath), "..", "..", SHIPPED_SIBLING_DIRNAME));
	add(path.join(moduleDir, "..", "..", "..", SHIPPED_SIBLING_DIRNAME));
	return out;
}

export function siblingDistDir(root: string): string | undefined {
	const dist = path.join(root, "dist");
	return existsSync(dist) ? dist : undefined;
}

async function listPackageDirs(root: string): Promise<CommunityPlugin[]> {
	let entries: { name: string; isDirectory(): boolean }[];
	try {
		entries = await readdir(root, { withFileTypes: true });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
		throw error;
	}
	const plugins: CommunityPlugin[] = [];
	for (const entry of entries.filter((e) => e.isDirectory() && !e.name.startsWith(".")).sort((a, b) => compareNames(a.name, b.name))) {
		const dir = path.join(root, entry.name);
		const plugin: CommunityPlugin = { id: entry.name, dir, contents: undefined, source: null, errors: [] };
		try {
			plugin.contents = await readPackageContents(dir);
			if (plugin.contents.pkg.id !== entry.name) {
				plugin.errors.push(`plugin.json id "${plugin.contents.pkg.id}" does not match its directory name "${entry.name}"`);
				plugin.contents = undefined;
			}
		} catch (error) {
			plugin.errors.push(errorMessage(error));
		}
		plugins.push(plugin);
	}
	return plugins;
}

function packsFromEmbedded(embedded: Record<string, ShippedPluginPack>): CommunityPlugin[] {
	const plugins: CommunityPlugin[] = [];
	for (const id of Object.keys(embedded).sort(compareNames)) {
		const pack = embedded[id];
		if (pack === undefined) continue;
		const plugin: CommunityPlugin = {
			id,
			dir: `shipped:${SHIPPED_PACK_NAME}/${id}`,
			contents: undefined,
			source: null,
			errors: [],
		};
		try {
			plugin.contents = packageFromEmbedded(id, pack);
		} catch (error) {
			plugin.errors.push(errorMessage(error));
		}
		plugins.push(plugin);
	}
	return plugins;
}

function mergeShipped(base: CommunityPlugin[], overlay: CommunityPlugin[]): CommunityPlugin[] {
	const byId = new Map<string, CommunityPlugin>();
	for (const plugin of base) byId.set(plugin.id, plugin);
	for (const plugin of overlay) byId.set(plugin.id, plugin);
	return [...byId.values()].sort((a, b) => compareNames(a.id, b.id));
}

/**
 * Resolves auto-mounted community-format plugins. A sibling checkout's built `dist/` overlays
 * the embedded packs (local freshness) without requiring a configured path.
 */
export async function resolveShippedPlugins(opts: ResolveShippedOptions): Promise<CommunityPlugin[]> {
	const { mode } = opts;
	if (mode === "none") return [];
	if (typeof mode === "object") return listPackageDirs(mode.dir);
	let plugins = packsFromEmbedded(opts.embedded ?? SHIPPED_PLUGINS);
	for (const root of opts.siblingRoots ?? []) {
		const dist = siblingDistDir(root);
		if (dist === undefined) continue;
		const overlay = await listPackageDirs(dist);
		if (overlay.length === 0) continue;
		plugins = mergeShipped(plugins, overlay);
		break;
	}
	return plugins;
}

/** Auto-mounted Void++ (and future) packs for this process: see {@link ShippedMode}. */
export async function listShippedPlugins(ctx: CoreContext): Promise<CommunityPlugin[]> {
	return resolveShippedPlugins({
		mode: ctx.shippedMode,
		siblingRoots: ctx.shippedMode === "default" ? shippedSiblingCandidates() : [],
	});
}
