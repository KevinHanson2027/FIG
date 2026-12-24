# FIG Website — Setup & Handbook

This repo is the Fairfield Investment Group website **and** the member portal.
Everything runs on free tiers: **Vercel** (hosting), **Supabase** (database, logins, file storage)
and, optionally, a **Gmail** account for sending emails.

- **Public site** — Home, Placements, Holdings (with the portfolio reports), **About** (About Us,
  Members, and History, Mission, & Values) and **Recruiting** (Get Involved, Resources). There's also a
  **Member Login** button (top right), a mobile menu, and an **Apply now** button on Get Involved
  that opens the application form set in Recruiting → Settings.
- **Member portal** (`/portal`) — everyone gets their own login. Four sections for everyone
  (Dashboard, Portfolio, Sector Workspace, My Profile), plus a workspace for each role they hold and
  a **Website feedback** button at the bottom of the sidebar.
- **Control Panel** (co-presidents) — one page with tabs: Inbox (approvals), Members & roles,
  Website feedback, Settings (including graduation), Activity.

Built to run itself year to year: the semester and recruiting cycle are worked out from the
calendar, and members keep their own profiles up to date.

---

## One-time setup (about 20 minutes)

Do these in order. Email (step 5) is optional; everything else is required.

### 1. Upgrade the database
1. Supabase Dashboard → **SQL Editor** → **New query**.
2. Paste the whole of `supabase/schema.sql` and click **Run**. Supabase will warn about
   *destructive operations*. That's expected: each run removes and recreates the file's own security
   rules, and no member data is deleted. Go ahead and run it. If it also offers **Run and enable
   RLS**, choose **Run without RLS** instead. The file already turns RLS on for every table, and
   the other option adds statements after the summary, so the summary won't show.
3. Check the summary table it prints: every table should say `rls_enabled = true`, and you should
   see the starting roles (both Co-Presidents as admin, each sector's PM, the Marketing team).
   Rows marked **no email** are members who can't sign in until you add an email.

It's safe to run again any time (no data is deleted). **Whenever an update changes
`supabase/schema.sql`, run it again before deploying that update.**

### 2. Supabase sign-in settings
- **Authentication → URL Configuration**
  - Site URL: `https://www.fairfieldinvestmentgroup.org` (the address the domain redirects to)
  - Redirect URLs: add `https://www.fairfieldinvestmentgroup.org/**`,
    `https://fairfieldinvestmentgroup.org/**`, `https://fig-six.vercel.app/**` and
    `http://localhost:3000/**`
- **Authentication → Sign In / Providers**: keep **Email** on, and turn **off** “Allow new users to
  sign up”. The website creates accounts itself after checking the roster or an application —
  this stops anyone from skipping that with the public key.
- Optional: **Email OTP expiration** (same page) — raise it (up to 24 hours) if you'll often share
  sign-in links by hand.

### 3. Vercel environment variables
Vercel → Project → **Settings → Environment Variables** (Production + Preview), then redeploy:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | already set |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | already set |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **Secret keys** (starts with `sb_secret_`; on projects with the older keys, the **service_role** key). Server-only. Never share it or put it in code. |
| `SITE_URL` | `https://www.fairfieldinvestmentgroup.org`, **Production only** (the address used in email links) |
| `CRON_SECRET` | any long random string (protects the daily job) |
| `SITE_OWNER_EMAIL` | optional: the email of whoever maintains the website code. **Website feedback** is emailed there (needs step 5). Separate several with commas. Without it, feedback is emailed to the co-presidents. |

You can delete the old `ADMIN_KEY` and `MEMBER_KEY` — the shared passwords are gone.

### 4. First sign-in (you)
1. Supabase → **Authentication → Users → Add user → Create new user**: your school email, a
   password, and tick **Auto Confirm User**.
2. Go to `/login` and sign in. You're already an admin; finish the short setup screens.
3. Do the same for Thomas, or send a sign-in link from **Control Panel → Members & roles**
   (⋯ → Send sign-in link).

### 5. Outgoing email (optional, free)
Members sign in with the one-time password and then their own password (see How people get
in), so email isn't needed to get in, and **Forgot password?** requests reach the Inbox either
way. Setting it up adds an email alert to the co-presidents for each forgot-password request,
self sign-up for new members, automatic application, interview and approval emails, and an email
for each **Website feedback** request. Supabase's built-in email only reaches the project's own team, so the site
sends these itself through a Gmail account.

Easiest option — a shared FIG Gmail (e.g. `figportal@gmail.com`):
1. Turn on **2-Step Verification**, then create an **App Password** (Google Account → Security).
2. Add these in Vercel and redeploy:

| Name | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | the Gmail address |
| `SMTP_PASS` | the 16-character App Password |
| `EMAIL_FROM` | `Fairfield Investment Group <figportal@gmail.com>` |

Gmail allows roughly 500 emails a day. First emails may land in Junk — tell members to check.

### 6. Daily job
`vercel.json` runs `/api/cron/daily` once a day after the market closes. It records the
portfolio's value (for the performance chart) and keeps the free Supabase project from pausing
during breaks (Supabase pauses free projects after a week with no activity). It needs
`CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY`. Check **Control Panel → Settings → System status**.

### 7. Deploy
Push to `main`; Vercel deploys automatically.

### 8. Load the holdings from Fidelity
1. On Fidelity.com, download two files:
   - **Accounts → Positions** → the download icon. This one has the shares, cost, bonds and cash, and
     is named something like `Portfolio_Positions_Nov-17-2026.csv`.
   - **Activity & Orders → History**, choose the longest date range, and download. This one has the day
     and price of each purchase.
2. In the portal: **Portfolio → Update from Fidelity** (top right) → choose the files, together or
   one at a time.
3. Review the preview: share counts and cost basis, new positions (pick their sector), holdings
   no longer in the account (checked ones are marked as sold), the cash balance and the purchases.
   Click **Apply update**.

Every member can then see shares, average and total cost, value, weight, gain or loss, bond
coupons and yields, and the cash balance. Co-presidents can import; PMs can still edit their
own sector's holdings with the pencil.

**Purchases.** Shares and total cost always come from Fidelity's positions file. The History file
adds when FIG bought, how many shares and at what price, so a stock bought more than once lists
every purchase and is compared with the S&P 500 from the same dates.
- A holding's purchases are only listed when they add up to the shares and cost Fidelity reports.
  Otherwise the portal shows the first purchase date and says what to upload.
- For purchases older than Fidelity's History goes back, use a spreadsheet with **Symbol**,
  **Date**, **Shares** and **Cost** columns, saved as CSV, in the same box.
- With only a date to go on, a spreadsheet with **Symbol** and **Date** works, or the pencil on a
  holding. Pitch decks usually have the date.

**Closed positions.** This tab lists everything FIG has sold: when it was bought and sold, the cost
basis, what it sold for and the gain. On Fidelity.com the same list is under **Accounts → Positions**
in the **Closed positions** view; open a stock there to see each purchase and sale.
- **After a sale:** click **Add sale** on the tab and copy the dates and amounts (co-presidents
  only). A holding marked as sold waits at the top of the tab until this is done.
- **To check that none is missing:** in Fidelity's Closed positions view, set the timeframe to
  **Custom**, 01/01/2013 to today, click **Apply** and download. Choose that file in **Update from
  Fidelity**. It finds sales the portal doesn't have yet, and you type in their dates, because
  Fidelity's file has none. A shorter timeframe is refused: new sales couldn't be told apart.
- Fidelity leaves out dividends and Treasury bills held to maturity, so the tab does too.

This repository is public, so never commit Fidelity files or lists of trades. The sales up to
December 2026 were loaded in Supabase with a separate SQL file that a co-president keeps.

---

## How people get in

**The one-time password.** Co-presidents choose it in **Control Panel → Settings → One-time
password**, change it each semester, and share it at the first meeting. Only a scrambled copy is
stored, so write it down. It only works for members who haven't chosen a password yet or whose
password was reset, and never for co-presidents, so knowing it doesn't let anyone into an
account that's already set up.

**Members, the first time:** **Member Login** → Fairfield email + the one-time password in the
password box → they're asked to choose their own password. Then a 2-minute setup: confirm sector
and graduation year, pick roles (e.g. Recruiting), add a photo and bio, and share plans (abroad,
leadership interest).

**Members, every time after:** Fairfield email + their own password. They stay signed in on that
device until they sign out, and their login lasts until they graduate.

**Forgot password:** the member clicks **Forgot password?** and enters their email. The request
appears in **Control Panel → Inbox** (and the sidebar badge; co-presidents also get an email if
email is set up). Click **Reset password**, then give them this semester's one-time password.
They sign in with it and choose a new password. Their old password keeps working until they do.
You can also reset anyone from **Members & roles → ⋯ → Reset password**.

**Co-presidents** can't use the shared one-time password. Resetting a co-president gives you a
personal 8-character code instead, shown once and good for 24 hours; give it to them in person or
by text. This also works for a new co-president who has never signed in.

**New members (not on the roster):** **Request access** on the login page (or self sign-up, if
email is set up). Once a co-president approves them, they set up their account with the one-time
password like everyone else. Co-presidents see one card per person in
**Control Panel → Inbox** and click **Approve** (adds the roles they asked for; **Analyst only**
skips them) or **Approve all**.

**What needs a co-president:** password resets, new members and the roles they ask for, all in the
Inbox. Later changes to someone's sector, role or plans are made in **Members & roles**.
Everything else is self-serve on one page, **My Profile**. Members edit their name, photo, graduation
year, LinkedIn and bio beside a live preview of their member card and bio page, and it goes live when
they click **Publish**. Photos should be professional headshots from a FIG photo session or taken
by Fairfield; the upload box says so. Below that they change their password and add their internship
or job, which appears on the Placements page under their class with their photo and LinkedIn. Every
change is recorded in **Control Panel → Activity**.

## Roles

A member can have several. Everyone is an **Analyst**.

| Role | Gets |
|---|---|
| Analyst (everyone) | Dashboard (markets, news, the US economy, the calendar), Portfolio (overview, holdings, allocation compared with the Dow Jones U.S. Total Market Index, closed positions, heatmap), Sector Workspace (the sector's stocks, news and calendar, what needs you, assignments, attendance, resources, interviews), My Profile, referrals |
| Portfolio Manager | More tabs in Sector Workspace for their own sector: Assign work, Take attendance, Announcements and Roster (attendance, abroad, leadership interest). They can also add and edit the sector's stocks |
| Admin (Co-Presidents) | Everything. Only they have the Control Panel (website editor, Fidelity uploads, members and roles, website feedback), Roster for every team, Recruiting and the calendar's extra dates |

### Archived for now

**Marketing**, the **Portfolio Performance Group (PPG)** and **Donor Relations** are put away until
FIG needs them. Their pages, menu items and roles don't show in the portal, and Marketing's members
and the PPG card on the About page don't show on the website. Nothing was deleted: the people stay
on the roster with their roles, files and records saved.

To bring one back, delete its line from `ARCHIVED` at the top of `lib/archive.ts` and deploy.
Then take its roles out of the list in `has_role()` in `supabase/schema.sql` and run that file.

The **Recruiting** role is put away the same way, because Recruiting belongs to the co-presidents.

| Area | What comes back |
|---|---|
| Marketing | The team and its members on the website's Members page. The Marketing role: edit text, links and images on every page; keep the Placements list; publish reports |
| PPG | The Performance Group page: analytics (risk, technicals, correlation, sector vs ETF), files, assignments and meetings. PPG managers can also run Update from Fidelity, edit the calendar, and edit the Holdings page and its reports |
| Donor Relations | Its page: gifts received, donations made, the 5% giving target and receipts to send |

## Running the year

- **Each semester:** set a new one-time password (Control Panel → Settings) and share it at
  your first meeting. Settings reminds you when it's from last semester. The old one stops
  working; members who already have a password aren't affected.
- **Holdings:** after each trade, or at least monthly, download Fidelity's positions and History
  files and run **Portfolio → Update from Fidelity** (step 8). If FIG sold something, also add the
  sale on **Closed positions**. The top of the Portfolio page shows the date of the numbers, when they
  were uploaded and by whom, and turns amber once they're over a month old. The website's Holdings
  page lists the same holdings with today's prices, and never shows share counts, costs or returns.
- **Dashboard:** nothing to do. Prices update every 10 seconds while the market is open, and the news,
  the economy numbers and the calendar fill in by themselves.
  - **Markets** has the indexes, sectors, rates, commodities and world markets. Any stock or fund can
    be searched, charted, compared and added to **My list**, which is saved with each member's login.
  - The **Calendar** fills in each holding's earnings (Yahoo Finance), FOMC decisions (the Fed), CPI,
    PPI, the jobs report and JOLTS (BLS), GDP and PCE (BEA), and market holidays. FIG events
    created in Attendance (type *Event*) appear too. Co-presidents can click **Edit** on it to add
    other dates and follow more companies' earnings (e.g. NVDA).
- **Portfolio tabs:** Overview (fund value, 1D / 1M / YTD, vs. the S&P 500, best and worst holdings,
  the performance chart, today's movers and holdings news), Holdings, Allocation, Closed positions
  and Heatmap. Closed positions changes when a sale is added. The rest updates on its own:
  - 1D is live. The performance chart, 1M and YTD come from the values the daily job records
    (step 6). To add earlier days, upload a CSV with **Date** and **Value** columns (and **Cash**, if
    you have it) in **Update from Fidelity**. Once a month, also upload Fidelity's *Historical
    returns* and *Periodic returns* (cumulative) there: every finished month then matches
    Fidelity exactly, and money added or taken out doesn't count as a gain or loss. The S&P 500 beside it includes dividends, because the
    fund's value does.
  - **Allocation** first compares FIG with the Dow Jones U.S. Total Market Index the way Fidelity
    does: stocks and funds only, by standard sector. The index's weights come from a fund that
    follows it (SWTSX, on Yahoo Finance), so they can be a point away from Fidelity's. A new stock's
    sector is looked up. The names and numbers behind it are in `lib/benchmark.ts`. The dollars and
    the pie below cover the whole fund by FIG's own sectors.
- **Sector Workspace:** opens on the member's own sector, and anyone can look at another with the
  menu at the top right. Its stocks, news and calendar follow the holdings, so there's nothing to set
  up when FIG buys or sells.
- **Semesters:** nothing to do. The term is worked out from the date (Spring = January–July,
  Fall = August–December), and attendance rates reset with it.
- **Meetings:** co-presidents create general meetings (Sector Workspace → Take attendance); PMs create
  sector meetings. Open check-in and put the code on screen. Members enter it on their phone.
- **Recruiting:** Recruiting → Settings holds the **application form link** (the Google Form
  behind the Apply button on Get Involved; leave it blank to use the built-in application).
  New candidates go into the current semester's cycle unless recruiting names one. Schedule interviews from a candidate's card;
  interviewers fill in scorecards under **Sector Workspace → Interviews**.
- **Members:** the public Members page lists everyone on the roster whose profile is visible, with
  the Executive Leadership Team first in wider cards. Visitors can search, or pick a team on the
  left. New members, sector moves and new titles show up on their own.
  - The leadership card goes to the Executive Board and to anyone with a leadership title, such as
    Portfolio Manager. Set titles in **Control Panel → Members & roles**.
  - Teams follow the order in **Settings → Sectors & teams**. Within a team, people follow the
    **Order in their sector** set in **Members & roles**, then their names.
- **Placements:** the public Placements page opens on the newest class that has a placement.
  Visitors can search by name, company or role, or pick another class on the left. Each card has
  the person's photo, name, FIG title and LinkedIn, and their company's logo and name (which link to
  its website) with their role. Members add their own from My Profile. A co-president can add the
  rest under **Website → Placements**:
  - **Add placement** adds one person. Pick their roster profile and the photo, LinkedIn and title
    come from it. The title gets “Former” in front when they graduate; type a **FIG title** to
    show something else. For someone who isn't on the roster, fill in the details there.
  - **Paste a list** adds a whole list, one person per line: `Name - Company, Role`. Rows from a
    spreadsheet work too, and a `Class of 2028` line sets the class for the lines below it.
    Anyone already on the page is left out, so you can paste a running list again as it grows.
  - The list shows what a card is missing, such as **No photo or LinkedIn yet**.
- **Website text and photos:** **Website → Pages** has a tab for each public page. The History,
  Mission, & Values text comes from FIG's Constitution, so if the Constitution changes, change that
  page too.
- **Homepage carousels:** the ones beside Our Placements and Our Holdings show members' placements and
  FIG's stocks. Every visit picks different ones at random, so there's nothing to update. Only people
  with a photo are picked.
- **Website feedback:** anyone can send a bug, change or idea from the sidebar. It's emailed to
  `SITE_OWNER_EMAIL` (or the co-presidents) and listed in **Control Panel → Website feedback**,
  where **Copy open feedback** copies every open request as plain text for whoever makes the
  change. Mark each one **Done** once it's live.
- **End of year (May):**
  1. Give the incoming leaders their roles in **Members & roles**.
  2. **Control Panel → Settings → Graduation & handoff** lists the seniors, already checked.
     Click **Graduate**. They become alumni: hidden from the site, roles removed, profile kept.
     Graduate the outgoing co-presidents last, after the new ones are admins.
  3. Accepted recruits are added from the recruiting pipeline (or use Request access), then
     set up their account with the one-time password.
  4. Make sure the graduating class's placements are on the Placements page (Website →
     Placements) before they graduate.

**Ownership handoff (important):** the Supabase project, Vercel project, GitHub repo and FIG
Gmail should be owned by a shared FIG account or passed to the incoming co-presidents each year.

## Free-tier limits

- Supabase: 500 MB database, 1 GB files (photos are resized automatically), pauses after 7 idle
  days (the daily job prevents this).
- Vercel Hobby: cron runs once a day.
- Market data comes from Yahoo Finance's free, delayed feeds. If they ever change, prices show
  “unavailable” instead of breaking pages.

## Troubleshooting

- **“We couldn't find you on the roster”** — their sign-in email doesn't match an active member.
  Fix the email in Control Panel → Members & roles.
- **A member forgot their password** — they click **Forgot password?**; you reset them from the
  Inbox and give them the one-time password. If no one-time password is set, set one first.
- **A co-president forgot their password** — they click **Forgot password?**, and the other
  co-president resets them from the Inbox and gives them the personal code. If no other
  co-president can, the repo owner deletes their login in Supabase → Authentication → Users,
  then **Add user** with the same email, a new password and **Auto Confirm User**. The new login
  links to their roster entry automatically.
- **“Request rate limit reached”** when a whole room signs in at once — wait a few minutes, or
  raise the sign-in limit in Supabase → Authentication → Rate Limits.
- **Link expired or already used** — send a new one from Members & roles → ⋯ → Send sign-in
  link, or have them sign in with their password.
- **“Your changes could not be saved”** when publishing a profile — the database is behind the
  code. Run `supabase/schema.sql` again (step 1).
- **No admins left** (shouldn't happen — the database blocks removing the last one). In the SQL
  Editor:
  `insert into member_roles (member_id, role) select id, 'admin' from members_directory where email = 'you@student.fairfield.edu';`
- **The Members page says “Member profiles are being updated”** — run `supabase/schema.sql` (step 1).
- **Update from Fidelity says the database needs the latest update** — run `supabase/schema.sql`
  (step 1), then try again.
- **Closed positions says it needs the latest database update** — run `supabase/schema.sql`
  (step 1).
- **A stock shows a letter instead of its logo** — no logo was found for it. Save one as
  `public/logos/TICKER.webp` (96 × 96 px) and add the ticker to the list in `lib/logos.ts`.
- **A company on the Placements page shows a letter instead of its logo** — add its website under
  **Website → Placements** (the pencil). To use a different logo, save it in
  `public/logos/companies` (96 × 96 px, `.webp`) and add the company to `lib/companies.ts`.
- **Website → Placements, My Profile's internship box or Website feedback says the database needs
  its latest update** — run `supabase/schema.sql` (step 1). Until then the Placements page shows
  names and companies without photos.
- **A dash instead of a number on the Dashboard or Overview** — that source didn't answer (they're
  free public feeds). It fills in again on its own, usually within a few hours.
- **A holding is listed twice after an import** (e.g. a bond entered by hand) — in the preview,
  set **Portal holding** to **Same as …** for that row. If it's already saved, delete the
  duplicate with the pencil.

---

## For developers

- **Next.js 14 (App Router) + Supabase** (`@supabase/ssr`). Server Components load data; client
  components change it and call `router.refresh()` (see `useMutation` in
  `components/portal/feedback.tsx`).
- **Security lives in the database.** `supabase/schema.sql` defines Row Level Security for
  every table and storage bucket; the UI only hides what a role can't use. Account management
  (sign-in links, approvals that email people, the cron job) uses the service-role client in
  `lib/supabase/admin.ts` on the server only.
- Key folders: `app/(public)` website · `app/portal` portal · `app/portal/admin` Control Panel ·
  `app/portal/welcome` onboarding · `components/portal` UI kit (`ui.tsx`, `charts.tsx`, …) ·
  `lib/roles.ts` what each role unlocks · `lib/cms.ts` editable website fields ·
  `components/public/MemberProfile.tsx` the member card, leadership card and bio page, shared by the
  Members page and the profile editor's live preview (change it once, both update).
- **Website menu:** `lib/site-nav.ts` lists the public pages in order. The top menu, the phone menu
  and the footer are all built from it.
- **Live prices:** `components/portal/live-quotes.ts` asks `/api/quotes` for every price on the screen
  in one request, and everything inside `<LivePortfolio>` is worked out again from the answer. The
  markets on the Dashboard are listed in `lib/markets.ts`, and the economy numbers in `lib/economy.ts`.
- **Other websites** (Yahoo Finance, the news feeds, the Fed, the statistics offices) are read through
  `lib/outside.ts`. A request gives up after a few seconds, and a source that keeps us waiting is left
  alone for half a minute, so pages open without it instead of waiting.
- **Purchases** are saved with the cash balance in `settings.portfolio`, which only members can read.
  `lib/purchases.ts` works out which purchases FIG still holds (the oldest shares are sold first).
- **Search and filters:** the Members and Placements pages share `components/public/Directory.tsx`.
  The filter and the search are kept in the address (`/members?team=technology`,
  `/placements?class=2027&q=ubs`), so any view can be linked to. The old team addresses, such as
  `/members/technology`, open the new page with that team picked. `lib/search.ts` does the matching
  and `lib/members.ts` decides who gets the leadership card. Other names people search for, such as
  BofA, go under `also` in `lib/companies.ts`.
- **Company logos** are saved in `public/logos`, one per stock FIG has owned, and `lib/logos.ts`
  decides which one a holding gets. A new stock gets its logo from `/api/logo/TICKER` (the icon of
  the company's own website), so nothing has to be added after a buy. Funds, government bonds and
  cash show a plain icon.
- **Placements page:** `lib/companies.ts` holds each company's website and logo
  (`public/logos/companies`); a company that isn't in it uses the website typed with the placement
  and `/api/logo/WEBSITE`. The database's `public_placements()` fills in photos, LinkedIn and
  titles from the roster, including alumni, whose profiles visitors can't read. Headshots go
  through `next/image`, so a 10 MB photo isn't sent to every visitor.
- **Add a role:** add it to the role check constraints and helper functions in `schema.sql`, to
  `Role` in `lib/types.ts`, and to `ROLES`/`getAccess` in `lib/roles.ts`.
- **Add an editable website field:** add it to `lib/cms.ts` with its default text and read it on
  the page with `getPageText`.
- Old static HTML (`Website Pages/`, root `styles.css`) isn't served; Next.js serves `app/`.
