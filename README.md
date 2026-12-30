# DayZero

| | |
| --- | --- |
| **Try it now** | https://dayzero-kohl.vercel.app/demo opens a private, ready-made café launch. One click, no account. It deletes itself after 24 hours. |
| **Live site** | https://dayzero-kohl.vercel.app |
| **MCP address for Claude** | https://dayzero-kohl.vercel.app/mcp |

To test with Claude, open the demo first and then add the MCP address in the same browser, so Claude works in that demo.

**Every beginning, figured out.** DayZero turns "I want to open a café" into an ordered launch plan with tasks, dependencies, a budget and documents, counted down to Day 0.

It is a complete web app on its own. Connect Claude over MCP and Claude can build and update the same plans. **There is no AI inside DayZero**: Claude is the thinking layer, DayZero is the storage and execution layer.

![A café launch in DayZero: the countdown to Day 0, the finished phases, and what is overdue and next](docs/images/journey.png)

## What you can do

- **Start from a ready-made plan** for a café, clothing brand, digital agency, shop, consultancy or home business, or start empty. Deadlines are counted back from your launch date.
- **Work in the right order.** Each task knows what it waits for, so you see what is ready now and what is blocked. A dependency map shows the whole chain.
- **See the countdown.** A timeline shows every deadline up to Day 0, and which phases are done, under way or late.
- **Track the budget**: estimated, spent, still to pay and remaining, by category.
- **Keep the paperwork** next to the task that needs it, with drag-and-drop uploads.
- **Share a read-only link** with a partner or a lender, and turn it off at any time.
- **Focus on one task at a time**, search and run commands with Ctrl or Cmd + K, and use a light or dark theme on phone, tablet or desktop.
- **Ask Claude to do it.** Describe the business in Claude and it builds the plan here. Changes appear in the open page within seconds.

**Built with** Next.js 16, React 19, TypeScript, Tailwind CSS, PostgreSQL and the official MCP TypeScript SDK. Hosted on Vercel and Neon.

## How it fits together

```
 Person ── browser ──────────────┐
                                 ▼
                       ┌───────────────────┐        ┌────────────┐
                       │ DayZero (Next.js) │───────▶│ PostgreSQL │
                       │ web, API and /mcp │        └────────────┘
                       └───────────────────┘
                                 ▲
 Person ── their own Claude ─────┘   MCP over HTTPS, OAuth sign-in
```

One deployable app, one database. The web API and the MCP tools call the same functions in `lib/services`, so both follow the same rules and see the same data.

| Claude (outside) | DayZero (inside) |
| --- | --- |
| Understands the goal, decides the phases, writes tasks and documents, estimates costs | Stores, validates, checks permissions, does date and budget arithmetic, prevents dependency loops, tracks progress, shares |

DayZero never calls Claude or any other model. `npm run check:no-ai` fails if an AI provider, SDK, endpoint or key name appears in the code or the installed packages, or if server code makes an outbound HTTP call other than two: `lib/email-code.ts` sends and checks the emailed codes for password resets and admin sign-in, and `lib/google.ts` downloads Google's public keys to check a Google sign-in.

## MCP server

- Address: `https://<your-app>/mcp` (Streamable HTTP, stateless, official TypeScript SDK)
- Sign-in: OAuth 2.1 with PKCE, dynamic client registration, one-hour access tokens and rotating refresh tokens. Clients that can't sign in can send a personal access token made in Settings.

| Tool | What it does |
| --- | --- |
| `create_journey` | Creates a journey and returns its id and URL |
| `get_journey` | Returns phases, tasks, states, budget and totals |
| `add_phase` | Adds a phase |
| `add_task` | Adds a task with priority, deadline, cost and dependencies |
| `update_task` | Changes any field of a task |
| `update_journey` | Changes journey details |
| `add_budget_item` | Adds an expected expense |
| `add_document` | Stores written content, a PDF or an image |
| `get_progress` | Returns calculated progress, overdue tasks and budget use |
| `share_journey` | Creates a read-only link that can be turned off |
| `list_journeys` (extra) | Finds a journey by name, so "update the coffee shop plan" works |
| `add_tasks` (extra) | Adds up to 60 tasks in one call, all or nothing |

Repeated create calls return the existing record instead of a duplicate. Errors are structured as `{ "error": { "code", "message", "details" } }`. No tool deletes anything.

### Connect Claude

1. In Claude, open Settings, then Connectors, and add a custom connector.
2. Paste `https://<your-app>/mcp` and leave the advanced fields empty.
3. Select Connect, log in to DayZero and allow access.

Claude Code: `claude mcp add --transport http dayzero https://<your-app>/mcp`, then `/mcp` to sign in.

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md).

## Run it locally

Needs Node 20.9+ and PostgreSQL 15+.

```bash
npm install
export DATABASE_URL=postgres://localhost/dayzero
npm run migrate
npm run dev
```

## Tests

```bash
npm test                 # calculations, services, isolation and OAuth (needs DATABASE_URL to a migrated scratch database)
npm run check:no-ai
BASE_URL=http://localhost:3000 npm run test:e2e   # whole journey in a real browser with the official MCP client
```

The end-to-end test also runs against a live deployment. It creates two throwaway accounts and a few demos there. The admin pages list them as Test and Demo.

## Rules worth knowing

- **Task state** is worked out, not stored: a task is *blocked* until everything it depends on is completed, then *ready*. Completing out of order needs confirmation, in the app and over MCP.
- **Budget** never counts a cost twice: a task's own cost counts only while no expense is linked to that task. Remaining is budget minus spent. Variance is estimate minus actual, where an actual is recorded. Pending is the unpaid part of everything not fully paid.
- **100%** means every task is complete. Percentages round down.

## Security

- Every read and write goes through an ownership check in `lib/services/core.ts`. Another person's record is reported as not found. Composite foreign keys stop records from crossing journeys.
- Passwords use scrypt. Session, OAuth and access tokens are stored only as hashes. Share link tokens are stored readable so the owner can copy the link again; they are 256-bit random and stop working when turned off.
- A password reset uses a 6-digit code sent by email. The reply is the same whether or not the address has an account, attempts are limited, and a reset ends every other browser login.
- File types are read from the file's bytes. Files are served only to their owner.
- Share links are built from an explicit list of public fields. Notes, people, vendors, documents and activity are never included.

## Known limits

- Files are kept in PostgreSQL, up to 4 MB each and 100 MB per workspace. Move them to object storage before heavy use.
- Emailed codes come from Neon's shared sender, which is rate limited. Set your own SMTP sender in the Neon console before heavy use.
- Email addresses are not verified at sign-up. A password reset proves the address.
- Pricing on the landing page is a proposal. No plan limits are enforced and no payments are taken.
- One owner per journey. Others get read-only links; there are no editing collaborators.

## Interface

Colours, type and dark theme are tokens in `app/globals.css`; shared controls are in `components/ui.tsx`. Theme, row density, collapsed sidebar, checklist view and Focus Mode are remembered per browser in `localStorage` and applied before the first paint (`lib/prefs.ts`). A milestone is a finished phase (`lib/domain/milestones.ts`), so nothing extra is stored for the timeline.

## Google sign-in

Optional, and off until `GOOGLE_CLIENT_ID` is set. Google sends back a signed token and the server checks it against Google's public keys, so there is no client secret. Setup and how existing accounts are linked: `docs/DEPLOY.md`.

## Admin pages

The owner uses the normal dashboard with an extra Admin section: who is on the site now, every account (customers, demos and test accounts), logins, and performance. They enter their email at `/admin`, receive a 6-digit code (or use Google, if it is set up), and are signed in to their own DayZero account with admin access for 12 hours. A normal login never grants admin access, and nobody can register the owner's address with a password. An account's page shows its logins with browser and town, visits, connected apps and the kinds of action taken, never what is in a plan or a document. From there the owner can sign the person out, pause or restore the account, or delete it. When a demo is deleted, a short record of it is kept for 90 days.

It is closed until two environment variables are set:

- `ADMIN_EMAIL`: the one address that may enter.
- `NEON_AUTH_BASE_URL`: set by Neon's Vercel integration. Neon Auth sends and checks the codes. Add the site's address to its trusted domains.

Codes are sent by Neon's shared sender. Neon recommends your own SMTP sender for reliable delivery; set one in the Neon console if codes arrive late.

Open tabs report once a minute with a random ID and the section they are on. No IP address, device or full page address is stored with a visit. A login stores the browser, such as "Chrome on Android", and the town Vercel reports, but not the IP address. Visits, page load times and error counts are kept for 30 days and logins for 90.
