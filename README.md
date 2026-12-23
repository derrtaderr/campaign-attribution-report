# Campaign attribution report

A weekly report of which campaigns your accounts touched before deals moved forward and closed, across the whole buying committee, from your HubSpot data.

It also shows how that compares with the revenue credit each campaign gets, so you can see where the next dollar should go.

## The problem

In enterprise B2B a committee buys. Marketing ops, the brand lead, a creative director, IT and procurement all touch your marketing before a contract is signed. HubSpot's default attribution credits the contact who filled in a form, usually one person, usually near the end. So the last click gets the credit, and the budget follows the last click.

The programs present when a deal goes from one stage to the next often never get that last click. A webinar the IT architect attended in month four does not show up in a last-touch report, even if it came the week before the deal passed security review.

This tool does three things with the same data:

1. Credits the same closed-won revenue three ways side by side: first touch, last touch, and an Account W-shaped model (an account-level variant, explained below) across every committee touch.
2. Measures influence by stage: how often each program touched the account in the 30 days before a deal advanced a stage, against how often it touches an open deal in an ordinary week.
3. Writes a weekly brief where every number traces to HubSpot record IDs. A number that cannot be traced does not render.

## Run the demo

No token, no network. It runs on a committed fixture of generated data (32 accounts of a digital asset management vendor, 171 committee contacts, 32 deals, 653 touches).

```sh
git clone https://github.com/derrtaderr/campaign-attribution-report
cd campaign-attribution-report
node bin/campaign-attribution-report.mjs demo
```

Node 20 or newer. No dependencies. This is the real output, checked against the code by a test on every commit:

<!-- demo-output:start -->
```markdown
# Account attribution

Source: offline demo fixture (generated data, seed 42), no network. Data as of 2026-12-01.

## Touches

110 of 653 touches dropped as not real. Rules in docs/SPEC.md, "Touch filters".

| Touches | Count |
|---|---:|
| kept | 543 |
| auto-reply | 7 |
| bot | 87 |
| duplicate | 13 |
| internal | 3 |
| total | 653 |

## Revenue credit, three models

The same $2,585,000 of closed-won revenue (13 deals), every committee touch at the account counted. Account W-shaped: 30% first touch, 30% the touch at deal creation, 30% the last touch before close, 10% across the rest. Rows are rounded so each column sums to the total.

| Program | First touch | Last touch | Account W-shaped |
|---|---:|---:|---:|
| Nurture: asset reuse emails | $270,000 (11%) | $735,000 (29%) | $812,233 (31%) |
| Paid search: DAM software | $1,870,000 (72%) | $0 (0%) | $568,268 (22%) |
| LinkedIn paid: creative ops | $160,000 (6%) | $0 (0%) | $428,984 (17%) |
| Web: pricing page | $0 (0%) | $1,275,000 (49%) | $384,803 (15%) |
| Guide: DAM buyer checklist | $285,000 (11%) | $0 (0%) | $143,608 (6%) |
| ABM: global retail brands | $0 (0%) | $360,000 (14%) | $128,572 (5%) |
| Webinar: Brand ops live | $0 (0%) | $215,000 (8%) | $110,841 (4%) |
| Digital Asset Summit 2026 | $0 (0%) | $0 (0%) | $7,691 (0%) |
| Total | $2,585,000 (100%) | $2,585,000 (100%) | $2,585,000 (100%) |

## Influence by stage

How often each program touched the account in the 30 days before a deal advanced a stage (99 advances), against the base rate: the share of ordinary weeks of an open deal (857 deal-weeks) with that program in the same window. Lift is the ratio. Low sample: present before fewer than 5 advances, or a zero base rate (nothing to compare against).

| Program | Before advances | Base rate | Lift |
|---|---:|---:|---:|
| Web: pricing page | 10% (10 of 99) | 1% | 8.7x |
| ABM: global retail brands | 29% (29 of 99) | 13% | 2.2x |
| Webinar: Brand ops live | 74% (73 of 99) | 33% | 2.2x |
| Digital Asset Summit 2026 | 7% (7 of 99) | 6% | 1.1x |
| Nurture: asset reuse emails | 89% (88 of 99) | 84% | 1.1x |
| LinkedIn paid: creative ops | 7% (7 of 99) | 13% | 0.5x |
| Guide: DAM buyer checklist | 0% (0 of 99) | 3% | 0.0x, low sample |
| Paid search: DAM software | 0% (0 of 99) | 0% | 0.0x, low sample |

Presence before an advance, by the stage the deal advanced from:

| Program | From stage: Appointment scheduled | From stage: Qualified to buy | From stage: Presentation scheduled | From stage: Decision maker bought in | From stage: Contract sent |
|---|---:|---:|---:|---:|---:|
| Web: pricing page | 0% of 25 | 0% of 22 | 0% of 22 | 0% of 17 | 77% of 13 |
| ABM: global retail brands | 0% of 25 | 45% of 22 | 45% of 22 | 18% of 17 | 46% of 13 |
| Webinar: Brand ops live | 76% of 25 | 73% of 22 | 77% of 22 | 71% of 17 | 69% of 13 |
| Digital Asset Summit 2026 | 12% of 25 | 5% of 22 | 5% of 22 | 6% of 17 | 8% of 13 |
| Nurture: asset reuse emails | 92% of 25 | 91% of 22 | 82% of 22 | 94% of 17 | 85% of 13 |
| LinkedIn paid: creative ops | 16% of 25 | 5% of 22 | 5% of 22 | 0% of 17 | 8% of 13 |
| Guide: DAM buyer checklist | 0% of 25 | 0% of 22 | 0% of 22 | 0% of 17 | 0% of 13 |
| Paid search: DAM software | 0% of 25 | 0% of 22 | 0% of 22 | 0% of 17 | 0% of 13 |

## Weekly brief, as of 2026-12-01

### This run

- $2,585,000 of closed-won revenue across 13 deals, credited three ways below.
- 543 touches kept from 151 committee contacts.
- 7 touches dropped as auto-reply.
- 87 touches dropped as bot.
- 13 touches dropped as duplicate.
- 3 touches dropped as internal.

### What changed since 2026-11-24

- Web: pricing page lift moved from 10.7x to 8.7x.

### Which programs show up before deals advance

- Webinar: Brand ops live touched the account in the 30 days before 73 of 99 stage advances (74%), against 33% of ordinary open-deal weeks: lift 2.2x, net +40 advances against its base rate.
- ABM: global retail brands touched the account in the 30 days before 29 of 99 stage advances (29%), against 13% of ordinary open-deal weeks: lift 2.2x, net +16 advances against its base rate.
- Web: pricing page touched the account in the 30 days before 10 of 99 stage advances (10%), against 1% of ordinary open-deal weeks: lift 8.7x, net +9 advances against its base rate.
- Nurture: asset reuse emails touched the account in the 30 days before 88 of 99 stage advances (89%), against 84% of ordinary open-deal weeks: lift 1.1x, net +4 advances against its base rate.
- Digital Asset Summit 2026 touched the account in the 30 days before 7 of 99 stage advances (7%), against 6% of ordinary open-deal weeks: lift 1.1x, net +1 advance against its base rate.
- LinkedIn paid: creative ops touched the account in the 30 days before 7 of 99 stage advances (7%), against 13% of ordinary open-deal weeks: lift 0.5x, net -6 advances against its base rate.
- Too few stage advances, or no base rate to compare against, to judge: Guide: DAM buyer checklist, Paid search: DAM software.

### Where the models disagree

- Paid search: DAM software: 72% of won revenue on first touch, 0% on last touch, 22% Account W-shaped.
- Web: pricing page: 0% of won revenue on first touch, 49% on last touch, 15% Account W-shaped.
- Nurture: asset reuse emails: 11% of won revenue on first touch, 29% on last touch, 31% Account W-shaped.
- Webinar: Brand ops live earns at most 8% of won revenue in any model, yet sat before 74% of stage advances.
- ABM: global retail brands earns at most 14% of won revenue in any model, yet sat before 29% of stage advances.

### Where the next dollar goes

- Shift budget toward Webinar: Brand ops live. It sat in the 30-day window before 74% of stage advances against 33% of ordinary open-deal weeks (lift 2.2x), 40 more advances than its base rate predicts and the most of any program you can buy, yet earns at most 8% of won revenue in any of the three models. A budget set on any one model would undercut it.
- Leave Paid search: DAM software out of this call. It was the first touch on deals holding 72% of won revenue, and 100% of its touches on deals came before the deal was created, where a stage-advance window cannot see them, so judge it on pipeline created, not on stage advances.
- Web: pricing page also shows a high lift, but a page visit is a buyer signal rather than a program to buy more of, so it is not ranked here.
- Presence before an advance is a correlation. Treat the shift as a test: move part of the budget for a quarter and check whether stage advances follow.

```
<!-- demo-output:end -->

How to read it. Last touch hands half the revenue to the pricing page and nothing to webinars. First touch hands 72% to paid search. Neither shows which programs were present when deals advanced. The influence table does: the webinar sat in the 30 days before 74% of stage advances against 33% of ordinary open-deal weeks, at every stage. That is an association with advances, not proof the webinar caused them, and the brief says so. Paid search was the first touch on deals holding 72% of won revenue, but it acts before deals exist, where a stage-advance window cannot see it. So the brief names it as a pipeline source to judge on pipeline created, and never as the place to take budget from. The brief turns those numbers into a recommendation and says it is a correlation to test, not proof.

Two more views of the same run:

- `node bin/campaign-attribution-report.mjs demo --evidence` lists the deal, company and contact IDs behind every number in the brief.
- `node bin/campaign-attribution-report.mjs demo --json` prints everything (models, influence, dropped touches with reasons, the brief with IDs) for another tool to read.

## Point it at a portal

Live numbers move every day: open deals keep adding weeks to the base rate, and "What changed" follows the clock. The demo is the stable view. To show a live run that will not drift, pin it with `--as-of`.

```sh
export HUBSPOT_TOKEN=...   # a private app token; read from the environment only
node bin/campaign-attribution-report.mjs run --touches touches.csv --internal-domain yourcompany.com --state ~/.account-attribution.json
```

The read starts from deals, so a portal's unrelated records are never read. It needs these scopes on the private app:

| Scope | For |
|---|---|
| `crm.objects.deals.read` | deals, amounts, `dealstage` history, pipelines |
| `crm.objects.companies.read` | the account on each deal |
| `crm.objects.contacts.read` | the committee on each account |
| `crm.objects.marketing_events.read` | optional: read touches from HubSpot marketing events instead of a file |

Options:

- `--touches <file>` a touch export, CSV or JSON (schema below). Without it, `run` reads HubSpot marketing event participations if the token has `crm.objects.marketing_events.read`, and stops with a clear message if it does not.
- `--internal-domain <domain>` drops touches by your own employees. Repeatable.
- `--state <file>` compares against the last run recorded in the file, then records this one. Without it, "what changed" covers the last 7 days.
- `--as-of <YYYY-MM-DD>` reports the portal as it stood at that date (UTC): deals, stage history and touches after it are left out, so the same command gives the same numbers tomorrow.
- `--json`, `--evidence` as in the demo. `--token-env <NAME>` reads the token from another variable.

### Touch file

One row per touch. Export it from your campaign influence report or marketing automation tool. CSV with a header row, or a JSON array of objects with the same keys.

| Column | Required | Meaning |
|---|---|---|
| `touch_id` | yes | Unique ID of the touch in the source system |
| `contact_id` | one of these two | HubSpot contact ID |
| `contact_email` | one of these two | Contact email, matched case-insensitively |
| `type` | yes | `webinar`, `event`, `paid`, `content`, `email`, `abm` or `web` |
| `program` | yes | Program or campaign name; credit is reported per program |
| `occurred_at` | yes | ISO timestamp of the touch |
| `sent_at` | no | For email touches: when the email was sent, used to catch scanner clicks |
| `bot_flag` | no | `true` when the source system flagged the touch as a bot |
| `auto_reply` | no | `true` for out-of-office and other automatic replies |

A touch whose contact cannot be matched is kept in the file count and dropped as `orphan`. Timestamps must be ISO 8601 with a timezone (`2026-03-01T10:00:00Z` or `2026-03-01T10:00:00-08:00`); a bare local time or a date alone is rejected, because it would be read in whatever timezone the machine runs in. The reader also rejects dates before 2000, an empty `touch_id` or `program`, a `touch_id` used twice, and a short row, each with the line number.

### Seed the developer test portal

```sh
node bin/campaign-attribution-report.mjs seed --portal <id>            # writes the demo data
node bin/campaign-attribution-report.mjs run --touches fixtures/zz-demo-touches.csv --internal-domain zz-demo-assetvault.example.com
node bin/campaign-attribution-report.mjs seed --portal <id> --cleanup  # removes only what seed created
```

`seed` writes only to the portal you name with `--portal`, and refuses it unless HubSpot reports it as a `DEVELOPER_TEST` account. Every record name starts `zz-demo-`, every contact address is on a `zz-demo-` example.com domain, and every record carries `zz_demo_aa_key`, the tag a resumed run and cleanup look for. It pauses between calls, retries on rate limits, and is idempotent: a second run creates nothing, and a run that stops halfway picks up where it left off. `seed --cleanup` archives only records carrying the tag, then deletes the three properties the seed created. Other `zz-demo-` data on that portal is never touched.

## How the numbers are made

- Touch filters, in order: `orphan` (no matched contact or no company), `internal` (an internal domain), `bot` (flagged, or an email click under 10 seconds after send), `auto-reply`, `duplicate` (same contact, program, type and timestamp as a kept touch).
- A touch counts toward a deal when its contact is at the deal's company and it happened at or before close.
- Account W-shaped: 30% to the first touch, 30% to the last touch at or before deal creation, 30% to the last touch before close, 10% split across the rest. Coinciding anchors add their weights.

  This is a deliberate account-level variant, not the standard W-shaped model. The standard W-shaped model (as in Marketo Measure) anchors three moments in one person's journey: first touch, lead creation and opportunity creation. At the account level there is no single lead: the committee's first contact may be months and three people away from whoever converts, so lead creation is not a meaningful anchor. This variant keeps the first touch and the deal (opportunity) creation anchors, drops lead creation, and gives the third anchor to the last touch before close, so the model also says something about what was present when the committee signed. It sits between the standard W-shaped and a full-path model, and the name in the output says so.
- Influence: an advance is a move to a later stage (never to closed lost). Presence is the share of advances with a touch from the program at the account in the 30 days before. The base rate is the same share over weekly checkpoints of every open deal. Lift is presence over base. A program present before fewer than 5 advances, or with a zero base rate, is low sample and never drives the recommendation.
- The recommendation ranks programs by net advances above their base rate and skips page visits (a signal, not something to buy more of). It recommends a shift only when the top program has a lift of at least 1.5x and at least 5 net advances above its base rate; otherwise it says no program clears the bar. It says a program is undercounted only when every model credits it below its presence before advances. The program with the most first-touch revenue, when it holds at least 10% of it, is named as a pipeline source to judge on pipeline created, never as a place to take budget from, and the brief prints the computed share of its deal touches that came before the deal was created. A program is named as the first place to look for budget only when it is judged (not low sample), has a lift under 1, holds under 10% of first-touch revenue, earns at least 10% in some model, and has fewer than half its deal touches before deal creation.
- Every number in the brief carries the record IDs it came from. A line whose number traces to no deal, company or contact is withheld, and `--evidence` shows it.

The full spec, with every design decision, is in [docs/SPEC.md](docs/SPEC.md).

## Limits

These are known, and none of them is fixed by the code yet. Read the numbers with them in mind.

- **The base rate is confounded.** Deals that advance are more engaged overall than the average open-deal week, and the base-rate weeks include stalled and lost deals. Part of any lift is "engaged accounts get more touches", not the program. A matched comparison (advancing weeks against non-advancing weeks of the same deals) would be cleaner.
- **Advances cluster within deals.** The demo's 99 advances come from 25 deals, and one active account can contribute five advances. The counts treat them as independent; they are not.
- **No confidence interval.** Lift is a point estimate. On tens of advances a lift of 2.2x and one of 1.6x may not be distinguishable. The low-sample rule (under 5 advances) is a floor, not a test.
- **No first-touch lookback cap.** First touch is the earliest touch at the account at any time before close, so a touch from a year before the deal can anchor it. Most teams cap this (90 or 180 days).
- **Pipeline creation is out of reach.** The stage view only sees programs active while a deal is open. Programs that source pipeline need a different measure (pipeline created per program), which this tool does not compute.
- **Evidence uses denominators.** A percentage traces to the deals behind its numerator and, where it has none (a 0%), to the deal set it is a share of. The withhold rule catches numbers with no records at all; it does not prove each figure is meaningful.

## What this is, honestly

A build on a HubSpot developer test portal with generated data. No users yet.

| Part | Status |
|---|---|
| HubSpot read of deals, `dealstage` history, companies, contacts, associations | Live. Verified against a HubSpot developer test portal after seeding. |
| Touch file adapter | Live. The seeded portal's touches are in `fixtures/zz-demo-touches.csv`. |
| HubSpot marketing events reader | Counts attendance only: a registration, a no-show or a cancellation is not a touch. Built against HubSpot's published marketing events API shapes and tested on fixtures in that shape. Not exercised live: the test portal's token gets 403 without `crm.objects.marketing_events.read`. |
| HubSpot campaigns API | Not read. I could not verify a contact-level, timestamped campaign touch shape in HubSpot's docs, and a reader built on a guess would be worse than none. |
| Offline demo | A committed fixture generated from seed 42 by `src/generate.mjs`. |

Stage history: HubSpot does not let an API client backdate `dealstage` history. A deal created through the API has one `dealstage` version, stamped at the moment it was created (a recorded live response is pinned in `test/recorded.test.mjs`). So seeded deals carry their generated history in a documented property, `zz_demo_aa_stage_history` (JSON), and their generated create date in `zz_demo_aa_created_at`. The reader uses those properties only when present and says so in the output. Every other deal uses HubSpot's own `dealstage` history and `createdate`.

The demo data carries a planted pattern so the brief has something real to find: webinars sit before stage advances, paid search arrives before deal creation, the pricing page visit lands just before signing. The tool does not know that pattern; it finds it from the touches. On a real portal it will find whatever is there, or say there is not enough to judge.

Scope: amounts are read as `amount_in_home_currency` (HubSpot's conversion to the portal's company currency) when present, and as `amount` otherwise, so a multi-currency portal is compared in one currency; stage order read from each pipeline's display order, and presence before an advance is a correlation. The brief says to treat its recommendation as a test.

## Tests

```sh
node --test              # every test, including the README demo block check
node scripts/lint.mjs    # every file parses, no dependencies, no em dash, no token-shaped string
```

## License

MIT. See [LICENSE](LICENSE).
