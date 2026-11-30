/**
 * @jest-environment node
 */
import { generateKeyPairSync } from "node:crypto";
import { createConductorSender } from "../github-actions";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const env = { CONDUCTOR_APP_ID: "5998596", CONDUCTOR_APP_PRIVATE_KEY: Buffer.from(privateKey).toString("base64") };
const request = {
  url: "https://api.github.com/repos/denkoregroup/agent-sandbox/actions/workflows/agent-step.yml/dispatches",
  body: { ref: "main", inputs: { step: "build_test" } },
};

function fakeGitHub(dispatchStatus: number) {
  const seen: Array<{ url: string; auth: string; body?: string }> = [];
  const fetchFn = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    seen.push({ url: u, auth: String((init?.headers as Record<string, string>).Authorization), body: init?.body as string | undefined });
    if (u.endsWith("/installation")) return new Response(JSON.stringify({ id: 77 }), { status: 200 });
    if (u.endsWith("/access_tokens")) return new Response(JSON.stringify({ token: "ghs_install" }), { status: 201 });
    return new Response(dispatchStatus === 204 ? null : "Resource not accessible", { status: dispatchStatus });
  }) as unknown as typeof fetch;
  return { fetchFn, seen };
}

describe("createConductorSender", () => {
  it("dispatches with the installation token, not the app JWT", async () => {
    const { fetchFn, seen } = fakeGitHub(204);
    await createConductorSender(env, fetchFn)("denkoregroup/agent-sandbox", request);
    const dispatch = seen[seen.length - 1];
    expect(dispatch.url).toBe(request.url);
    expect(dispatch.auth).toBe("Bearer ghs_install");
    expect(JSON.parse(dispatch.body as string)).toEqual(request.body);
  });

  it("fails loudly when GitHub refuses the dispatch", async () => {
    const { fetchFn } = fakeGitHub(403);
    await expect(createConductorSender(env, fetchFn)("denkoregroup/agent-sandbox", request)).rejects.toThrow(
      /refused the dispatch to denkoregroup\/agent-sandbox \(403\)/,
    );
  });

  it("fails loudly, without calling GitHub, when the app credentials are missing", async () => {
    const { fetchFn } = fakeGitHub(204);
    await expect(createConductorSender({}, fetchFn)("denkoregroup/agent-sandbox", request)).rejects.toThrow(/CONDUCTOR_APP_ID/);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
