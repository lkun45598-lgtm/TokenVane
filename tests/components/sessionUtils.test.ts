import { describe, expect, it, vi } from "vitest";
import {
  buildCdResumeCommand,
  canDeleteSession,
  getSessionLastText,
  getSessionTimeBucket,
  groupSessionsByProject,
  groupSessionsByTime,
  isArchivedSession,
  formatMessageTime,
  nativeDeleteHintKey,
} from "@/components/sessions/utils";
import type { SessionMeta } from "@/types";

// 直接替换 @/lib/platform 的 mock 在 utils.ts 的模块图里不生效（vite-node 对
// 该文件的导入走了带版本号的实例），改而桩掉 navigator：platform.ts 的
// isWindows() 在调用时读取 userAgent，任何宿主机上结果都确定。
const stubUserAgent = (userAgent: string) =>
  vi.stubGlobal("navigator", { userAgent });

function projectSession(
  providerId: SessionMeta["providerId"],
  sessionId: string,
  projectDir: string,
  lastActiveAt: number,
): SessionMeta {
  return { providerId, sessionId, projectDir, lastActiveAt };
}

describe("session utils", () => {
  it("lets Antigravity CLI sessions be deleted but keeps IDE, ACP, and index-only ones native", () => {
    const agy = (sourcePath?: string): SessionMeta => ({
      providerId: "agy",
      sessionId: "aaa-1",
      sourcePath,
    });
    const log = ".system_generated/logs/transcript_full.jsonl";
    const cli = agy(`/home/u/.gemini/antigravity-cli/brain/aaa-1/${log}`);
    const keyCard = agy(
      `C:\\Users\\u\\.cc-switch\\agy\\p\\antigravity-cli\\brain\\aaa-1\\${log}`,
    );
    const desktop = agy(`/home/u/.gemini/antigravity/brain/aaa-1/${log}`);
    const ide = agy(`/home/u/.gemini/antigravity-ide/brain/aaa-1/${log}`);
    const acp = agy(`/home/u/.gemini/antigravity-acp/brain/aaa-1/${log}`);
    const t3Acp = agy(
      `/home/u/.t3/userdata/providers/antigravity/abc123/antigravity-acp/brain/aaa-1/${log}`,
    );
    const t3AcpWin = agy(
      `C:\\Users\\u\\.t3\\userdata\\providers\\antigravity\\abc123\\antigravity-acp\\brain\\aaa-1\\${log}`,
    );
    const indexOnly = agy();

    expect(canDeleteSession(cli)).toBe(true);
    expect(canDeleteSession(keyCard)).toBe(true);
    expect(nativeDeleteHintKey(cli)).toBeUndefined();
    for (const session of [desktop, ide, acp, t3Acp, t3AcpWin, indexOnly]) {
      expect(canDeleteSession(session)).toBe(false);
      expect(nativeDeleteHintKey(session)).toBe("sessionManager.agyDeleteHint");
    }
    expect(
      canDeleteSession({
        providerId: "copilot",
        sessionId: "s",
        sourcePath: "/x",
      }),
    ).toBe(false);
    // 后端拒绝删除 ZCode 会话（历史和用量记录在它自己的 db.sqlite 里）
    const zcode = {
      providerId: "zcode",
      sessionId: "s",
      sourcePath: "zcode:s",
    };
    expect(canDeleteSession(zcode)).toBe(false);
    expect(nativeDeleteHintKey(zcode)).toBe("sessionManager.zcodeDeleteHint");
  });

  it("groups sessions by project directory, newest group first and unknown last", () => {
    const sessions: SessionMeta[] = [
      projectSession("codex", "unknown", "  ", 50),
      projectSession("codex", "app-new", "/workspace/app", 30),
      projectSession("claude", "docs", "/workspace/docs", 40),
      projectSession("claude", "app-old", "/workspace/app", 10),
    ];

    const groups = groupSessionsByProject(sessions, "未知目录", "Codex 聊天");

    expect(groups.map((group) => group.label)).toEqual([
      "docs",
      "app",
      "未知目录",
    ]);
    expect(groups[1].sessions.map((session) => session.sessionId)).toEqual([
      "app-new",
      "app-old",
    ]);
    expect(groups[2].projectDir).toBeNull();
  });

  it("merges Windows project dirs that differ only in case or separators", () => {
    const sessions: SessionMeta[] = [
      projectSession("claude", "upper", "D:\\projects\\demo", 30),
      projectSession("claude", "lower", "d:\\Projects\\demo\\", 20),
      projectSession("codex", "slash", "d:/projects/demo", 10),
      projectSession("claude", "posix-a", "/work/App", 5),
      projectSession("claude", "posix-b", "/work/app/", 4),
      projectSession("claude", "posix-c", "/work/app", 3),
    ];

    const groups = groupSessionsByProject(sessions, "未知目录", "Codex 聊天");

    expect(
      groups.map((group) => [
        group.projectDir,
        group.sessions.map((session) => session.sessionId),
      ]),
    ).toEqual([
      ["D:\\projects\\demo", ["upper", "lower", "slash"]],
      ["/work/App", ["posix-a"]],
      ["/work/app/", ["posix-b", "posix-c"]],
    ]);
  });

  it("folds Codex desktop project-less chats into one group", () => {
    const sessions: SessionMeta[] = [
      projectSession("codex", "win-a", "C:\\Users\\me\\Documents\\Codex\\2026-11-10\\x20", 40),
      projectSession("codex", "project", "C:\\work\\app", 30),
      projectSession("codex", "win-b", "c:/users/me/documents/Codex/2026-10-30/wo-d/", 20),
      projectSession("codex", "mac", "/Users/me/Documents/Codex/2026-09-20/s", 10),
      projectSession("codex", "nested", "/Users/me/Documents/Codex/2026-09-20/s/work", 5),
    ];

    const groups = groupSessionsByProject(sessions, "未知目录", "Codex 聊天");

    expect(
      groups.map((group) => [
        group.label,
        group.projectDir,
        group.sessions.map((session) => session.sessionId),
      ]),
    ).toEqual([
      ["Codex 聊天", "C:\\Users\\me\\Documents\\Codex", ["win-a", "win-b"]],
      ["app", "C:\\work\\app", ["project"]],
      ["Codex 聊天", "/Users/me/Documents/Codex", ["mac"]],
      ["work", "/Users/me/Documents/Codex/2026-09-20/s/work", ["nested"]],
    ]);
  });

  it("buckets sessions into today / yesterday / this week / earlier", () => {
    // 2026-10-01 is a Thursday; the week starts on Monday 2026-09-28
    const now = new Date(2026, 9, 1, 8, 15).getTime();
    const at = (day: number, hour = 12) =>
      new Date(2026, 8, day, hour).getTime();
    const sessions: SessionMeta[] = [
      { providerId: "claude", sessionId: "a", lastActiveAt: now - 60000 },
      { providerId: "claude", sessionId: "b", lastActiveAt: at(30) },
      { providerId: "claude", sessionId: "c", lastActiveAt: at(28, 9) },
      { providerId: "claude", sessionId: "d", lastActiveAt: at(27) },
    ];

    expect(getSessionTimeBucket(at(28, 0), now)).toBe("thisWeek");
    expect(
      groupSessionsByTime(sessions, now).map((group) => [
        group.bucket,
        group.sessions.map((session) => session.sessionId),
      ]),
    ).toEqual([
      ["today", ["a"]],
      ["yesterday", ["b"]],
      ["thisWeek", ["c"]],
      ["earlier", ["d"]],
    ]);
  });

  it("hides the summary when it repeats the title and marks archived sessions", () => {
    expect(
      getSessionLastText({
        providerId: "gemini",
        sessionId: "g",
        title: "fix: flaky test",
        summary: "fix: flaky test",
      }),
    ).toBe("");
    expect(
      isArchivedSession({
        providerId: "codex",
        sessionId: "x",
        sourcePath: "/Users/me/.codex/archived_sessions/rollout.jsonl",
      }),
    ).toBe(true);
    expect(
      isArchivedSession({
        providerId: "claude",
        sessionId: "c",
        sourcePath: "/Users/me/archived_sessions/a.jsonl",
      }),
    ).toBe(false);
  });

  it("quotes the project directory in the cd-and-resume command", () => {
    stubUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
    expect(buildCdResumeCommand("/tmp/it's", "claude --resume x")).toBe(
      "cd '/tmp/it'\\''s' && claude --resume x",
    );
    vi.unstubAllGlobals();
  });

  it("wraps the resume command with Set-Location for PowerShell on Windows", () => {
    stubUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
    expect(
      buildCdResumeCommand(
        "C:\\work\\it's",
        "$env:OMP_PROFILE='default'; omp --resume 's'",
      ),
    ).toBe(
      "Set-Location 'C:\\work\\it''s'; $env:OMP_PROFILE='default'; omp --resume 's'",
    );
    vi.unstubAllGlobals();
  });

  it("formats message times with the date, adding the year only for past years", () => {
    const thisYear = new Date().getFullYear();
    const recent = new Date(thisYear, 0, 15, 9, 5).getTime();
    const older = new Date(thisYear - 1, 11, 30, 23, 10).getTime();

    expect(formatMessageTime(undefined)).toBe("");
    // 今年：带月日和时分，不带年份
    expect(formatMessageTime(recent)).toMatch(/15/);
    expect(formatMessageTime(recent)).not.toContain(String(thisYear));
    // 往年：带上年份
    expect(formatMessageTime(older)).toContain(String(thisYear - 1));
    expect(formatMessageTime(older)).toMatch(/30/);
  });
});
