import { createPrivateKey, createSign } from "node:crypto";

export const GITHUB_API = "https://api.github.com";

const HEADERS = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "denkore-orchestrator",
} as const;

export interface AppCredentials {
  appId: string;
  /** PEM text. */
  privateKey: string;
}

/**
 * The key arrives from an env var, which cannot hold line breaks on Vercel: either
 * base64 of the .pem file, or the PEM text with literal "\n" in place of line breaks.
 */
export function parsePrivateKey(raw: string): string {
  const value = raw.trim();
  if (value.startsWith("-----BEGIN")) return value.replace(/\\n/g, "\n");
  return Buffer.from(value, "base64").toString("utf8");
}

export function conductorAppFromEnv(env: Record<string, string | undefined> = process.env): AppCredentials {
  const appId = env.CONDUCTOR_APP_ID;
  const key = env.CONDUCTOR_APP_PRIVATE_KEY;
  if (!appId || !key) {
    throw new Error("CONDUCTOR_APP_ID and CONDUCTOR_APP_PRIVATE_KEY must be set to dispatch agent steps");
  }
  return { appId, privateKey: parsePrivateKey(key) };
}

const base64url = (value: Buffer | string) => Buffer.from(value).toString("base64url");

/** A 9-minute app JWT (GitHub allows at most 10), backdated a minute for clock drift. */
export function createAppJwt(app: AppCredentials, nowSeconds: number): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iat: nowSeconds - 60, exp: nowSeconds + 540, iss: app.appId }));
  const signature = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(createPrivateKey(app.privateKey));
  return `${header}.${payload}.${base64url(signature)}`;
}

async function githubJson<T>(
  fetchFn: typeof fetch,
  method: "GET" | "POST",
  path: string,
  bearer: string,
  body?: unknown,
): Promise<T> {
  const response = await fetchFn(`${GITHUB_API}${path}`, {
    method,
    headers: { ...HEADERS, Authorization: `Bearer ${bearer}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`GitHub ${method} ${path} failed (${response.status}): ${await response.text()}`);
  return (await response.json()) as T;
}

/**
 * A short-lived token for the app's installation on one repo, limited to that repo and to the
 * permissions asked for. Throws if the app is not installed there.
 */
export async function installationToken(
  app: AppCredentials,
  repo: string,
  permissions: Record<string, "read" | "write">,
  { fetchFn = fetch, nowSeconds = Math.floor(Date.now() / 1000) }: { fetchFn?: typeof fetch; nowSeconds?: number } = {},
): Promise<string> {
  const jwt = createAppJwt(app, nowSeconds);
  const installation = await githubJson<{ id: number }>(fetchFn, "GET", `/repos/${repo}/installation`, jwt);
  const [, name] = repo.split("/");
  const token = await githubJson<{ token: string }>(
    fetchFn,
    "POST",
    `/app/installations/${installation.id}/access_tokens`,
    jwt,
    { repositories: [name], permissions },
  );
  return token.token;
}
