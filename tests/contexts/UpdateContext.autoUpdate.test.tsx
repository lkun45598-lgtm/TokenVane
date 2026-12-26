import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateProvider, useUpdate } from "@/contexts/UpdateContext";

const release = {
  version: "8.2.0",
  name: "TokenVane-8.2.0-Windows-x64.zip",
  size: 1048576,
  notes: "New",
};
const api = vi.hoisted(() => ({
  check: vi.fn(),
  downloadAppUpdate: vi.fn(),
  installUpdateAndRestart: vi.fn(),
  getAutoUpdateStatus: vi.fn(),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));
vi.mock("@/lib/api/settings", () => ({ settingsApi: api }));
vi.mock("@/lib/updater", () => ({ checkForUpdate: api.check }));

function mount() {
  return renderHook(useUpdate, { wrapper: UpdateProvider });
}

describe("TokenVane stable releases", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.getAutoUpdateStatus.mockResolvedValue({
      supported: true,
      ready: null,
      routingInUse: false,
    });
    api.check.mockResolvedValue(release);
    api.downloadAppUpdate.mockResolvedValue(release);
    api.installUpdateAndRestart.mockResolvedValue(true);
  });
  afterEach(() => vi.useRealTimers());

  it("only checks on startup and every six hours, never downloads silently", async () => {
    const { result } = mount();
    expect(api.check).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(12000));
    expect(result.current.showPrompt).toBe(true);
    expect(api.check).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(6 * 3600000));
    expect(api.check).toHaveBeenCalledTimes(2);
    expect(api.downloadAppUpdate).not.toHaveBeenCalled();
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
  });

  it("respects an opt-out after restarting and still permits a manual check", async () => {
    const first = mount();
    act(() => first.result.current.toggleAutomatic(false));
    first.unmount();
    const { result } = mount();
    await act(async () => vi.advanceTimersByTimeAsync(7 * 3600000));
    expect(api.check).not.toHaveBeenCalled();
    await act(async () => result.current.check());
    expect(result.current.release).toEqual(release);
  });

  it("dismisses only one version while leaving the About page usable", async () => {
    const first = mount();
    await act(async () => first.result.current.check());
    act(() => first.result.current.dismiss());
    first.unmount();
    const { result } = mount();
    await act(async () => result.current.check());
    expect(result.current.showPrompt).toBe(false);
    expect(result.current.hasUpdate).toBe(true);
    api.check.mockResolvedValueOnce({ ...release, version: "8.2.1" });
    await act(async () => result.current.check());
    expect(result.current.showPrompt).toBe(true);
  });

  it("keeps offline and damaged downloads distinct from an up-to-date result", async () => {
    const { result } = mount();
    api.check.mockRejectedValueOnce(new Error("offline"));
    await act(async () => result.current.check());
    expect(result.current.error).toBe("offline");
    expect(result.current.checked).toBe(false);
    await act(async () => result.current.check());
    api.downloadAppUpdate.mockRejectedValueOnce("SHA-256 mismatch");
    await act(async () => {
      await result.current.download();
    });
    expect(result.current.error).toContain("SHA-256");
    expect(result.current.ready).toBe(false);
    await act(async () => {
      await result.current.install();
    });
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
  });

  it("prevents duplicate operations and never installs a withdrawn release", async () => {
    const { result } = mount();
    await act(async () =>
      Promise.all([result.current.check(), result.current.check()]),
    );
    expect(api.check).toHaveBeenCalledTimes(1);
    await act(async () => {
      await Promise.all([result.current.download(), result.current.download()]);
    });
    expect(api.downloadAppUpdate).toHaveBeenCalledTimes(1);
    expect(result.current.ready).toBe(true);
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
    api.installUpdateAndRestart.mockResolvedValueOnce(false);
    api.check.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.install();
    });
    expect(result.current.hasUpdate).toBe(false);
    expect(result.current.ready).toBe(false);
    expect(result.current.step).toBeNull();
  });

  it("restores verified information from the running app after a webview reload", async () => {
    api.getAutoUpdateStatus.mockResolvedValue({
      supported: true,
      ready: release,
      routingInUse: true,
    });
    const { result } = mount();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(result.current.ready).toBe(true);
    expect(result.current.routingInUse).toBe(true);
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
  });
});
