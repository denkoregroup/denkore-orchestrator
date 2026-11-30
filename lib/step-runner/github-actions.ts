import { conductorAppFromEnv, installationToken } from "@/lib/github/app-auth";
import { stepInputSchema, stepKeyFor, type StepDispatch, type StepInput, type StepRunner } from "./types";

export interface DispatchRequest {
  url: string;
  body: unknown;
}

/** Sends one workflow_dispatch request for `repo`. Throws if GitHub refuses it. */
export type DispatchSender = (repo: string, request: DispatchRequest) => Promise<void>;

export interface GitHubActionsRunnerOptions {
  /** owner/name of the repo whose caller workflow is started. */
  repo: string;
  workflow: string;
  ref?: string;
  /** Attempt number for the step key; defaults to 1. */
  attempt?: number;
  send: DispatchSender;
}

/**
 * Sends workflow_dispatch as the Conductor GitHub app, whose only permission is Actions: write.
 * The credentials are read when a step is sent, so a missing key fails that step loudly.
 */
export function createConductorSender(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): DispatchSender {
  return async (repo, request) => {
    const token = await installationToken(conductorAppFromEnv(env), repo, { actions: "write" }, { fetchFn });
    const response = await fetchFn(request.url, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "denkore-orchestrator",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request.body),
    });
    if (response.status !== 204) {
      throw new Error(`GitHub refused the dispatch to ${repo} (${response.status}): ${await response.text()}`);
    }
  };
}

export class GitHubActionsRunner implements StepRunner {
  readonly name = "github-actions";
  /** Requests GitHub accepted, in order; exposed for inspection in tests. */
  readonly dispatched: DispatchRequest[] = [];

  constructor(private readonly options: GitHubActionsRunnerOptions) {}

  buildDispatchRequest(input: StepInput, stepKey: string) {
    const { repo, workflow, ref = "main" } = this.options;
    return {
      url: `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
      body: {
        ref,
        inputs: {
          run_id: input.runId,
          step: input.step,
          step_key: stepKey,
          branch: input.branch,
          model: input.model,
          max_turns: String(input.maxTurns),
          timeout_seconds: String(input.timeoutSeconds),
          tool_allowlist: input.toolAllowlist.join(","),
          registry_id: input.registryEntry.id,
          task: input.task,
        },
      },
    };
  }

  async dispatch(input: StepInput): Promise<StepDispatch> {
    const parsed = stepInputSchema.parse(input);
    const stepKey = stepKeyFor(parsed.runId, parsed.step, this.options.attempt ?? 1);
    const request = this.buildDispatchRequest(parsed, stepKey);
    await this.options.send(this.options.repo, request);
    this.dispatched.push(request);
    return { runId: parsed.runId, step: parsed.step, stepKey };
  }
}
