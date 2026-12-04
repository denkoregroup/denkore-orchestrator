/**
 * @jest-environment node
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseRegistryEntry } from "@/lib/registry";
import { GitHubActionsRunner, stepOutputSchema, type DispatchRequest, type StepInput } from "..";
import { EXAMPLE_REGISTRY_DIR } from "@/test-utils/registry";

async function input(): Promise<StepInput> {
  const source = await readFile(path.join(EXAMPLE_REGISTRY_DIR, "example-app.yaml"), "utf8");
  return {
    runId: "6f1c2b9e-4a3d-4c1e-9b7a-2d5e8f0a1b3c",
    step: "spec",
    registryEntry: parseRegistryEntry(source),
    task: "Draft the spec for the booking flow",
    toolAllowlist: ["Read", "Edit"],
    model: "example-model",
    maxTurns: 40,
    timeoutSeconds: 1800,
    branch: "denkore/run-123",
  };
}

describe("GitHubActionsRunner", () => {
  it("sends a workflow_dispatch request for the repo and returns a step key", async () => {
    const sent: Array<{ repo: string; request: DispatchRequest }> = [];
    const runner = new GitHubActionsRunner({
      repo: "denkoregroup/agents",
      workflow: "step.yml",
      send: async (repo, request) => void sent.push({ repo, request }),
    });
    const dispatch = await runner.dispatch(await input());
    expect(dispatch.stepKey).toBe("6f1c2b9e-4a3d-4c1e-9b7a-2d5e8f0a1b3c:spec:1");
    expect(runner.dispatched).toHaveLength(1);
    expect(runner.dispatched[0].url).toBe(
      "https://api.github.com/repos/denkoregroup/agents/actions/workflows/step.yml/dispatches",
    );
    expect(sent.map((s) => s.repo)).toEqual(["denkoregroup/agents"]);
    expect(sent[0].request).toBe(runner.dispatched[0]);
  });

  // GitHub refuses a workflow_dispatch that carries an input the caller workflow doesn't declare.
  it("sends exactly the inputs the caller workflow declares", async () => {
    const runner = new GitHubActionsRunner({ repo: "denkoregroup/agents", workflow: "step.yml", send: async () => {} });
    await runner.dispatch(await input());
    const { inputs } = runner.dispatched[0].body as { inputs: Record<string, string> };
    expect(Object.keys(inputs).sort()).toEqual(
      ["branch", "max_turns", "model", "registry_id", "run_id", "step", "step_key", "task", "tool_allowlist"],
    );
  });

  it("fails the dispatch, recording nothing, when GitHub refuses it", async () => {
    const runner = new GitHubActionsRunner({
      repo: "denkoregroup/agents",
      workflow: "step.yml",
      send: async () => {
        throw new Error("GitHub refused the dispatch (403)");
      },
    });
    await expect(runner.dispatch(await input())).rejects.toThrow("refused");
    expect(runner.dispatched).toHaveLength(0);
  });

  it("rejects invalid input without sending", async () => {
    const send = jest.fn();
    const runner = new GitHubActionsRunner({ repo: "denkoregroup/agents", workflow: "step.yml", send });
    await expect(runner.dispatch({ ...(await input()), maxTurns: 0 })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("stepOutputSchema", () => {
  const base = { status: "succeeded", result: {}, costUsd: 0, sessionId: "s" };

  it("requires a commit SHA or a PR link", () => {
    expect(stepOutputSchema.safeParse(base).success).toBe(false);
    expect(stepOutputSchema.safeParse({ ...base, commitSha: "abcdef1" }).success).toBe(true);
    expect(
      stepOutputSchema.safeParse({ ...base, prUrl: "https://github.com/o/r/pull/1" }).success,
    ).toBe(true);
  });

  it("rejects a negative cost", () => {
    expect(stepOutputSchema.safeParse({ ...base, commitSha: "abcdef1", costUsd: -1 }).success).toBe(
      false,
    );
  });
});
