import { afterEach, describe, expect, it, mock } from "bun:test";
import { createPanel } from "./panel-manager.js";

describe("createPanel", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

  afterEach(() => {
    for (const [key, descriptor] of Object.entries({
      window: originalWindow,
      document: originalDocument,
    })) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });

  function makePanel(side: "nav" | "agent" = "nav") {
    const setPref = mock();
    const panels = {
      getBoundingClientRect: () => ({ left: 0, right: 1200, top: 0, height: 600 }),
    };
    Object.assign(globalThis, {
      window: { shellApi: { setPref } },
      document: { getElementById: (id: string) => id === "panels" ? panels : null },
    });

    const isNav = side === "nav";
    const panel = {
      style: { flex: "", display: "" },
      getBoundingClientRect: () => isNav
        ? { left: 0, right: 280 }
        : { left: 800, right: 1200 },
    };
    const toggle = { style: { left: "", right: "" }, setAttribute: mock() };
    const manager = createPanel(side, {
      panel, toggle, resizeHandle: { style: {} },
      label: isNav ? "Navigator" : "Agent",
      defaultWidth: isNav ? 280 : 400,
      direction: isNav ? 1 : -1,
    });
    return { manager, panel, toggle, setPref };
  }

  it("starts visible by default", () => {
    const { manager, toggle } = makePanel();
    manager.initPrefs(null, null);
    expect(manager.isVisible()).toBe(true);
    expect(toggle.style.left).toBe("288px");
  });

  it("saves the closed mode and restores the last open mode", () => {
    const { manager, panel, setPref } = makePanel();
    manager.initPrefs(null, "tiles");
    manager.toggle();
    expect(manager.isVisible()).toBe(false);
    expect(panel.style.display).toBe("none");
    expect(setPref).toHaveBeenCalledWith("sidebar-mode", "closed");

    manager.toggle();
    expect(manager.isVisible()).toBe(true);
    expect(manager.getMode()).toBe("tiles");
    expect(setPref).toHaveBeenLastCalledWith("sidebar-mode", "tiles");
  });

  it("applies the saved panel width", () => {
    const { manager, panel } = makePanel();
    manager.initPrefs(350, "files");
    expect(manager.loadPref("panel-width-nav")).toBe(350);
    expect(panel.style.flex).toBe("0 0 350px");
  });

  it("positions the right panel toggle to the left of the panel", () => {
    const { manager, toggle } = makePanel("agent");
    manager.initPrefs(null, null);
    expect(manager.isVisible()).toBe(true);
    expect(toggle.style.right).toBe("408px");
    expect(toggle.style.left).toBe("");
  });
});
