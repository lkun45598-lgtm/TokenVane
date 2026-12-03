import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function seedCodexAccounts(root: string) {
  const jwt = (claims: object) =>
    Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url") +
    "." +
    Buffer.from(JSON.stringify(claims)).toString("base64url") +
    ".synthetic";
  const workspace = "native-fixture-workspace";
  const idToken = (user: string) =>
    jwt({ sub: user, email: `${user}@example.test` });
  const credentials = (user: string) => ({
    auth_mode: "chatgpt",
    OPENAI_API_KEY: null,
    tokens: {
      account_id: workspace,
      id_token: idToken(user),
      access_token: jwt({
        sub: user,
        exp: Math.floor(Date.now() / 1000) + 86400,
      }),
      refresh_token: `synthetic-refresh-${user}`,
    },
    last_refresh: new Date().toISOString(),
  });
  mkdirSync(join(root, "legacy-codex-accounts"), { recursive: true });
  writeFileSync(
    join(root, ".codex/auth.json"),
    JSON.stringify(credentials("native-a")),
  );
  writeFileSync(
    join(root, "legacy-codex-accounts/accounts.json"),
    JSON.stringify({
      accounts: ["native-a", "native-b"].map((user) => ({
        id: user,
        email: `${user}@example.test`,
        identity: { workspaceId: workspace, userId: user },
        credentials: credentials(user),
      })),
      pending: null,
      recovery_conflict: false,
    }),
  );
}
