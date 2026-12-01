/** Local on/off overrides for official feature gates. Missing key = follow official. */
export type Override = "on" | "off";
export type Overrides = Record<string, Override>;

export const STORAGE_KEY = "overrides";

export function parseOverrides(value: unknown): Overrides {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
	const next: Overrides = {};
	for (const [name, entry] of Object.entries(value)) {
		if (entry === "on" || entry === "off") next[name] = entry;
	}
	return next;
}

export function officialGate(
	gates: Record<string, unknown> | null | undefined,
	name: string,
): { present: boolean; value: boolean | undefined } {
	if (gates == null || typeof gates !== "object" || !Object.hasOwn(gates, name)) {
		return { present: false, value: undefined };
	}
	const value = gates[name];
	return { present: true, value: typeof value === "boolean" ? value : undefined };
}

export function effectiveGate(
	official: { present: boolean; value: boolean | undefined },
	override: Override | undefined,
): { source: "override" | "official" | "missing"; value: boolean | undefined } {
	if (override === "on") return { source: "override", value: true };
	if (override === "off") return { source: "override", value: false };
	if (!official.present) return { source: "missing", value: undefined };
	return { source: "official", value: official.value };
}

/**
 * Slash Commands should restore `/` when this flag has no override.
 * When the user sets an Experiment Flags override, that value wins: hide-on means the list stays hidden.
 */
export function slashCommandsEnabled(hideSlashOverride: Override | undefined): boolean {
	if (hideSlashOverride === "on") return false;
	return true;
}

const SECRET_KEY = /token|secret|password|authorization|api[_-]?key/i;

/** Redact credential-like keys before showing a dynamic config in the UI. */
export function redactConfig(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(redactConfig);
	if (typeof value !== "object" || value === null) return value;
	const out: Record<string, unknown> = {};
	for (const [key, entry] of Object.entries(value)) {
		out[key] = SECRET_KEY.test(key) && typeof entry === "string" ? "[redacted]" : redactConfig(entry);
	}
	return out;
}

export function formatOfficial(official: { present: boolean; value: boolean | undefined }, kind: string): string {
	if (kind === "dynamic_config") return official.present ? "in official snapshot" : "not in official snapshot";
	if (!official.present) return "not in official snapshot";
	if (official.value === true) return "official on";
	if (official.value === false) return "official off";
	return "official value is not a boolean";
}


/** Short official badge shown next to a flag's human description. */
export type OfficialBadge = "on" | "off" | "not in snapshot" | "config";

export function officialBadge(input: {
	kind: string;
	official: { present: boolean; value: boolean | undefined };
	hasConfig: boolean;
}): OfficialBadge {
	if (input.kind === "dynamic_config") {
		return input.hasConfig || input.official.present ? "config" : "not in snapshot";
	}
	if (!input.official.present) return input.hasConfig ? "config" : "not in snapshot";
	if (input.official.value === true) return "on";
	if (input.official.value === false) return "off";
	return input.hasConfig ? "config" : "not in snapshot";
}

/** Strip catalog boilerplate from a flag description for the settings list. */
export function displayDescription(description: string): string {
	let body = description.trim();
	body = body.replace(/^Feature gate for /i, "");
	body = body.replace(/^Dynamic config for /i, "");
	body = body.replace(/Used via[\s\S]*$/g, "");
	body = body.replace(/\s+/g, " ").replace(/^[,.\s]+/, "").trim();
	if (body.length > 0) body = body.charAt(0).toUpperCase() + body.slice(1);
	return body;
}

/** Official / On / Off is meaningful only when wrapSnapshotStore can honor a boolean override. */
export function overrideIsBoolean(kind: string): boolean {
	return kind === "gate" || kind === "gate_and_dynamic_config";
}


export type SnapshotStore = {
	get: () => unknown;
	subscribe: (listener: () => void) => () => void;
	[key: string]: unknown;
};

const WRAPPED = Symbol("bgb-experiment-flags");
const OFFICIAL = Symbol("bgb-experiment-flags-official");

export function isWrappedStore(store: unknown): boolean {
	return typeof store === "object" && store !== null && Boolean(Reflect.get(store, WRAPPED));
}

/**
 * Wraps `$().experiments.snapshots` so featureGates reads honor local overrides,
 * without mutating the official snapshot the factory keeps internally.
 */
export function wrapSnapshotStore(
	store: SnapshotStore,
	deps: { getOverrides: () => Overrides; registerNotify: (notify: () => void) => void },
): SnapshotStore {
	if (isWrappedStore(store)) return store;
	const listeners = new Set<() => void>();
	const caches: WeakMap<object, object>[] = [new WeakMap()];

	const wrapSnap = (snap: unknown): unknown => {
		if (typeof snap !== "object" || snap === null) return snap;
		const cached = caches[0]?.get(snap);
		if (cached !== undefined) return cached;
		const record = snap as Record<string, unknown>;
		const officialGates =
			typeof record.featureGates === "object" && record.featureGates !== null
				? (record.featureGates as Record<string, unknown>)
				: {};
		const wrapped = {
			...record,
			featureGates: new Proxy(officialGates, {
				get(target, property, receiver) {
					if (typeof property !== "string") return Reflect.get(target, property, receiver);
					const override = deps.getOverrides()[property];
					if (override === "on") return true;
					if (override === "off") return false;
					return Reflect.get(target, property, receiver);
				},
				has(target, property) {
					if (typeof property === "string" && deps.getOverrides()[property] !== undefined) return true;
					return property in target;
				},
			}),
			[OFFICIAL]: snap,
		};
		caches[0]?.set(snap, wrapped);
		return wrapped;
	};

	deps.registerNotify(() => {
		caches[0] = new WeakMap();
		for (const listener of [...listeners]) {
			try {
				listener();
			} catch {
				/* a subscriber error must not block the rest */
			}
		}
	});

	return new Proxy(store, {
		get(target, property, receiver) {
			if (property === WRAPPED) return true;
			if (property === "get") return () => wrapSnap(target.get());
			if (property === "subscribe") {
				return (listener: () => void) => {
					listeners.add(listener);
					const unsubscribe = target.subscribe(listener);
					return () => {
						listeners.delete(listener);
						unsubscribe();
					};
				};
			}
			return Reflect.get(target, property, receiver);
		},
	}) as SnapshotStore;
}

export function officialSnapshot(snap: unknown): Record<string, unknown> | null {
	if (typeof snap !== "object" || snap === null) return null;
	const original = Reflect.get(snap, OFFICIAL);
	if (typeof original === "object" && original !== null) return original as Record<string, unknown>;
	return snap as Record<string, unknown>;
}
