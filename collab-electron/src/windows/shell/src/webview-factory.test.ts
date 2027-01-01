import { describe, test, expect } from "bun:test";
import {
  normalizeShortcutKey,
  isFocusSearchShortcut,
  shouldReloadAfterGone,
  CRASH_RELOAD_MIN_INTERVAL_MS,
} from "./webview-factory.js";

// -- normalizeShortcutKey --

describe("normalizeShortcutKey", () => {
  test("lowercases single character keys", () => {
    expect(normalizeShortcutKey("K")).toBe("k");
    expect(normalizeShortcutKey("A")).toBe("a");
  });

  test("preserves already lowercase single characters", () => {
    expect(normalizeShortcutKey("k")).toBe("k");
  });

  test("does not lowercase multi-character keys", () => {
    expect(normalizeShortcutKey("Enter")).toBe("Enter");
    expect(normalizeShortcutKey("Shift")).toBe("Shift");
    expect(normalizeShortcutKey("ArrowUp")).toBe("ArrowUp");
  });

  test("returns null for null/undefined/empty", () => {
    expect(normalizeShortcutKey(null)).toBeNull();
    expect(normalizeShortcutKey(undefined)).toBeNull();
    expect(normalizeShortcutKey("")).toBeNull();
  });
});

// -- isFocusSearchShortcut --

describe("isFocusSearchShortcut", () => {
  test("returns true for Cmd+K (keyDown)", () => {
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "k", code: "KeyK", meta: true,
    })).toBe(true);
  });

  test("returns true for Ctrl+K (keydown)", () => {
    expect(isFocusSearchShortcut({
      type: "keydown", key: "k", code: "KeyK", ctrlKey: true,
    })).toBe(true);
  });

  test("returns true for Cmd+K with uppercase key", () => {
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "K", code: "KeyK", metaKey: true,
    })).toBe(true);
  });

  test("returns false without command modifier", () => {
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "k", code: "KeyK",
    })).toBe(false);
  });

  test("returns false for wrong key", () => {
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "l", code: "KeyL", meta: true,
    })).toBe(false);
  });

  test("returns false for keyUp events", () => {
    expect(isFocusSearchShortcut({
      type: "keyUp", key: "k", code: "KeyK", meta: true,
    })).toBe(false);
  });

  test("returns false for auto-repeat", () => {
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "k", code: "KeyK",
      meta: true, isAutoRepeat: true,
    })).toBe(false);
  });

  test("returns false for repeat", () => {
    expect(isFocusSearchShortcut({
      type: "keydown", key: "k", code: "KeyK",
      ctrlKey: true, repeat: true,
    })).toBe(false);
  });

  test("returns false for null input", () => {
    expect(isFocusSearchShortcut(null)).toBe(false);
  });

  test("returns false for undefined input", () => {
    expect(isFocusSearchShortcut(undefined)).toBe(false);
  });

  test("matches by code even if key differs", () => {
    // On some layouts, key might differ but code is KeyK
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "x", code: "KeyK", meta: true,
    })).toBe(true);
  });

  test("matches by key even if code differs", () => {
    // On some layouts, code might differ but key is "k"
    expect(isFocusSearchShortcut({
      type: "keyDown", key: "k", code: "SomeOtherCode", meta: true,
    })).toBe(true);
  });
});

// -- shouldReloadAfterGone --

describe("shouldReloadAfterGone", () => {
  test("reloads after a renderer crash when there was no prior reload", () => {
    expect(shouldReloadAfterGone(
      { reason: "crashed", exitCode: 133 }, 1_000_000, null,
    )).toBe(true);
  });

  test("reloads after an OOM crash", () => {
    expect(shouldReloadAfterGone(
      { reason: "oom", exitCode: -536870904 }, 1_000_000, null,
    )).toBe(true);
  });

  test("reloads when the event carries no details", () => {
    expect(shouldReloadAfterGone(
      undefined, 1_000_000, null,
    )).toBe(true);
  });

  test("does not reload on clean-exit (normal teardown)", () => {
    expect(shouldReloadAfterGone(
      { reason: "clean-exit", exitCode: 0 }, 1_000_000, null,
    )).toBe(false);
  });

  test("does not reload again within the crash-loop interval", () => {
    const last = 1_000_000;
    expect(shouldReloadAfterGone(
      { reason: "crashed" }, last + 5_000, last,
    )).toBe(false);
    expect(shouldReloadAfterGone(
      { reason: "crashed" }, last + CRASH_RELOAD_MIN_INTERVAL_MS - 1, last,
    )).toBe(false);
  });

  test("reloads again once the crash-loop interval has passed", () => {
    const last = 1_000_000;
    expect(shouldReloadAfterGone(
      { reason: "crashed" }, last + CRASH_RELOAD_MIN_INTERVAL_MS, last,
    )).toBe(true);
    expect(shouldReloadAfterGone(
      { reason: "crashed" }, last + CRASH_RELOAD_MIN_INTERVAL_MS + 60_000, last,
    )).toBe(true);
  });
});
