import { splitPullRefs } from "@/lib/run-reports/pull-refs";

/** Plain text from a run report, with each "#123" linked to that pull request in the report's repo. */
export function LinkedText({ text, repo }: { text: string; repo: string }) {
  return (
    <>
      {splitPullRefs(text).map((part, i) =>
        typeof part === "string" ? (
          part
        ) : (
          <a
            key={i}
            href={`https://github.com/${repo}/pull/${part.number}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-accent hover:underline"
          >
            #{part.number}
          </a>
        ),
      )}
    </>
  );
}
