# Spec: campaign-attribution-report

Status: built, 2026-12-07.

## The question

Which marketing programs show up before enterprise deals advance, against the credit they get? In enterprise B2B a buying committee of
three to eight people buys. HubSpot's default attribution credits the contact who filled a form,
so budget follows the last click. This tool answers the question at the account level: every touch
by every committee member counts toward the company's deal.

## Scope

In scope:

1. Load companies, contacts, deals (amount, stage, create date, close date, stage history) and
   marketing touches (webinar, event, paid, content, email, abm, web) by every contact at a company.
2. Filter touches that are not real, each with a stated reason, and report counts by reason.
3. Credit the same closed-won revenue three ways side by side: first touch, last touch, Account
   W-shaped.
4. Influence by stage: how often each program appears in the window before a deal advances a
   stage, against a base rate. The headline.
5. A weekly brief (markdown and `--json`) with an `--evidence` view. Every number traces to HubSpot
   record IDs or it does not render.
6. Data sources: HubSpot live read, a touch export file, a marketing events reader, an offline demo.
7. A seed script for a developer test portal named with `--portal`, with `seed --cleanup`.

Out of scope: writing anything back to HubSpot outside the seed; a UI; scheduling; multi-currency
(amounts are read as the portal's company currency); multiple pipelines beyond reading each deal's
own stage order; campaigns API touch reads (see adapters).

## Data model (normalized, adapter output)

```
companies: [{ id, name, domain }]
contacts:  [{ id, companyId, email, role }]
deals:     [{ id, companyId, name, amount, stage, createdAt, closedAt, stageHistory: [{ stage, at }] }]
stages:    [{ id, label, order, kind: 'open' | 'won' | 'lost' }]
touches:   [{ id, contactId, type, program, at, sentAt?, botFlag?, autoReply? }]
asOf:      ISO timestamp the data was read at
```

## Touch filters (a touch is dropped by the first rule that matches, in this order)

| Reason | Rule |
|---|---|
| `orphan` | The contact is unknown or not associated with a company |
| `internal` | The contact's email domain is an internal domain or a subdomain of one (`--internal-domain`, repeatable) |
| `bot` | `botFlag` is set, or the touch is an email touch less than 10 seconds after `sentAt` (scanner click) |
| `auto-reply` | `autoReply` is set (out of office and other automatic replies) |
| `duplicate` | Same contact, program, type and timestamp as an earlier kept touch |

The run reports how many touches were dropped and the count by reason.

## Attribution models

A touch counts toward a deal when it belongs to a contact at the deal's company and its timestamp
is at or before the deal's close date. Only closed-won deals carry revenue. Each model splits the
deal amount across programs and keeps the touch IDs, contact IDs and the deal ID behind each share.

- **First touch**: 100% to the earliest touch.
- **Last touch**: 100% to the latest touch at or before close.
- **Account W-shaped**: 30% first touch, 30% the last touch at or before deal creation, 30% the
  last touch before close, 10% split evenly across every other touch. When two anchors are the same
  touch their weights add. With no middle touches the 10% goes to the anchors in proportion to
  their weights. With one touch it gets 100%.
  This is a deliberate account-level variant. The standard W-shaped model anchors first touch,
  lead creation and opportunity creation in one person's journey. An account has no single lead, so
  lead creation is dropped; first touch and deal (opportunity) creation stay; the third anchor is the last
  touch before close, so the model also credits what was present when the committee signed.

Revenue is only credited to programs with a touch; every model's credits sum to the same closed-won revenue. A won deal with no touches is listed as
"no touches" and carried in every model as unattributed, so the totals still agree.

## Influence by stage

- An **advance** is a stage change to a later stage in pipeline order (closed lost is never an
  advance). Each advance has a deal, a from stage, a to stage and a time.
- The **window** is the 30 days before the advance.
- **Presence rate** for a program: share of advances with at least one kept touch from that program
  by any contact at the deal's company inside the window.
- **Base rate**: share of weekly checkpoints over every deal's open life (every 7 days from create
  to close or asOf) whose trailing 30-day window holds a touch from that program.
- **Lift** = presence rate / base rate. A program with fewer than 5 advances present, or a zero base
  rate, is marked low sample and never drives the recommendation.
- **Net advances** = present count minus base rate times advances: how many more advances the program
  sat before than its base rate predicts. The brief ranks programs by it, because lift alone favors a
  rare program that reached few deals.
- Also reported per from-stage.

## The brief

Markdown, or `--json`. Sections: what changed (since the last run's state file, or the last 7
days when there is none), which programs show up before deals advance (ranked by net advances; presence, not cause), where models disagree
(largest gap between a program's last-touch share and its Account W-shaped share, and between its revenue
share and its lift), and where the next dollar goes (the highest-lift program with enough sample,
stated as reasoning from the numbers above). A shift is recommended only at a lift of at least 1.5x and at least 5 net advances; "undercounted" is claimed only when every model credits the program below its presence rate. The first-touch leader, when it holds at least 10% of first-touch revenue, is always named as a pipeline source (with the computed share of its deal touches dated before deal creation), never as a budget source. A budget source must be judged, have a lift under 1, hold under 10% of first-touch revenue, earn at least 10% in some model, and have under half its deal touches before deal creation. Page visits (type `web`) are never recommended: a
visit is a buyer signal, not a program to buy more of.

Evidence rule: every number in the brief is a value object carrying the HubSpot record IDs it was
computed from. The renderer drops a line whose number carries no IDs. `--evidence` lists the IDs
behind every line.

## Adapters, live vs fixture

| Source | What it reads | Status |
|---|---|---|
| HubSpot CRM (live) | deals with `propertiesWithHistory=dealstage` and company associations, companies, company to contact associations, contacts, the deal pipeline | Live, verified on a developer test portal |
| Touch export file | CSV or JSON with a documented schema (`--touches`) | Live, the default |
| HubSpot marketing events | contact participation breakdown, attendance only (`ATTENDED`; registration, no-show and cancellation are not touches) (`/marketing/v3/marketing-events/participations/contacts/{id}/breakdown`) | Built against HubSpot's published shapes, tested on recorded fixtures, used automatically when the token has `crm.objects.marketing_events.read`. The test portal token gets 403 today |
| Offline demo | committed fixture generated from seed 42 | Fixture |

Campaigns API: not read. HubSpot's published docs do not give a contact-level, timestamped
campaign touch shape I could verify, so building a reader for it would be guessing.

Stage history: HubSpot does not allow backdating `dealstage` history through the API. Seeded deals
carry their generated history in a documented property `zz_demo_aa_stage_history` (JSON) and their
generated create date in `zz_demo_aa_created_at`. The reader uses those properties only when they
are present and says so in the output ("history: seeded property"); otherwise it uses HubSpot's own
`dealstage` history and `createdate`.

## Seed

- Refuses unless `/account-info/v3/details` reports the portal named with `--portal` and `DEVELOPER_TEST`.
- Every name starts `zz-demo-`. Every record carries `zz_demo_aa_key` (its generated key), the tag
  cleanup uses. Contacts use `@zz-demo-<slug>.example.com` addresses.
- Idempotent and resumable: before writing it searches for records already carrying a key and only
  creates the missing ones; associations are re-applied (they are idempotent).
- Rate limited: a pause between batch calls, retry with backoff on 429.
- `seed --cleanup` archives only records carrying `zz_demo_aa_key`, then deletes the three
  `zz_demo_aa_*` properties it created. It touches nothing else.
- Data: 32 accounts (brands, agencies, media, retail) of a digital asset management vendor, 3 to 8
  committee contacts each (marketing ops, brand, creative, IT, procurement), one deal each with
  amounts from $40K to $400K across all stages, 8 programs. Generated from a seeded PRNG.
- The planted pattern: webinars sit mid-cycle before stage advances but are rarely last; paid
  search arrives before deal creation and rarely before advances; the pricing page visit lands just
  before close; nurture email is everywhere. Plus planted noise: scanner clicks, auto-replies, an
  internal employee, duplicate rows.

## Related work

Patterns borrowed, with no dependency: a REST client over an injectable transport with an offline
fake portal, reading `propertiesWithHistory` for stage history, a README test that checks the demo
block against real output, and a developer-test-portal guard via `/account-info/v3/details`.

## Gates (run every commit)

| Area | Gate |
|---|---|
| All code | `node --test` (all tests green) |
| Lint | `node scripts/lint.mjs` (every .mjs parses, no runtime dependencies, no em dash in README or docs, no token-shaped string in tracked files) |
| README | `test/readme.test.mjs` (README demo blocks equal real `demo` output) |
| Fixture | `test/fixture.test.mjs` (committed fixture equals the generator's output) |

## Decisions made during the build

- Filter order changed from the first draft: orphan, internal, bot, auto-reply, duplicate. Duplicates
  are checked against kept touches only, so a bot copy of a touch never hides the real one.
- Seen live: HubSpot search can lag records created seconds earlier. With the state file lost, a
  re-seed then hits a 409 on contact email. Nothing duplicates; the seed says to wait and run again.
- Seen live: a deal created through the API has one `dealstage` version stamped at creation. Pinned
  in `test/recorded.test.mjs`.
- `--state` also records `runs`, `firstRunAt` and `lastRecommendation`: the local activation record
 . No telemetry.
