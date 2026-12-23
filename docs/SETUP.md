# Setup notes

Steps outside this repo that someone with HubSpot admin access does by hand.

## Read touches live from HubSpot

The private app needs these scopes for `run` to read marketing touches from HubSpot instead of a touch file:

1. In HubSpot, open Settings, Integrations, Private apps, and edit the app whose token you use.
2. On the Scopes tab add `crm.objects.marketing_events.read`. With it, `run` without `--touches` reads marketing event attendance.
3. Optionally add `marketing.campaigns.read`. Nothing reads campaigns yet (see README, "What this is, honestly"); adding it now saves a second change later.
4. Save. The token stays the same; the new scopes apply to it.

## Demo data on the developer test portal

`seed` writes 32 companies, 171 contacts and 32 deals to the developer test portal you name with `--portal`, each carrying `zz_demo_aa_key`, plus three properties (`zz_demo_aa_key` on companies, contacts and deals; `zz_demo_aa_stage_history` and `zz_demo_aa_created_at` on deals). `seed --cleanup` removes exactly those.
