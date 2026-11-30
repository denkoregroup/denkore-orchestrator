import type { DispatchSender } from "@/lib/step-runner/github-actions";

/** A sender that accepts every dispatch without calling GitHub. */
export const acceptDispatch: DispatchSender = async () => {};
