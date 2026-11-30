/**
 * @jest-environment node
 */
import { createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import { conductorAppFromEnv, createAppJwt, installationToken, parsePrivateKey } from "../app-auth";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

describe("parsePrivateKey", () => {
  it("reads base64 of the .pem file", () => {
    expect(parsePrivateKey(Buffer.from(privateKey).toString("base64"))).toBe(privateKey);
  });

  it("reads PEM text with literal \\n in place of line breaks", () => {
    const oneLine = privateKey.trim().replace(/\n/g, "\\n");
    expect(parsePrivateKey(oneLine)).toBe(privateKey.trim());
  });

  it("reads PEM text as it is", () => {
    expect(parsePrivateKey(privateKey)).toBe(privateKey.trim());
  });
});

describe("conductorAppFromEnv", () => {
  it("fails loudly when either value is missing", () => {
    expect(() => conductorAppFromEnv({ CONDUCTOR_APP_ID: "1" })).toThrow(/CONDUCTOR_APP_PRIVATE_KEY/);
    expect(() => conductorAppFromEnv({ CONDUCTOR_APP_PRIVATE_KEY: "x" })).toThrow(/CONDUCTOR_APP_ID/);
  });

  it("returns the id and the decoded key", () => {
    const app = conductorAppFromEnv({
      CONDUCTOR_APP_ID: "5998596",
      CONDUCTOR_APP_PRIVATE_KEY: Buffer.from(privateKey).toString("base64"),
    });
    expect(app).toEqual({ appId: "5998596", privateKey });
  });
});

describe("createAppJwt", () => {
  it("is signed RS256 with the app id and a window GitHub accepts", () => {
    const jwt = createAppJwt({ appId: "5998596", privateKey }, 1_800_000_000);
    const [header, payload, signature] = jwt.split(".");
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    expect(claims).toEqual({ iat: 1_800_000_000 - 60, exp: 1_800_000_000 + 540, iss: "5998596" });
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
    const ok = createVerify("RSA-SHA256")
      .update(`${header}.${payload}`)
      .verify(createPublicKey(publicKey), Buffer.from(signature, "base64url"));
    expect(ok).toBe(true);
  });

  it("throws on a key that is not a private key", () => {
    expect(() => createAppJwt({ appId: "1", privateKey: "nope" }, 1)).toThrow();
  });
});

describe("installationToken", () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("looks up the repo's installation, then asks for a token limited to that repo and permission", async () => {
    const calls: Array<{ url: string; method: string; auth: string; body: unknown }> = [];
    const fetchFn = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: String(init?.method),
        auth: String((init?.headers as Record<string, string>).Authorization),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return String(url).endsWith("/installation") ? json({ id: 77 }) : json({ token: "ghs_test" }, 201);
    }) as unknown as typeof fetch;

    const token = await installationToken(
      { appId: "5998596", privateKey },
      "denkoregroup/agent-sandbox",
      { actions: "write" },
      { fetchFn },
    );

    expect(token).toBe("ghs_test");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://api.github.com/repos/denkoregroup/agent-sandbox/installation",
      "POST https://api.github.com/app/installations/77/access_tokens",
    ]);
    expect(calls[0].auth).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(calls[1].body).toEqual({ repositories: ["agent-sandbox"], permissions: { actions: "write" } });
  });

  it("throws, naming the status, when the app is not installed on the repo", async () => {
    const fetchFn = jest.fn(async () => json({ message: "Not Found" }, 404)) as unknown as typeof fetch;
    await expect(
      installationToken({ appId: "1", privateKey }, "denkoregroup/other", { actions: "write" }, { fetchFn }),
    ).rejects.toThrow(/\(404\)/);
  });
});
