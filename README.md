# Yours for Now

**Say what you need. The closest neighbors who have it and are free get asked. The first yes is yours.**

Working prototype for COMS W4170 User Interface Design, Fall 2026, Team 15: Tian Jiao, Alessandro Sayad, Tanvir Hossen and Ibrahim Ibrahim.

| | Link |
|---|---|
| Open the code in StackBlitz | https://stackblitz.com/github/ibrahimgi/yours-for-now |
| Working preview (StackBlitz) | https://stackblitz.com/github/ibrahimgi/yours-for-now?view=preview |
| Always-on copy (Vercel) | https://yours-for-now.vercel.app |
| Figma (final design: foundations, components, flows, references, prototype) | https://www.figma.com/design/V7vTsGc52mVw6H7kDFZIVt |
| Figma (Checkpoint 4 lo-fi and first hi-fi, archived) | https://www.figma.com/design/72k1mlv5OE2cpNu1UBD9D7 |

## How to open and run it

**In StackBlitz (nothing to install).** Open the StackBlitz link. It installs the packages and starts the app by itself (about 30 seconds the first time). The preview panel on the right is the app. The `?view=preview` link opens the preview on its own.

**On your own computer.** You need Node 18 or newer.

```bash
git clone https://github.com/ibrahimgi/yours-for-now.git
cd yours-for-now
npm install
npm run dev        # then open the address it prints, usually http://localhost:5173
```

No keys or `.env` file are needed. The app connects to our Supabase database with a publishable key that can only read data and call our checked functions (see "How the backend works").

**Offline demo.** Add `?offline=1` to the address (for example `http://localhost:5173/?offline=1`) to run the same rules in your browser with no database. The app also switches to this mode by itself, with an Offline demo badge, if the live database doesn't answer within 4 seconds. Free Supabase projects pause after a week without visits, so this keeps the demo working.

## Try the main path

The demo has no sign-in. Use the **Viewing as** menu beside the phone (at the top on a phone) to switch between people. Each step of the main path beside the phone also has a button that takes you to the right person.

1. As **Julia** (99 Claremont), tap the **Projector** card under Lendable near you.
2. Change the pick-up and return times, or step the budget up and down, and watch the owner count update. Try typing "costume" to see an item we don't lend, or step the budget down to Free to see the no-match message.
3. Tap **Ask the 3 closest**. The 3 closest owners who are free and fit the budget are asked, and they appear on the radar.
4. Tap **Answer as Sam** (or pick Sam from the menu). Pick one or more pickup times and tap **Yes, lend it**.
5. Switch back to **Julia**. The offer is already there, with no refresh. Pick a time and accept it. Reload the page at any point: the request, the answers and the accepted loan are saved in the database and are still there.

Other things to try: have all 3 owners say **No**, and the app asks the next closest owner by itself. Cancel a request. Use **Not this week** as an owner, which pauses that item for 7 days. **Start over** (under "What's real in this demo") gives your browser a fresh copy; nobody else is affected.

## What we built

The three core screens from our Figma prototype, plus Home and the owner's inbox that lead into them.

| Screen | Figma | What works |
|---|---|---|
| Home | 4 | "What do you need?", shortcuts for items 2 or more owners nearby have, your recent requests |
| New request | 5 | Item, dates, budget, note. A live count of owners who can help, updated as you type. Messages for items we don't lend, no match, bad dates, and late at night |
| Waiting for a yes | 6 | Every owner asked and their answer, live. Offers with pickup times. Accept, cancel. Asks the next owners when everyone said no or an hour has passed |
| Requests for you (owner inbox) | 10 | Requests waiting for your answer, with the deadline, and earlier ones with their result |
| Owner request | 10 | Dates, distance, your price, their note, pickup times. Yes, No, Not this week. Shows the result once answered |
| Lend tab and Add an item | Flow 3 | Borrow, Lend and You tabs for everyone, so a borrower can lend too. Your shelf and stats, and a form to add an item with up to 3 photos, a price type, a price and a deposit |
| Pickup photos, Notifications, You | Flow 2 (B7) | Three guided pickup photos kept on the loan for both people. A notification list behind the bell. Your building, notification settings and quiet hours |

**States on every core screen.** Loading (skeletons shaped like the real content), empty, saving ("Sending…", "Accepting…"), success, failure with a plain-language message and Try again, closed or expired, and a "Reconnecting…" line that only appears when the live connection drops. If it drops, the screen checks for changes every 10 seconds instead.

**Not in this build** (designed in Figma): Google sign-in limited to @columbia.edu and @barnard.edu (Screen 1), account setup (2), adding an item (3), confirm and pay (7), pickup and return photos (8, 9), loans (11) and owner settings (12).

## How the backend works

The backend is a Supabase (Postgres) database. As the Checkpoint 5 handout lays out, teams can use Supabase instead of Firebase, and this section documents our setup. The SQL is in [`supabase/`](supabase/), in the order to run it:

1. `01_schema.sql`: tables for buildings, walking times, people, items, busy times, requests and asks. Row-level security is on for every table, with read-only policies.
2. `02_functions.sql`: the matching rules from our Checkpoint 3 test, as database functions. Keep owners who have the item, are free the whole time, are within a 15-minute walk and fit the budget. Sort by walk, then price. Ask the closest 3. Ask the next 3 after an hour, or as soon as all 3 said no. Asks expire after an hour.
3. `03_seed.sql`: 3 buildings, 17 people and 33 items (including four PS5s with GTA 6).
4. `04_demo_reset.sql` and `05_pickup_time.sql`: the demo reset, and saving the pickup time the borrower picks.
5. `06_building_change.sql`, `07_demo_refresh.sql`, `08_add_item.sql`, `09_test_spaces.sql`, `10_shelf_and_quiet_hours.sql`: changing your building, keeping the demo data current on any day (run when the app opens and by a daily Vercel job, `api/keepalive.js`), and adding an item to your shelf. 09 gives every browser a private test space. 10 lets owners remove items from their shelf (with Undo) and makes quiet hours skip them when neighbors ask.

The browser can only **read** tables. Every change goes through a function (`send_request`, `answer_ask`, `accept_offer_at`, `cancel_request`, `ask_more`), which checks the input and who is asking before it writes anything. Realtime is on for `requests` and `asks`, which is how offers appear without a refresh.

To run your own copy: create a Supabase project, run the five files in the SQL editor in order, then start the app with `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` set to your project's URL and publishable key.

### Known limitations (and what the real app would do)

- **No sign-in in the demo.** Anyone with the link can act as any demo person, and the functions trust the person ID they're given. The real app signs in with Google limited to @columbia.edu and @barnard.edu, and the functions use the signed-in user (`auth.uid()`) instead of a passed-in ID.
- **Asking the next owners runs from the borrower's browser.** When everyone said no or the hour is up, the Waiting screen calls `ask_more`. The real app would run that on a schedule on the server (for example `pg_cron`), so it happens even if the borrower closes the app.
- **Private test spaces instead of accounts.** Each browser gets its own copy of the demo (`09_test_spaces.sql`), so people testing at the same time never see each other's requests and nobody has to reset. **Copy link** under "What's real in this demo" puts a second phone in the same test. Without sign-in, anyone with that link can join that test.
- **No push alerts yet.** The bell and the You tab show and manage notifications inside the app, but nothing is sent to phones, so owners see requests when they open the app. The real app sends a push notification or a text.

## Tools we used

- [React 19](https://react.dev) and [Vite](https://vite.dev) for the app
- [Supabase](https://supabase.com) (Postgres, row-level security, Realtime) for the backend, with [supabase-js](https://github.com/supabase/supabase-js)
- [Vercel](https://vercel.com) and [StackBlitz](https://stackblitz.com) for hosting the preview
- [Figma](https://figma.com) for the mockups
- [Tailwind CSS v4](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com) components (Button, Card, Badge, Input, Select and others, on [Radix UI](https://www.radix-ui.com) primitives), with [Lucide](https://lucide.dev) icons
- [Boring Avatars](https://github.com/boringdesigners/boring-avatars) (beam style, in our palette) for every person in the demo
- [Inter](https://rsms.me/inter/), self-hosted with Fontsource
- Claude by Anthropic, to help write and check code, SQL and copy

## Acknowledgments

- Supabase docs on [database functions](https://supabase.com/docs/guides/database/functions), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Realtime Postgres changes](https://supabase.com/docs/guides/realtime/postgres-changes)
- MDN for [`<input type="datetime-local">`](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/datetime-local) and [`Intl.DateTimeFormat`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat)
- W3C [WCAG 2.1](https://www.w3.org/TR/WCAG21/) and the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/) for accessible forms, radio groups and live regions
- [Mobbin](https://mobbin.com) for request-and-offer patterns in marketplace apps
- Stack Overflow answers on formatting local times for `datetime-local` inputs
- Item pictures (public/items) are 3D renders generated for this project in Figma from a Dieter Rams × Airbnb icon prompt, with backgrounds removed using rembg (open source). No stock images.
- Palette after Dieter Rams’ Braun work: warm paper neutrals, charcoal, and one tomato orange for the next action. Logo: a folded hang tag (public/brand).
- Course materials from COMS W4170 (Class 02 HTML and CSS workshop, and the StackBlitz states pattern from Individual Assignment 3)

## Team

| Name | UNI | Main part of Checkpoint 5 |
|---|---|---|
| Tian Jiao | tj2582 | Test data, hi-fi Screens 1 to 3, accessibility check, recruiting and follow-ups, demo recording |
| Alessandro Sayad | as8116 | App setup, Home and New request, hi-fi Screens 4 to 6, test plan and borrower sessions |
| Tanvir Hossen | th3247 | Waiting for a yes, shared components and states, offline mode, hi-fi Screens 7 to 9, evaluation notes |
| Ibrahim Ibrahim | igi2001 | Database and matching functions, owner request and inbox, hi-fi design system and Screens 10 to 12, deployment |
