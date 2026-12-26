import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutoUpdatePrompt } from "@/components/AutoUpdatePrompt";
import { UpdateProvider, useUpdate } from "@/contexts/UpdateContext";

const pkg = {
  version: "8.2.0",
  name: "TokenVane-8.2.0-macOS-arm64.zip",
  size: 1048576,
  notes: "<script>text only</script>",
};
const api = vi.hoisted(() => ({
  check: vi.fn(),
  downloadAppUpdate: vi.fn(),
  installUpdateAndRestart: vi.fn(),
  getAutoUpdateStatus: vi.fn(),
  showUpdatePackage: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ i18n: { language: "zh" } }),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));
vi.mock("@/lib/api/settings", () => ({ settingsApi: api }));
vi.mock("@/lib/updater", () => ({ checkForUpdate: api.check }));

function ManualCheck() {
  const { check } = useUpdate();
  return <button onClick={() => void check()}>检查更新</button>;
}
function setup() {
  const user = userEvent.setup();
  render(
    <UpdateProvider>
      <ManualCheck />
      <AutoUpdatePrompt />
    </UpdateProvider>,
  );
  return user;
}
describe("AutoUpdatePrompt", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    api.check.mockResolvedValue(pkg);
    api.downloadAppUpdate.mockResolvedValue(pkg);
    api.installUpdateAndRestart.mockResolvedValue(true);
    api.getAutoUpdateStatus.mockResolvedValue({
      supported: true,
      ready: null,
      routingInUse: true,
    });
    api.showUpdatePackage.mockResolvedValue(undefined);
  });

  it("requires separate download and install clicks, passing only the selected version", async () => {
    const user = setup();
    expect(screen.queryByText("下载并校验")).toBeNull();
    await user.click(screen.getByText("检查更新"));
    expect(await screen.findByText(/macOS-arm64.zip/)).toBeVisible();
    await user.click(screen.getByText("查看更新内容"));
    expect(screen.getByText(pkg.notes)).toBeInTheDocument();
    expect(api.downloadAppUpdate).not.toHaveBeenCalled();
    await user.click(screen.getByText("下载并校验"));
    expect(api.downloadAppUpdate).toHaveBeenCalledWith("8.2.0");
    expect(await screen.findByText(/本机路由正在使用/)).toBeVisible();
    await user.click(screen.getByText("打开文件夹"));
    expect(api.showUpdatePackage).toHaveBeenCalledOnce();
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
    await user.click(screen.getByText("安装并重启"));
    await waitFor(() =>
      expect(api.installUpdateAndRestart).toHaveBeenCalledWith("8.2.0"),
    );
  });

  it("allows a failed download to be retried and dismissed without installation", async () => {
    api.downloadAppUpdate.mockRejectedValueOnce("文件校验失败");
    const user = setup();
    await user.click(screen.getByText("检查更新"));
    await user.click(await screen.findByText("下载并校验"));
    expect(await screen.findByRole("alert")).toHaveTextContent("文件校验失败");
    expect(screen.queryByText("安装并重启")).toBeNull();
    await user.click(screen.getByText("下载并校验"));
    expect(await screen.findByText("安装并重启")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "此版本不再提醒" }));
    expect(screen.queryByText("安装并重启")).toBeNull();
    expect(api.installUpdateAndRestart).not.toHaveBeenCalled();
  });
});
