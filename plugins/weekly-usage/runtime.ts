/**
 * Weekly usage ring in the composer trailing cluster (Void++ UsageDisplay).
 *
 * Reuses the app's own usage source: the client's `usageSummary` store (the one behind Settings → Usage,
 * read there through `useSyncExternalStore(client.usageSummary.snapshots…)`), which the app fills from
 * `desktop.getCursorUsageSummary()`. No new fetching: the ring subscribes to that store and asks it to `load()`,
 * which the store itself throttles (it skips reloads within 30 s of the last one).
 *
 * Hover is a WeekBlock panel portaled to `document.body` (100ms delay, top + 8px), so the composer's
 * `overflow: hidden` cannot clip it. Click opens the local “Usage by date” chart (7+ day Used bars,
 * optional repair if a week reset wiped the day) as a native <dialog> on the top layer — still in
 * the React tree, not moved to `document.body`. The ring stays mounted when the
 * weekly percent is still empty, so click/hover are not missing. showPercent
 * (default off, like Void++) optionally renders the used-percent label beside the ring;
 * hover still shows the percent in the WeekBlock panel.
 */
import type { ComponentFactory, PluginContext } from "@better-grok-bot/sdk";

import {
	chartScale,
	type DailyUsageRecord,
	dayDelta,
	fillChartDays,
	finiteNumber,
	formatDayLabel,
	formatDayNumber,
	formatDelta,
	formatUsagePercent,
	isWipedReset,
	listDays,
	localDateKey,
	recordSnapshot,
	repairWipedReset,
	RETAIN_DEFAULT,
	retainDaysOf,
	shiftDateKey,
	writeDay,
} from "./stats";

/** The usage summary fields the bar reads (the app's summary has more). */
export interface UsageSummary {
	sandUsagePercent?: number | null;
	sandUsageResetTimestampMs?: number | null;
	enterpriseTeamId?: string | null;
}

/** A snapshot of the app's usage-summary store. */
export interface UsageSnapshot {
	status?: string;
	value?: UsageSummary | null;
	previous?: UsageSummary | null;
}

interface UsageStore {
	snapshots: { get(): UsageSnapshot; subscribe(listener: () => void): () => void };
	load?: () => void;
}

export type BarView =
	| { kind: "hidden" }
	| { kind: "loading" }
	| {
			kind: "meter";
			percent: number;
			label: string;
			/** Void++ UsageDisplay tones: warning ≥70%, danger ≥90%. */
			tone: "normal" | "warning" | "danger";
			/** Relative reset, shown inline after the percentage ("Resets in 3 days"). */
			resetLabel: string | null;
			/** Exact reset date and time for the hover title; null when unknown or already past. */
			resetTitle: string | null;
			/** Reset epoch for the Void++ live countdown; null when unknown. */
			resetMs: number | null;
	  };

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_SECONDS = 86_400;
/** Void++ ChatBarButton tooltip: delayDuration 100, side top, offset 8. */
const HOVER_DELAY_MS = 100;
/** Void++ UsageDisplay ring. */
const RING_SIZE = 18;
const RING_RADIUS = 7;
const RING_CENTER = RING_SIZE / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
/** How often the mounted bar asks the store to revalidate (the store throttles on its own too). */
const RELOAD_MS = 5 * 60 * 1000;
const LOCAL_ACCOUNT = "local";

/** The store's current summary, as Settings → Usage picks it: `value` when ready, else the last good one. */
export function currentSummary(snapshot: UsageSnapshot | undefined): UsageSummary | null {
	if (snapshot === undefined) return null;
	if (snapshot.status === "ready") return snapshot.value ?? null;
	if (snapshot.status === "loading" || snapshot.status === "failed") return snapshot.previous ?? null;
	return null;
}

/** Formats like the app's usage meter: clamped to 0–100, anything in (0, 1) shows as 1%. */
export function formatPercent(percent: number): string {
	const clamped = Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) : 0;
	const shown = clamped > 0 && clamped < 1 ? 1 : Math.round(clamped);
	return new Intl.NumberFormat(undefined, { style: "percent" }).format(shown / 100);
}

/** Void++ UsageDisplay trigger label: null when the setting is off, else the used percent (or a placeholder). */
export function triggerLabel(showPercent: boolean, percent: number | null, loading: boolean): string | null {
	if (!showPercent) return null;
	if (percent !== null) return formatPercent(percent);
	return loading ? "…" : "—";
}

/** Relative reset wording: whole days rounded up ("Resets in 1 day", "Resets in 3 days"), "Resets soon" once past, null when unknown. */
export function resetLabel(resetMs: number | null | undefined, nowMs: number): string | null {
	if (resetMs == null || !Number.isFinite(resetMs)) return null;
	const remaining = resetMs - nowMs;
	if (remaining <= 0) return "Resets soon";
	const days = Math.ceil(remaining / DAY_MS);
	return days === 1 ? "Resets in 1 day" : `Resets in ${days} days`;
}

const RESET_DATE_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

/** Exact reset moment in the user's locale ("Resets Mon, Oct 19, 9:00 AM"), or null when unknown or already past. */
export function resetTitle(resetMs: number | null | undefined, nowMs: number): string | null {
	if (resetMs == null || !Number.isFinite(resetMs) || resetMs <= nowMs) return null;
	return `Resets ${new Intl.DateTimeFormat(undefined, RESET_DATE_FORMAT).format(resetMs)}`;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** Void++ `formatCountdown`: `m:ss` or `h:mm:ss`. */
export function formatCountdown(totalSeconds: number): string {
	if (totalSeconds <= 0) return "0:00";
	const h = Math.floor(totalSeconds / 3600);
	const m = Math.floor((totalSeconds % 3600) / 60);
	const s = totalSeconds % 60;
	return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}

/** Void++ UsageDisplay hover: `1d 4:19:00` or `12:05`. */
export function formatResetCountdown(totalSeconds: number): string {
	if (totalSeconds <= 0) return formatCountdown(0);
	const days = Math.floor(totalSeconds / DAY_SECONDS);
	const rest = totalSeconds % DAY_SECONDS;
	return days > 0 ? `${days}d ${formatCountdown(rest)}` : formatCountdown(rest);
}

const PANEL_OFFSET_PX = 8;

/** Place a portaled WeekBlock panel above the ring (Void++ tooltip: side top, sideOffset 8), right-aligned to the trigger. */
export function placeUsagePanel(panel: HTMLElement, anchor: HTMLElement): void {
	const r = anchor.getBoundingClientRect();
	const view = globalThis as unknown as Window;
	panel.style.position = "fixed";
	panel.style.right = `${Math.max(0, view.innerWidth - r.right)}px`;
	panel.style.bottom = `${Math.max(0, view.innerHeight - r.top + PANEL_OFFSET_PX)}px`;
	panel.style.left = "auto";
	panel.style.top = "auto";
	panel.style.margin = "0";
}

/** Void++ UsageDisplay: danger ≥90%, warning ≥70%. */
export function usageTone(percent: number | null): "waiting" | "normal" | "warning" | "danger" {
	if (percent === null) return "waiting";
	if (percent >= 90) return "danger";
	if (percent >= 70) return "warning";
	return "normal";
}

export function barView(snapshot: UsageSnapshot | undefined, nowMs: number): BarView {
	const summary = currentSummary(snapshot);
	if (summary === null) {
		// Keep the ring mounted while usage is unknown (Void++ still shows a waiting ring and opens history on click).
		return { kind: "loading" };
	}
	// Enterprise seats have no weekly pool; Settings shows no meter either.
	if (summary.enterpriseTeamId != null) return { kind: "hidden" };
	const raw = summary.sandUsagePercent;
	if (raw == null || !Number.isFinite(raw)) return { kind: "loading" };
	const percent = Math.min(Math.max(raw, 0), 100);
	return {
		kind: "meter",
		percent,
		label: formatPercent(raw),
		tone: percent >= 90 ? "danger" : percent >= 70 ? "warning" : "normal",
		resetLabel: resetLabel(summary.sandUsageResetTimestampMs, nowMs),
		resetTitle: resetTitle(summary.sandUsageResetTimestampMs, nowMs),
		resetMs: summary.sandUsageResetTimestampMs ?? null,
	};
}

function usageStore(client: unknown): UsageStore | undefined {
	if (typeof client !== "object" || client === null) return undefined;
	const store = (client as { usageSummary?: unknown }).usageSummary;
	if (typeof store !== "object" || store === null) return undefined;
	const snapshots = (store as { snapshots?: unknown }).snapshots;
	if (typeof snapshots !== "object" || snapshots === null) return undefined;
	const { get, subscribe } = snapshots as { get?: unknown; subscribe?: unknown };
	if (typeof get !== "function" || typeof subscribe !== "function") return undefined;
	return store as UsageStore;
}

const noop = (): void => {};

function pickId(value: unknown): string | null {
	if (typeof value === "string" && value) return value;
	return null;
}

function idFrom(value: unknown): string | null {
	if (typeof value !== "object" || value === null) return null;
	const rec = value as Record<string, unknown>;
	return pickId(rec.userId) ?? pickId(rec.xUserId) ?? pickId(rec.accountId) ?? pickId(rec.id);
}

/** Best-effort account key for local daily history; falls back to a single local store. */
export function usageUserId(client: unknown): string {
	if (typeof client === "object" && client !== null) {
		const rec = client as Record<string, unknown>;
		for (const key of ["user", "session", "account", "auth", "identity"]) {
			const found = idFrom(rec[key]);
			if (found) return found;
		}
	}
	return LOCAL_ACCOUNT;
}

function classNames(...parts: Array<string | false | null | undefined>): string {
	return parts.filter(Boolean).join(" ");
}

function scrollUsageChart(node: HTMLElement, toEnd: boolean): void {
	if (toEnd) {
		const max = node.scrollWidth - node.clientWidth;
		if (max > 1 && node.scrollLeft < max - 1) node.scrollLeft = node.scrollWidth;
		return;
	}
	const bar = node.querySelector<HTMLElement>(".bgb-weekly-usage__bar--on");
	if (!bar) return;
	const host = node.getBoundingClientRect();
	const rect = bar.getBoundingClientRect();
	if (host.width === 0 || rect.width === 0) return;
	if (rect.left < host.left - 1) node.scrollLeft -= host.left - rect.left;
	else if (rect.right > host.right + 1) node.scrollLeft += rect.right - host.right;
}

/**
 * Open a React-managed <dialog> on the top layer so composer overflow / clip-path
 * cannot clip it. Do not move the node to document.body: React 17+ delegates events
 * to the React root, and unmount cannot remove a reparented node, so close clicks
 * die and the modal stays on screen.
 */
export function openModalDialog(node: unknown): void {
	if (!(node instanceof HTMLDialogElement) || node.open) return;
	try {
		node.showModal();
	} catch (error) {
		if (node.isConnected) throw error;
	}
}

function createWeeklyUsage(ctx: PluginContext) {
	const subscribeClient = (onChange: () => void): (() => void) => ctx.app.onClient(onChange);
	const readClient = (): unknown => ctx.app.client;
	const usageStatsOn = (): boolean => ctx.settings.get("usageStats") === true;
	const showPercentOn = (): boolean => ctx.settings.get("showPercent") === true;
	const retainDays = (): number => retainDaysOf(ctx.settings.get("retainDays") ?? RETAIN_DEFAULT);

	const ComposerRing: ComponentFactory = ({ React, jsx }) => {
		type Term = { label: string; value: string };

		function Formula(props: { terms: Term[]; ops: string[] }) {
			const { terms, ops } = props;
			return jsx("div", {
				className: "bgb-weekly-usage__formula",
				children: terms.map((term, i) =>
					jsx(
						"div",
						{
							className: "bgb-weekly-usage__formula-group",
							style: { display: "flex", alignItems: "flex-start", gap: "0.5rem" },
							children: [
								i > 0
									? jsx(
											"div",
											{
												className: "bgb-weekly-usage__formula-op-col",
												children: [
													jsx("span", { className: "bgb-weekly-usage__formula-op", children: ops[i - 1] }, "a"),
													jsx("span", { className: "bgb-weekly-usage__formula-op", children: ops[i - 1] }, "b"),
												],
											},
											"op",
										)
									: null,
								jsx("div", {
									className: "bgb-weekly-usage__formula-term",
									children: [
										jsx("span", { className: "bgb-weekly-usage__formula-label", children: term.label }, "l"),
										jsx("span", { className: "bgb-weekly-usage__formula-value", children: term.value }, "v"),
									],
								}),
							],
						},
						term.label,
					),
				),
			});
		}

		function DayFormula(props: { rec: DailyUsageRecord; today: boolean }) {
			const { rec, today } = props;
			const used = dayDelta(rec);
			const accrued = rec.accruedPercent ?? 0;
			if (accrued > 0) {
				const after =
					rec.startPercent == null || rec.lastPercent == null ? null : Math.max(0, rec.lastPercent - rec.startPercent);
				let caption: string | null = null;
				if (rec.priorStartPercent != null && rec.priorLastPercent != null) {
					caption = `${formatUsagePercent(rec.priorStartPercent)} → ${formatUsagePercent(rec.priorLastPercent)}`;
					if (rec.startPercent != null && rec.lastPercent != null) {
						caption += `  +  ${formatUsagePercent(rec.startPercent)} → ${formatUsagePercent(rec.lastPercent)}`;
					}
				}
				return jsx("div", {
					style: { display: "flex", flexDirection: "column", gap: "0.25rem" },
					children: [
						jsx(Formula, {
							terms: [
								{ label: "Before", value: formatUsagePercent(accrued) },
								{ label: "After", value: formatUsagePercent(after) },
								{ label: "Used", value: formatUsagePercent(used) },
							],
							ops: ["+", "="],
						}),
						caption != null
							? jsx("div", { className: "bgb-weekly-usage__formula-caption", children: caption })
							: null,
					],
				});
			}
			return jsx(Formula, {
				terms: [
					{ label: today ? "Current" : "Last", value: formatUsagePercent(rec.lastPercent) },
					{ label: "Start", value: formatUsagePercent(rec.startPercent) },
					{ label: "Used", value: formatUsagePercent(used) },
				],
				ops: ["−", "="],
			});
		}

		function RepairReset(props: {
			rec: DailyUsageRecord;
			prev: DailyUsageRecord | null;
			userId: string;
			onChanged: () => void;
		}) {
			const { rec, prev, userId, onChanged } = props;
			const hint = prev?.lastPercent ?? null;
			const [draft, setDraft] = React.useState(hint == null ? "" : String(hint));
			React.useEffect(() => {
				setDraft(hint == null ? "" : String(hint));
			}, [rec.date, hint]);
			if (!isWipedReset(rec, prev)) return null;
			const pre = finiteNumber(draft);
			const dayStart = hint ?? 0;
			return jsx("div", {
				className: "bgb-weekly-usage__repair",
				children: [
					jsx("p", {
						className: "bgb-weekly-usage__repair-hint",
						children: "Week reset overwrote this day with 0%. Enter weekly usage just before the reset.",
					}),
					jsx("div", {
						className: "bgb-weekly-usage__repair-row",
						children: [
							jsx("input", {
								type: "number",
								min: 0,
								max: 100,
								step: 0.1,
								value: draft,
								className: "bgb-weekly-usage__repair-input",
								"aria-label": "Weekly percent before reset",
								onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
							}),
							jsx("button", {
								type: "button",
								className: "bgb-weekly-usage__repair-apply",
								disabled: pre == null,
								onClick: () => {
									if (pre == null) return;
									writeDay(userId, repairWipedReset(rec, dayStart, pre, Date.now()), retainDays());
									onChanged();
								},
								children: "Repair",
							}),
						],
					}),
				],
			});
		}

		function StatsModal(props: {
			onClose: () => void;
			userId: string;
			percent: number | null;
			resetMs: number | null;
		}) {
			const { onClose, userId, percent, resetMs } = props;
			const usageStats = React.useSyncExternalStore(
				(onChange) => ctx.settings.subscribe("usageStats", onChange),
				usageStatsOn,
			);
			const [rev, setRev] = React.useState(0);
			const bump = (): void => setRev((n) => n + 1);
			const days = usageStats && userId ? listDays(userId) : [];
			void rev;
			const todayKey = localDateKey(Date.now());
			const bars = days.length ? fillChartDays(days) : [];
			const scale = chartScale(bars);
			const [selected, setSelected] = React.useState(todayKey);
			const active = bars.find((d) => d.date === selected) ?? bars.at(-1) ?? null;
			const chartRef = React.useRef<HTMLDivElement | null>(null);

			const bindChart = React.useCallback((node: HTMLDivElement | null) => {
				chartRef.current = node;
				if (node) scrollUsageChart(node, true);
			}, []);

			React.useEffect(() => {
				const node = chartRef.current;
				if (!node) return;
				const options = node.querySelectorAll("[role=option]");
				const marked = node.querySelector(".bgb-weekly-usage__bar--on");
				scrollUsageChart(node, !marked || marked === options[options.length - 1]);
			}, [selected, bars.length]);

			const body = !usageStats
				? jsx("p", {
						className: "bgb-weekly-usage__note",
						children: "Turn on daily usage stats to keep a per-day log. Hover shows the week; click opens history.",
					})
				: days.length === 0
					? jsx("p", {
							className: "bgb-weekly-usage__note",
							children: "No days recorded yet. Stats start from the moment you enable tracking.",
						})
					: jsx("div", {
							className: "bgb-weekly-usage__history",
							children: [
								jsx("div", {
									ref: bindChart,
									className: "bgb-weekly-usage__chart",
									tabIndex: 0,
									role: "listbox",
									"aria-label": "Daily usage",
									onKeyDown: (event: { key: string; preventDefault(): void }) => {
										if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
										event.preventDefault();
										const i = Math.max(0, bars.findIndex((d) => d.date === active?.date));
										const nextIndex = Math.min(bars.length - 1, Math.max(0, i + (event.key === "ArrowRight" ? 1 : -1)));
										const next = bars[nextIndex];
										if (next) setSelected(next.date);
									},
									children: bars.map((rec) => {
										const delta = dayDelta(rec);
										const empty = delta == null;
										const on = rec.date === active?.date;
										const pct = empty || !scale ? 0 : Math.min(100, Math.max(0, (delta / scale) * 100));
										return jsx(
											"button",
											{
												type: "button",
												tabIndex: -1,
												role: "option",
												"aria-selected": on,
												"aria-label": `${rec.date === todayKey ? "Today" : formatDayLabel(rec.date)}, ${formatDelta(delta)}`,
												className: classNames(
													"bgb-weekly-usage__bar",
													on && "bgb-weekly-usage__bar--on",
													empty && "bgb-weekly-usage__bar--empty",
												),
												onClick: () => setSelected(rec.date),
												children: [
													jsx("span", { className: "bgb-weekly-usage__bar-value", children: empty ? "\u00a0" : formatUsagePercent(delta) }, "v"),
													jsx("span", {
														className: "bgb-weekly-usage__bar-track",
														children: jsx("span", { className: "bgb-weekly-usage__bar-fill", style: { height: `${pct}%` } }),
													}, "t"),
													jsx("span", {
														className: "bgb-weekly-usage__bar-label",
														children: rec.date === todayKey ? "Today" : formatDayNumber(rec.date),
													}, "l"),
												],
											},
											rec.date,
										);
									}),
								}),
								active != null
									? jsx("div", {
											className: "bgb-weekly-usage__detail",
											children: [
												jsx("div", {
													className: "bgb-weekly-usage__detail-title",
													children: active.date === todayKey ? "Today" : formatDayLabel(active.date),
												}),
												jsx(DayFormula, { rec: active, today: active.date === todayKey }),
												userId
													? jsx(RepairReset, {
															rec: active,
															prev: bars.find((d) => d.date === shiftDateKey(active.date, -1)) ?? null,
															userId,
															onChanged: bump,
														})
													: null,
											],
										})
									: null,
							],
						});

			return jsx("dialog", {
				ref: openModalDialog,
				className: "bgb-weekly-usage__dialog-root",
				"aria-labelledby": "bgb-weekly-usage-stats-title",
				onClick: (event: { target: unknown; currentTarget: unknown }) => {
					if (event.target === event.currentTarget) onClose();
				},
				onClose,
				onCancel: (event: { preventDefault?: () => void }) => {
					event.preventDefault?.();
					onClose();
				},
				children: jsx("div", {
					className: "bgb-weekly-usage__dialog",
					onClick: (event: { stopPropagation(): void }) => event.stopPropagation(),
					children: [
						jsx("div", {
							className: "bgb-weekly-usage__dialog-header",
							children: [
								jsx("div", {
									className: "bgb-weekly-usage__dialog-heading",
									children: [
										jsx("h2", { id: "bgb-weekly-usage-stats-title", className: "bgb-weekly-usage__dialog-title", children: "Usage by date" }),
										jsx("p", { className: "bgb-weekly-usage__dialog-subtitle", children: "Stored on this device." }),
									],
								}),
								jsx("button", {
									type: "button",
									className: "bgb-weekly-usage__dialog-close",
									"aria-label": "Close",
									onClick: onClose,
									children: "×",
								}),
							],
						}),
						jsx("div", {
							className: "bgb-weekly-usage__toggle",
							children: [
								jsx("div", {
									children: [
										jsx("div", { className: "bgb-weekly-usage__toggle-title", children: "Daily usage stats" }),
										jsx("div", {
											className: "bgb-weekly-usage__toggle-hint",
											children: "Record local daily usage on this device.",
										}),
									],
								}),
								jsx("button", {
									type: "button",
									role: "switch",
									className: "bgb-weekly-usage__switch",
									"aria-checked": usageStats,
									"aria-label": "Daily usage stats",
									onClick: () => {
										ctx.settings.set("usageStats", !usageStats);
										if (!usageStats && userId) {
											recordSnapshot(userId, percent, resetMs, retainDays());
											bump();
										}
									},
								}),
							],
						}),
						body,
					],
				}),
			});
		}

		return function WeeklyUsageRing() {
			const client = React.useSyncExternalStore(subscribeClient, readClient);
			const store = usageStore(client);
			const subscribe = React.useCallback(
				(onChange: () => void) => (store === undefined ? noop : store.snapshots.subscribe(onChange)),
				[store],
			);
			const snapshot = React.useSyncExternalStore(subscribe, () => store?.snapshots.get());
			const usageStats = React.useSyncExternalStore(
				(onChange) => ctx.settings.subscribe("usageStats", onChange),
				usageStatsOn,
			);
			const showPercent = React.useSyncExternalStore(
				(onChange) => ctx.settings.subscribe("showPercent", onChange),
				showPercentOn,
			);
			const userId = usageUserId(client);
			const [open, setOpen] = React.useState(false);
			const [historyOpen, setHistoryOpen] = React.useState(false);
			const [nowMs, setNowMs] = React.useState(() => Date.now());
			const delayRef = React.useRef(0);
			const buttonRef = React.useRef<HTMLButtonElement | null>(null);
			React.useEffect(() => {
				if (store?.load === undefined) return;
				const load = (): void => {
					try {
						store.load?.();
					} catch (error) {
						ctx.log.warn("usage summary load failed", error);
					}
				};
				load();
				const timer = setInterval(load, RELOAD_MS);
				return () => clearInterval(timer);
			}, [store]);
			React.useEffect(() => {
				if (!open) return;
				setNowMs(Date.now());
				const timer = setInterval(() => setNowMs(Date.now()), 1000);
				return () => clearInterval(timer);
			}, [open]);
			React.useEffect(() => () => window.clearTimeout(delayRef.current), []);

			const view = barView(snapshot, nowMs);
			const hidden = view.kind === "hidden";
			const loading = view.kind === "loading";
			const percent = hidden || loading ? null : view.percent;
			const fraction = percent === null ? 0 : percent / 100;
			const tone = hidden ? "waiting" : loading ? "waiting" : view.tone;
			const reset = hidden || loading ? null : view.resetLabel;
			const resetMs = hidden || loading ? null : view.resetMs;
			const used = hidden || loading ? "…" : `${view.label} used`;
			const left = resetMs == null ? 0 : Math.max(0, Math.ceil((resetMs - nowMs) / 1000));
			const label = triggerLabel(showPercent, percent, loading);

			React.useEffect(() => {
				if (!usageStats || hidden || loading || percent == null) return;
				recordSnapshot(userId, percent, resetMs, retainDays());
			}, [usageStats, hidden, loading, percent, resetMs, userId]);

			React.useEffect(() => {
				if (hidden || !open || historyOpen) return;
				const panel = document.createElement("div");
				panel.className = "bgb-weekly-usage__panel";
				panel.setAttribute("role", "tooltip");
				const usedEl = document.createElement("div");
				usedEl.className = "bgb-weekly-usage__used";
				usedEl.textContent = used;
				panel.append(usedEl);
				if (resetMs != null) {
					const resetEl = document.createElement("div");
					resetEl.className = "bgb-weekly-usage__reset";
					resetEl.textContent = `Resets in ${formatResetCountdown(left)}`;
					panel.append(resetEl);
				}
				document.body.append(panel);
				const place = (): void => {
					const anchor = buttonRef.current ?? document.querySelector<HTMLElement>(".bgb-weekly-usage");
					if (anchor) placeUsagePanel(panel, anchor);
				};
				place();
				window.addEventListener("resize", place);
				window.addEventListener("scroll", place, true);
				return () => {
					window.removeEventListener("resize", place);
					window.removeEventListener("scroll", place, true);
					panel.remove();
				};
			}, [hidden, open, loading, historyOpen, used, left, resetMs]);

			const show = (): void => {
				if (historyOpen) return;
				window.clearTimeout(delayRef.current);
				delayRef.current = window.setTimeout(() => setOpen(true), HOVER_DELAY_MS);
			};
			const hide = (): void => {
				window.clearTimeout(delayRef.current);
				setOpen(false);
			};
			const openHistory = (event: { preventDefault(): void; stopPropagation(): void }): void => {
				event.preventDefault();
				event.stopPropagation();
				hide();
				if (usageStats && percent != null) recordSnapshot(userId, percent, resetMs, retainDays());
				setHistoryOpen(true);
			};
			if (hidden) return null;
			return jsx("span", {
				className: "bgb-weekly-usage-wrap",
				children: [
					jsx("button", {
						type: "button",
						ref: buttonRef,
						className: label != null ? "bgb-weekly-usage bgb-weekly-usage--labeled" : "bgb-weekly-usage",
						"data-tone": tone,
						"data-open": open || undefined,
						"data-show-percent": label != null || undefined,
						"aria-label": loading ? "Weekly usage, loading" : `Weekly usage ${view.label}${reset === null ? "" : `, ${reset.toLowerCase()}`}`,
						"aria-valuemin": 0,
						"aria-valuemax": 100,
						"aria-valuenow": loading ? undefined : percent,
						"aria-busy": loading || undefined,
						onMouseEnter: show,
						onMouseLeave: hide,
						onFocus: () => {
							if (!historyOpen) setOpen(true);
						},
						onBlur: hide,
						onMouseDown: hide,
						onClick: openHistory,
						children: [
							jsx(
								"svg",
								{
									width: RING_SIZE,
									height: RING_SIZE,
									viewBox: `0 0 ${RING_SIZE} ${RING_SIZE}`,
									className: "bgb-weekly-usage__ring",
									"aria-hidden": true,
									children: [
										jsx("circle", { cx: RING_CENTER, cy: RING_CENTER, r: RING_RADIUS, className: "bgb-weekly-usage__ring-track" }, "track"),
										jsx(
											"circle",
											{
												cx: RING_CENTER,
												cy: RING_CENTER,
												r: RING_RADIUS,
												className: "bgb-weekly-usage__ring-fill",
												strokeDasharray: RING_CIRCUMFERENCE,
												strokeDashoffset: RING_CIRCUMFERENCE * (1 - fraction),
												transform: `rotate(-90 ${RING_CENTER} ${RING_CENTER})`,
											},
											"fill",
										),
									],
								},
								"ring",
							),
							label != null ? jsx("span", { className: "bgb-weekly-usage__label", children: label }, "label") : null,
						],
					}),
					historyOpen
						? jsx(StatsModal, {
								onClose: () => setHistoryOpen(false),
								userId,
								percent,
								resetMs,
							})
						: null,
				],
			});
		};
	};

	return { ComposerRing };
}

globalThis.BetterGrokBot?.define("weekly-usage", createWeeklyUsage);
