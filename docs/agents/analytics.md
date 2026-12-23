# Analytics standard

How Denkore's client sites measure visitors. It applies to every site hosted on Vercel, and is linked
from [STANDARD.md](STANDARD.md). A repo's own `docs/AGENT_GUIDE.md` adds what is specific to it.

Sources: Vercel's [Web Analytics quickstart](https://vercel.com/docs/analytics/quickstart?framework=nextjs)
(updated Dec 16, 2026) and the `@vercel/analytics` 2.0.1 package. The pages the quickstart links to (privacy,
package options, pricing and limits, redacting data) were **not** read when this was written; what depends
on them is under [To confirm](#to-confirm-before-the-first-rollout), not stated as fact.

## The standard

1. **Vercel Web Analytics, page views only.** Nothing to sign up for beyond the Vercel project the site
   already has, and the numbers sit in that project's Analytics tab. No second analytics tool on a site
   without David's say-so.
2. **Install and place it as the quickstart says.** `pnpm i @vercel/analytics`. Next.js App Router: render
   `<Analytics />` from `@vercel/analytics/next` inside `<body>`, after the page content, in the root layout
   (`app/layout.tsx`). Pages Router: the same import in `pages/_app.tsx`, after `<Component {...pageProps} />`.
   For any other framework use the matching section of the quickstart, and say in the PR which one.
   Keep it in its own small component (`SiteAnalytics`) so the switches below have one home.
3. **Switch it off wherever requests are checked.** Under `next dev` the package loads its script from
   `va.vercel-scripts.com`, which a browser test that rejects unexpected requests will fail on. The
   component renders nothing when the repo's test flag is set (HoneyBee: `NEXT_PUBLIC_E2E=1`). Add a unit
   test that it renders the real component normally and nothing under the flag.
4. **No custom events by default.** They need a Pro or Enterprise plan (quickstart) and are David's call per
   site. Never put a name, email, phone number, address, cart contents, order or token in an event or in a
   page URL.
5. **Keep personal data out of URLs.** A page view sends the page's address. If a route can carry something
   personal, rename the route or use the package's `beforeSend`, which can change or drop a page view
   (`(event) => event | null`) before it is sent, and test it.
6. **Enabling is David's, in Vercel.** In the dashboard: Analytics in the sidebar, choose the project, click
   **Enable**. Vercel adds its `/_vercel/insights/*` routes after the **next deployment**. Agents never
   change Vercel settings ([STANDARD.md](STANDARD.md)); the PR lists this step under "What remains".
   Until it is done the script can't load (its route doesn't exist yet), nothing is collected, and the package
   prints a "be sure to enable Web Analytics" message in the browser console.
7. **Don't write privacy claims.** The site's wording about cookies, tracking or privacy is the client's. An
   agent adds none until David has confirmed what Web Analytics collects (see below).

## The PR

- One small draft PR per repo, with the usual **Summary:** line ([STANDARD.md](STANDARD.md)), saying it
  changes nothing visible and collects nothing until Analytics is enabled.
- "What remains": David enables Analytics in Vercel, then the site is redeployed.
- "Not verified": that a page view arrives. After the deploy, open the site and look in the browser's
  Network tab for a Fetch/XHR request ending in `/view` (the quickstart's check). Data shows in the
  Analytics tab after a few days of visitors (quickstart).
- Tests: lint, unit tests, type check, and the repo's browser tests with analytics off.

## Rollout

The Conductor adds an "Add Web Analytics" item to each repo's roadmap, in the Agent lane, once David approves
this standard; the repo's scheduled run then builds it as one draft PR. Runs don't create issues or edit
roadmaps themselves. A repo without a scheduled run (see [repos.md](repos.md)) does it in David's working
session. Start with [honeybees](https://github.com/denkoregroup/honeybees), where the first PR is open
([#98](https://github.com/denkoregroup/honeybees/pull/98)), and copy what it did. Internal tools that are
not public sites (this app) are skipped unless David asks.

## To confirm before the first rollout

For David, or an agent that is allowed to read the four Vercel pages:

1. **What it collects and whether a site needs a notice** ([privacy policy page](https://vercel.com/docs/analytics/privacy-policy)).
2. **Events included per plan and what happens at the limit** ([limits and pricing](https://vercel.com/docs/analytics/limits-and-pricing)).
   `denkoregroup` is a Pro team; `davids-projects` is Hobby. Which team owns each site decides which applies.
3. **Which URLs to redact, if any** ([redacting sensitive data](https://vercel.com/docs/analytics/redacting-sensitive-data)).
4. **Client handover.** The data lives in the Vercel project's team. A site moved to a client-owned team
   takes its analytics with it; decide per site who sees the numbers.

Once these are answered, move the answers into the rules above and delete this section.
