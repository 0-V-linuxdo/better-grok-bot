import type { ComponentFactory, JsxFn, PluginContext } from "@better-grok-bot/sdk";
import { FLAGS } from "./flags.ts";
import {
	type Overrides,
	type Override,
	type SnapshotStore,
	STORAGE_KEY,
	effectiveGate,
	displayDescription,
	officialBadge,
	officialGate,
	officialSnapshot,
	overrideIsBoolean,
	parseOverrides,
	redactConfig,
	wrapSnapshotStore,
} from "./logic.ts";

type Filter = "all" | "overridden" | "official-on" | "official-off" | "missing" | "configs";

const FILTERS: { id: Filter; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "overridden", label: "Overridden" },
	{ id: "official-on", label: "Official on" },
	{ id: "official-off", label: "Official off" },
	{ id: "missing", label: "Not in snapshot" },
	{ id: "configs", label: "Dynamic configs" },
];

const SELECT_OPTIONS: { value: "official" | Override; label: string }[] = [
	{ value: "official", label: "Official" },
	{ value: "on", label: "On" },
	{ value: "off", label: "Off" },
];

function overlayScroll(
	jsx: JsxFn,
	className: string,
	viewportTag: string,
	viewportClass: string,
	children: unknown,
): unknown {
	return jsx("div", {
		className: `bgb-ui-scroll-area ${className}`.trim(),
		children: [
			jsx(viewportTag, {
				key: "vp",
				className: `bgb-ui-scroll-area__viewport ${viewportClass}`.trim(),
				"data-native-scrollbar": "none",
				children,
			}),
			jsx("div", {
				key: "sb",
				className: "bgb-ui-scroll-area__scrollbar",
				"data-orientation": "vertical",
				"data-scrollable": "false",
				role: "presentation",
				"aria-hidden": "true",
				children: jsx("div", { className: "bgb-ui-scroll-area__thumb", "data-orientation": "vertical" }),
			}),
		],
	});
}

function createExperimentFlags(ctx: PluginContext) {
	let overrides = parseOverrides(ctx.storage.get<unknown>(STORAGE_KEY, {}));
	const overrideListeners = new Set<() => void>();
	const storeNotify = new Set<() => void>();
	let store: SnapshotStore | undefined;

	const emitOverrides = (): void => {
		for (const listener of [...overrideListeners]) {
			try {
				listener();
			} catch {
				/* keep notifying */
			}
		}
		for (const notify of [...storeNotify]) {
			try {
				notify();
			} catch {
				/* keep notifying */
			}
		}
	};

	const readOverrides = (): Overrides => overrides;

	const writeOverrides = (next: Overrides): void => {
		overrides = next;
		ctx.storage.set(STORAGE_KEY, next);
		emitOverrides();
	};

	ctx.storage.subscribe(STORAGE_KEY, () => {
		overrides = parseOverrides(ctx.storage.get<unknown>(STORAGE_KEY, {}));
		emitOverrides();
	});

	const wrapStore = (value: unknown): unknown => {
		if (typeof value !== "object" || value === null) return value;
		const candidate = value as SnapshotStore;
		if (typeof candidate.get !== "function" || typeof candidate.subscribe !== "function") return value;
		const wrapped = wrapSnapshotStore(candidate, {
			getOverrides: readOverrides,
			registerNotify: (notify) => storeNotify.add(notify),
		});
		store = wrapped;
		return wrapped;
	};

	let officialCache: { snap: unknown; gates: Record<string, unknown>; configs: Record<string, unknown> } | undefined;
	const officialMaps = (): { gates: Record<string, unknown>; configs: Record<string, unknown> } => {
		const snap = officialSnapshot(store?.get());
		if (officialCache !== undefined && officialCache.snap === snap) return officialCache;
		const gates = snap?.featureGates;
		const configs = snap?.dynamicConfigs;
		officialCache = {
			snap,
			gates: typeof gates === "object" && gates !== null ? (gates as Record<string, unknown>) : {},
			configs: typeof configs === "object" && configs !== null ? (configs as Record<string, unknown>) : {},
		};
		return officialCache;
	};

	const subscribeOfficial = (onChange: () => void): (() => void) => {
		overrideListeners.add(onChange);
		const unsubStore = store?.subscribe(onChange);
		return () => {
			overrideListeners.delete(onChange);
			unsubStore?.();
		};
	};

	const FlagsPanel: ComponentFactory = (deps) => {
		const { React, jsx, Button } = deps;

		return function FlagsPanel() {
			const current = React.useSyncExternalStore(
				(onChange) => {
					overrideListeners.add(onChange);
					return () => overrideListeners.delete(onChange);
				},
				readOverrides,
			);
			const official = React.useSyncExternalStore(subscribeOfficial, officialMaps);
			const [query, setQuery] = React.useState("");
			const [filter, setFilter] = React.useState<Filter>("all");

			const rows = React.useMemo(() => {
				const q = query.trim().toLowerCase();
				return FLAGS.filter((flag) => {
					const officialValue = officialGate(official.gates, flag.name);
					const hasConfig = Object.hasOwn(official.configs, flag.name) || flag.kind !== "gate";
					const override = current[flag.name];
					if (filter === "overridden" && override === undefined) return false;
					if (filter === "official-on" && officialValue.value !== true) return false;
					if (filter === "official-off" && officialValue.value !== false) return false;
					if (filter === "missing" && officialValue.present) return false;
					if (filter === "configs" && flag.kind === "gate") return false;
					if (q === "") return true;
					return `${flag.name} ${flag.description}`.toLowerCase().includes(q);
				}).map((flag) => {
					const officialValue = officialGate(official.gates, flag.name);
					const config = Object.hasOwn(official.configs, flag.name) ? official.configs[flag.name] : undefined;
					return {
						flag,
						official: officialValue,
						override: current[flag.name],
						effective: effectiveGate(officialValue, current[flag.name]),
						config,
						hasConfig: config !== undefined,
					};
				});
			}, [current, official, query, filter]);

			const overridden = Object.keys(current).length;
			const onSearch = (event: unknown): void => {
				const target = typeof event === "object" && event !== null ? Reflect.get(event, "currentTarget") : undefined;
				if (target instanceof HTMLInputElement) setQuery(target.value);
			};

			return jsx("div", {
				className: "bgb-experiment-flags",
				children: [
					jsx("div", {
						key: "toolbar",
						className: "bgb-experiment-flags__toolbar",
						children: [
							jsx("input", {
								key: "search",
								className: "bgb-experiment-flags__search",
								type: "search",
								placeholder: "Search flags",
								value: query,
								onChange: onSearch,
								"aria-label": "Search flags",
							}),
							Button !== undefined
								? jsx(Button, {
										key: "reset",
										variant: "ghost",
										size: "sm",
										disabled: overridden === 0,
										onClick: () => writeOverrides({}),
										children: "Clear overrides",
									})
								: null,
						],
					}),
					jsx("div", {
						key: "filters",
						className: "bgb-experiment-flags__filters",
						children: FILTERS.map((entry) =>
							jsx("button", {
								key: entry.id,
								type: "button",
								className: `bgb-experiment-flags__chip${filter === entry.id ? " is-active" : ""}`,
								onClick: () => setFilter(entry.id),
								children: entry.label,
							}),
						),
					}),
					jsx("div", {
						key: "meta",
						className: "bgb-experiment-flags__meta",
						children: `${rows.length} shown · ${FLAGS.length} catalogued in Grok Bot 1.3.0 · ${overridden} overridden`,
					}),
					jsx("div", {
						key: "list",
						className: "bgb-experiment-flags__list",
						children: rows.map((row) => {
							const badge = officialBadge({
								kind: row.flag.kind,
								official: row.official,
								hasConfig: row.hasConfig,
							});
							const summary = displayDescription(row.flag.description);
							const current = row.override ?? "official";
							const options = overrideIsBoolean(row.flag.kind)
								? SELECT_OPTIONS
								: SELECT_OPTIONS.filter((option) => option.value === "official");
							const select = jsx("div", {
								className: "bgb-experiment-flags__segment",
								role: "radiogroup",
								"aria-label": `${row.flag.name} override`,
								children: options.map((option) =>
									jsx(
										"button",
										{
											type: "button",
											role: "radio",
											"aria-checked": current === option.value,
											className: current === option.value ? "bgb-experiment-flags__segment-btn is-active" : "bgb-experiment-flags__segment-btn",
											onClick: () => {
												const next = { ...readOverrides() };
												if (option.value === "official") delete next[row.flag.name];
												else next[row.flag.name] = option.value;
												writeOverrides(next);
											},
											children: option.label,
										},
										option.value,
									),
								),
							});
							const hint = summary.length > 0 ? `${badge} · ${summary}` : badge;
							const config =
								row.hasConfig
									? overlayScroll(
											jsx,
											"bgb-experiment-flags__config-scroll",
											"pre",
											"bgb-experiment-flags__config",
											JSON.stringify(redactConfig(row.config), null, 2),
										)
									: null;
							return jsx(
								"div",
								{
									className: "bgb-experiment-flags__row",
									children: [
										jsx("div", {
											key: "main",
											className: "bgb-experiment-flags__row-main",
											children: [
												jsx("div", { key: "name", className: "bgb-experiment-flags__name", children: row.flag.name }),
												select,
											],
										}),
										jsx("div", { key: "hint", className: "bgb-experiment-flags__hint", children: hint }),
										config,
									],
								},
								row.flag.name,
							);
						}),
					}),
				],
			});
		};
	};

	return {
		wrapStore,
		override: (name: unknown): Override | undefined => (typeof name === "string" ? readOverrides()[name] : undefined),
		gate: (name: unknown): boolean | undefined => {
			if (typeof name !== "string") return undefined;
			const official = officialGate(officialMaps().gates, name);
			return effectiveGate(official, readOverrides()[name]).value;
		},
		FlagsPanel,
	};
}

globalThis.BetterGrokBot?.define("experiment-flags", createExperimentFlags);
