import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import plugin from "./plugin.ts";
import { barView, currentSummary, formatCountdown, formatPercent, formatResetCountdown, openModalDialog, placeUsagePanel, resetLabel, resetTitle, triggerLabel } from "./runtime.ts";

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

describe("currentSummary", () => {
	test("uses the value when ready and the previous value while loading or failed", () => {
		expect(currentSummary({ status: "ready", value: { sandUsagePercent: 5 } })).toEqual({ sandUsagePercent: 5 });
		expect(currentSummary({ status: "loading", previous: { sandUsagePercent: 6 } })).toEqual({ sandUsagePercent: 6 });
		expect(currentSummary({ status: "failed", previous: null })).toBeNull();
		expect(currentSummary({ status: "empty" })).toBeNull();
		expect(currentSummary(undefined)).toBeNull();
	});
});

describe("formatPercent", () => {
	test("clamps and rounds like the app's meter", () => {
		expect(formatPercent(42.4)).toBe(new Intl.NumberFormat(undefined, { style: "percent" }).format(0.42));
		expect(formatPercent(0.2)).toBe(new Intl.NumberFormat(undefined, { style: "percent" }).format(0.01));
		expect(formatPercent(250)).toBe(new Intl.NumberFormat(undefined, { style: "percent" }).format(1));
		expect(formatPercent(Number.NaN)).toBe(new Intl.NumberFormat(undefined, { style: "percent" }).format(0));
	});
});

describe("triggerLabel", () => {
	test("stays off by default, like Void++ UsageDisplay showPercent", () => {
		expect(plugin.version).toBe("0.1.8");
		expect(plugin.settings?.showPercent).toMatchObject({ type: "boolean", default: false });
		expect(triggerLabel(false, 42, false)).toBeNull();
		expect(triggerLabel(false, null, true)).toBeNull();
	});

	test("renders the used percent beside the ring when the setting is on", () => {
		expect(triggerLabel(true, 42.4, false)).toBe(formatPercent(42.4));
		expect(triggerLabel(true, 0, false)).toBe(formatPercent(0));
		expect(triggerLabel(true, null, true)).toBe("…");
		expect(triggerLabel(true, null, false)).toBe("—");
	});
});

describe("resetLabel", () => {
	test("counts whole days up", () => {
		expect(resetLabel(NOW + DAY / 2, NOW)).toBe("Resets in 1 day");
		expect(resetLabel(NOW + 2.5 * DAY, NOW)).toBe("Resets in 3 days");
		expect(resetLabel(NOW - 1, NOW)).toBe("Resets soon");
		expect(resetLabel(null, NOW)).toBeNull();
	});
});

describe("resetTitle", () => {
	test("gives the exact reset moment only while it is still ahead", () => {
		const format = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
		expect(resetTitle(NOW + 2.5 * DAY, NOW)).toBe(`Resets ${format.format(NOW + 2.5 * DAY)}`);
		expect(resetTitle(NOW, NOW)).toBeNull();
		expect(resetTitle(NOW - DAY, NOW)).toBeNull();
		expect(resetTitle(undefined, NOW)).toBeNull();
		expect(resetTitle(Number.NaN, NOW)).toBeNull();
	});
});

describe("formatResetCountdown", () => {
	test("matches Void++ UsageDisplay hover wording", () => {
		expect(formatCountdown(0)).toBe("0:00");
		expect(formatCountdown(65)).toBe("1:05");
		expect(formatCountdown(3661)).toBe("1:01:01");
		expect(formatResetCountdown(0)).toBe("0:00");
		expect(formatResetCountdown(65)).toBe("1:05");
		expect(formatResetCountdown(86_400 + 65)).toBe("1d 1:05");
		expect(formatResetCountdown(2 * 86_400 + 3661)).toBe("2d 1:01:01");
	});
});

describe("barView", () => {
	test("unknown or empty weekly percent still shows the waiting ring, not a hidden unmount", () => {
		expect(barView({ status: "loading" }, NOW)).toEqual({ kind: "loading" });
		expect(barView({ status: "idle" }, NOW)).toEqual({ kind: "loading" });
		expect(barView({ status: "failed" }, NOW)).toEqual({ kind: "loading" });
		expect(barView({ status: "empty" }, NOW)).toEqual({ kind: "loading" });
		expect(barView({ status: "unavailable" }, NOW)).toEqual({ kind: "loading" });
		expect(barView(undefined, NOW)).toEqual({ kind: "loading" });
		expect(barView({ status: "ready", value: { sandUsagePercent: null } }, NOW)).toEqual({ kind: "loading" });
	});

	test("hides only for enterprise seats (no weekly pool)", () => {
		expect(barView({ status: "ready", value: { enterpriseTeamId: "t", sandUsagePercent: 10 } }, NOW)).toEqual({ kind: "hidden" });
	});

	test("maps the percentage to a clamped meter with a Void++ tone", () => {
		const view = barView({ status: "ready", value: { sandUsagePercent: 85, sandUsageResetTimestampMs: NOW + DAY } }, NOW);
		expect(view).toMatchObject({ kind: "meter", percent: 85, tone: "warning", resetLabel: "Resets in 1 day", resetMs: NOW + DAY });
		expect(view).toMatchObject({ resetTitle: expect.stringMatching(/^Resets \S/) });
		expect(barView({ status: "ready", value: { sandUsagePercent: 30 } }, NOW)).toMatchObject({
			tone: "normal",
			percent: 30,
			resetLabel: null,
			resetTitle: null,
		});
		expect(barView({ status: "ready", value: { sandUsagePercent: 50, sandUsageResetTimestampMs: NOW - 1 } }, NOW)).toMatchObject({
			resetLabel: "Resets soon",
			resetTitle: null,
		});
		expect(barView({ status: "ready", value: { sandUsagePercent: 140 } }, NOW)).toMatchObject({ tone: "danger", percent: 100 });
		expect(barView({ status: "failed", previous: { sandUsagePercent: 12 } }, NOW)).toMatchObject({ kind: "meter", percent: 12 });
	});
});

describe("placeUsagePanel", () => {
	test("pins the panel above the ring, 8px gap, right-aligned", () => {
		const style: Record<string, string> = {};
		const panel = { style } as unknown as HTMLElement;
		const anchor = {
			getBoundingClientRect: () =>
				({ x: 700, y: 500, top: 500, right: 728, bottom: 528, left: 700, width: 28, height: 28, toJSON() {} }) as DOMRect,
		} as unknown as HTMLElement;
		const prevW = Object.getOwnPropertyDescriptor(globalThis, "innerWidth");
		const prevH = Object.getOwnPropertyDescriptor(globalThis, "innerHeight");
		Object.defineProperty(globalThis, "innerWidth", { configurable: true, value: 800 });
		Object.defineProperty(globalThis, "innerHeight", { configurable: true, value: 600 });
		try {
			placeUsagePanel(panel, anchor);
			expect(style.position).toBe("fixed");
			expect(style.right).toBe("72px");
			expect(style.bottom).toBe("108px");
			expect(style.left).toBe("auto");
			expect(style.top).toBe("auto");
		} finally {
			if (prevW) Object.defineProperty(globalThis, "innerWidth", prevW);
			else Reflect.deleteProperty(globalThis, "innerWidth");
			if (prevH) Object.defineProperty(globalThis, "innerHeight", prevH);
			else Reflect.deleteProperty(globalThis, "innerHeight");
		}
	});
});

describe("usage control hit testing", () => {
	const css = readFileSync(join(dirname(import.meta.path), "styles.css"), "utf8");

	test("the wrap and ring keep pointer-events auto so official row pointer-events none cannot eat hover or click", () => {
		expect(css).toContain(".bgb-weekly-usage-wrap");
		expect(css).not.toMatch(/\.bgb-weekly-usage-wrap\s*\{[^}]*display:\s*contents/);
		expect(css).toMatch(/\.bgb-weekly-usage-wrap\s*\{[^}]*pointer-events:\s*auto/);
		expect(css).toMatch(/\.sand-prompt-actions-trailing \.bgb-weekly-usage\s*\{[^}]*pointer-events:\s*auto/);
	});
});

describe("openModalDialog", () => {
	beforeAll(() => GlobalRegistrator.register());
	afterAll(() => GlobalRegistrator.unregister());

	test("shows a closed dialog in place, without moving it to document.body", () => {
		const host = document.createElement("div");
		const dialog = document.createElement("dialog");
		document.body.append(host);
		host.append(dialog);
		try {
			expect(dialog.open).toBe(false);
			openModalDialog(dialog);
			expect(dialog.open).toBe(true);
			expect(dialog.parentElement).toBe(host);
			dialog.close();
			openModalDialog(dialog);
			expect(dialog.open).toBe(true);
			expect(dialog.parentElement).toBe(host);
		} finally {
			dialog.close();
			host.remove();
		}
	});

	test("ignores non-dialog nodes and dialogs that are already open", () => {
		const div = document.createElement("div");
		expect(() => openModalDialog(div)).not.toThrow();
		expect(() => openModalDialog(null)).not.toThrow();
		const dialog = document.createElement("dialog");
		document.body.append(dialog);
		try {
			dialog.showModal();
			expect(() => openModalDialog(dialog)).not.toThrow();
			expect(dialog.open).toBe(true);
			expect(dialog.parentElement).toBe(document.body);
		} finally {
			dialog.close();
			dialog.remove();
		}
	});
});
