# REDCO Engagement Fit: PWA, login gate, logout, and Users management

Status: implemented on branch feat/pwa-users (pending rollout and acceptance run). Date: 2026-12-19.
Mockup references (in `docs/superpowers/specs/mockups/`): `pwa-login-users-mockup.html` (splash, login, account menu, Users) and `workspace-layout-mockup.html` (final laptop and phone layout, with Google photo).

## 1. Intent and why

REDCO Engagement Fit is a research tool for a PhD dissertation (Model REDCO, UGM). Respondents are civil servants (ASN) who will mostly open it on a phone. The researchers want it to feel like a real app (installable, branded, polished) and to manage who may take part without opening the Firebase console each time.

Today the page is a single `index.html` on GitHub Pages (`redco.biz.id`) with Firebase Auth (Google) and Firestore. Login is a small bar above the survey, there is no logout wording beyond a small button, there is no manifest, and the lists of allowed emails (`invited`, `admins`) can only be edited in the Firebase console because the Firestore rules forbid writes from the app.

## 2. Goals

1. **PWA:** installable on Android and iOS home screens, standalone display, correct icons, theme color, a service worker that keeps the app shell fast and never serves a stale app after a deploy.
2. **Responsive:** usable and unclipped at 360 px, 768 px and 1280 px widths, with every screen in this document.
3. **Login gate (decided: option A):** a signed-out visitor sees only the splash, then a login page (logo, one sentence about the research, "Masuk dengan Google"). No survey or dashboard content is shown before login.
4. **Splash screen:** an in-app splash (brand symbol on nila background) shown while the Firebase session resolves, about 1 second minimum so it does not flash. On Android the install splash comes from the manifest icon and colors.
5. **Logout:** an account menu (avatar, name, email, role) with a **Logout** item. Logout signs out and returns to the login page.
5b. **Google profile photo:** the account button (top right) and the top of the account menu show the signed-in user's Google photo (`user.photoURL` from Firebase Auth), round, with name, email and role. If the account has no photo or the image fails to load, show the initials on a nila circle instead. Load the image with `referrerpolicy="no-referrer"` and a small size suffix so Google's image host does not block or oversize it. The photo is only ever the current user's own. The Users table shows no photos, because other users' photos are not available without them signing in, and nothing is stored in Firestore for this.
6. **Users management (new tab "Users", English UI):** visible only to Owner and Admin. Add, list, change role, and delete emails.
   - Roles: **Owner** (stored as `admins/{email}` with `role: "owner"`), **Admin** (`admins/{email}` with `role: "admin"`), **Respondent** (`invited/{email}`).
   - Owner manages everyone. Admin manages Respondents only.
   - Nobody can delete or demote their own row.
7. **Brand identity from REDCO-brand-kit:** nila `#25317A`, kunyit `#EE9B25` / `#E58A1F`, Bricolage Grotesque for headings, Plus Jakarta Sans for body, the kit's logos, symbol, favicon and PWA icons. This replaces the current navy/orange palette and the Ubuntu body font.
8. **Google button:** white button, thin grey border, official four-color "G" logo, label "Masuk dengan Google".

## 3. Non-goals

- AI policy analysis stays disabled (the `sample` shim still returns null).
- No CSV download button, no data export UI (the Python scripts and the researcher guide cover this).
- No offline use of survey data. The service worker caches the app shell only. Firebase needs internet.
- No custom iOS splash images (`apple-touch-startup-image`). iOS shows the background color and icon. Best effort only.
- No mascot, no extra roles beyond Owner / Admin / Respondent, no email invitations or notifications, no audit log UI.
- No change to the survey questions, the REDCO formulas, or the aggregate logic.
- No custom `authDomain`. Google's account chooser keeps showing `redco-engagement-fit.firebaseapp.com`. The OAuth consent-screen branding (app name) is a separate manual step in Google Cloud and is out of scope here.

## 4. Anti-goals (a failure even if it technically works)

- A respondent can read the list of emails, or any other respondent's answers.
- Hiding the Users tab is the only protection. The Firestore rules must enforce every permission here.
- An Owner or Admin can lock everyone out (delete the last Owner) or demote themselves by accident.
- The service worker serves an old `index.html` after a deploy, so fixes never reach users.
- Secrets, service-account keys or personal email addresses are committed to the public repo.
- The existing survey, dashboard, or PDF download stops working.

## 5. Constraints

- Firebase project is on the free Spark plan. No Cloud Functions. All user management is client-side Firestore writes protected by security rules.
- Hosting is GitHub Pages (static files, legacy build from `main` root). No build step. Keep a single `index.html` plus a few static files.
- The deployed `index.html` is a retyped copy of the original artifact (not byte-verified against the source). Changes should be additive and surgical, not a rewrite.
- Login must stay `signInWithPopup`. `signInWithRedirect` is unreliable because `authDomain` differs from the app domain.
- Firestore security rules are published by the project owner in the Firebase console. The builder prepares the rules text but cannot publish it.
- Existing `admins` documents have no `role` field. They must be migrated before the new rules go live.
- The app must also work at `https://snifferisme.github.io/redco-engagement-fit-mockup/` (subpath) and at `https://redco.biz.id/`. Use relative URLs.
- No browser can test installed-PWA behavior or Google popup login inside a standalone iOS PWA. The researcher tests that on a real phone.

## 6. Approaches considered (these are my calls; the user handed over the "how")

**A. Extend the existing single `index.html` (chosen).** Add the splash, login page, account menu, Users tab, manifest link and service-worker registration to the current file. Add `manifest.webmanifest`, `sw.js` and the icon folder next to it.
Trade-off: the file grows and stays one large file, but the survey and dashboard code is untouched, deployment stays "push to main", and the Pages setup does not change.

**B. Split into modules with a build tool (Vite).** Cleaner structure, but it adds a build and a deploy pipeline (GitHub Actions) for a prototype that one person maintains, and it moves further away from the original artifact.

**C. Users management through Cloud Functions with custom claims.** Stronger server-side control, but it needs the paid Blaze plan and a separate deploy flow.

**Also considered later: rewrite in React + TypeScript + Vite + Tailwind + shadcn/ui + Workbox** (proposed by a third party). Rejected by the user: the app stays one `index.html`. A rewrite means re-implementing the survey, dashboard and policy analysis and adding a build and deploy pipeline.

**Decision (confirmed by the user):** A for the app. For Users management, rules-based client writes (not C) because Firestore rules can already enforce every permission needed here on the Spark plan.

## 7. Design

### 7.1 Screen flow

```
load -> Splash (min ~1 s, until auth state is known)
  signed out                      -> Login page
  signed in, no invited/admin doc -> "Email not registered" page (shows the email, Logout button)
  signed in, Respondent           -> App (Survey, Profile, Policy test, About) + account menu
  signed in, Admin or Owner       -> same + "Users" tab
Login page button -> signInWithPopup -> reload (as today)
Logout -> signOut -> login page
```

The "not registered" check reads the user's own document in `invited` or `admins` (needs the rule in 7.3). The gate is for experience only. Data protection is in the rules.

### 7.2 Data model

| Path | Fields | Meaning |
|---|---|---|
| `admins/{email}` | `role` ("owner" or "admin"), `addedBy`, `addedAt` | researchers |
| `invited/{email}` | `addedBy`, `addedAt` | respondents |
| `survei/{uid}`, `agregat/{doc}` | unchanged | answers and aggregates |

Document ID is the email, lowercase. An email lives in only one of the two collections. Changing role = batch write: create in the new collection, delete from the old one.

### 7.3 Firestore rules (draft; the builder finalizes and tests it)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null && request.auth.token.email_verified == true; }
    function me() { return request.auth.token.email; }
    function adminDoc() { return get(/databases/$(database)/documents/admins/$(me())).data; }
    function isAdmin() { return signedIn() && exists(/databases/$(database)/documents/admins/$(me())); }
    function isOwner() { return isAdmin() && adminDoc().get('role', 'admin') == 'owner'; }
    function isInvited() { return isAdmin() || (signedIn() && exists(/databases/$(database)/documents/invited/$(me()))); }
    function validEmailId(e) { return e == e.lower() && e.matches('^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$'); }

    match /admins/{email} {
      allow read: if signedIn() && (me() == email || isAdmin());
      allow create, update: if isOwner() && me() != email && validEmailId(email)
        && request.resource.data.role in ['owner', 'admin']
        && request.resource.data.keys().hasOnly(['role', 'addedBy', 'addedAt']);
      allow delete: if isOwner() && me() != email;
    }
    match /invited/{email} {
      allow read: if signedIn() && (me() == email || isAdmin());
      allow create, update: if isAdmin() && validEmailId(email)
        && request.resource.data.keys().hasOnly(['addedBy', 'addedAt']);
      allow delete: if isAdmin();
    }
    match /survei/{uid} {
      allow read, write: if isInvited() && request.auth.uid == uid;
      allow read: if isAdmin();
    }
    match /agregat/{doc} {
      allow read: if isInvited();
      allow write: if isAdmin();
    }
  }
}
```

Effects: a Respondent can read only their own `invited` document (needed for the gate), never the list. A regular Admin can write `invited` but cannot create, change or delete anything in `admins`. An Owner manages `admins` but never their own row. Whether `list` queries by non-admins are blocked follows from the per-document `read` condition and must be verified in the rules playground.

### 7.4 Users tab behavior

- Add: email input (trimmed, lowercased, basic format check) + role select. Admin sees only "Respondent". Owner sees Respondent, Admin, Owner. Writes `addedBy` (own email) and `addedAt`.
- List: both collections merged and sorted by role then email. Live updates via `onSnapshot`. Own row and, for Admin, rows with role Admin/Owner show Change role / Delete disabled ("locked").
- Delete asks for confirmation (in-page dialog, not `window.confirm`). Errors from Firestore (permission denied) are shown in plain English.
- English UI for this tab only. The rest of the app stays Indonesian. The tab is not rendered, and its listener is not attached, for Respondents.

### 7.5 PWA

- Files at repo root: `manifest.webmanifest`, `sw.js`, `icons/` (kit's `ikon-web` set: 192, 512, maskable 512, apple-touch-icon 180, favicon svg and 32 px png), `brand/` (kit logos used in the page).
- Manifest: `name` "REDCO Engagement Fit", `short_name` "REDCO", `start_url` `./`, `scope` `./`, `display` standalone, `theme_color` `#25317A`, `background_color` `#F2F5FB`, `lang` id. The kit's manifest uses `../` and must be adapted.
- `index.html` gets `<link rel="manifest">`, `theme-color`, apple-touch-icon, apple mobile web app meta, favicon.
- Service worker: precaches the shell (page, icons, manifest). `index.html` is network-first with cache fallback. Cache name carries a version. Requests to Firebase, Google APIs and `gstatic` are never intercepted. An old-cache cleanup runs on activate.

### 7.6 Look

Layout reference: `docs/superpowers/specs/mockups/workspace-layout-mockup.html` (laptop and phone). Style name: research workspace, light and calm, with soft glass used only as an accent. This is the approved direction. A European-dissertation style (serif, paper background) was mocked up and dropped; do not use it.

- **Palette:** primary nila `#25317A` (hover `#34439C`), accent kunyit `#EE9B25`, background `#F5F7FC`, text `#151C40`, secondary text `#4D5679`, success `#1E7A55`, warning `#A4570F`, danger `#B3261E`. Replace the current CSS variables (`--navy`, `--or`, `--sky`, `--s1..`, `--t1`, `--t2` and similar) with these. Dashboard state colors keep their meaning (green, yellow/amber, red for gap levels). Check text contrast after the swap.
- **Type:** Bricolage Grotesque for headings and numbers, Plus Jakarta Sans for body, instead of Ubuntu. Use the kit logos.
- **Cards and shape:** white cards with a thin border, radius about 14 to 20 px, light shadow. Glass (blur) only on the header and the bottom navigation. Few gradients, little motion; honor `prefers-reduced-motion`.
- **Laptop (from about 900 px):** left sidebar (logo, Survey, Profile, Policy test, Method, and an "Admin" group with Users for Owner and Admin), header (page title, year and group chips, account button with Google photo), main content, and a right insight panel.
- **Phone:** compact header with logo and account button, bottom navigation with four items (Survey, Profile, Policy test, Method), stacked cards, the survey as one question per screen with progress and a sticky Back/Next bar. Users is opened from the account menu so the bottom bar stays at four.
- **Existing content:** the survey questions, the charts and the policy-test screen keep their logic. Only their container, colors and fonts follow this style. Where an existing screen does not fit the new layout cleanly, the builder adapts it and notes the call.

## 8. Acceptance (test with three accounts, as in the earlier login test)

1. Signed out: splash, then login page; nothing else visible, including in the page source's rendered DOM.
2. Unregistered Google account: "Email not registered" page with Logout; cannot write or read anything in Firestore.
3. Respondent: no Users tab; reading `admins` list or `invited` list is denied by Firestore; can submit the survey.
4. Admin: Users tab; can add and delete Respondents; cannot add Admin/Owner; sees admin rows locked.
5. Owner: can add, promote, demote and delete others; cannot delete or demote self.
6. Logout works on desktop and phone and returns to the login page.
7. Lighthouse PWA/installability passes (manifest, icons, service worker); installs on Android; after a deploy, a normal reload gets the new version.
8. Layout checked at 360, 768 and 1280 px for every screen.
9. Survey submit, dashboard, and PDF download still work.

## 9. Rollout order (matters)

1. In the Firebase console, add `role: "owner"` to the two owner documents in `admins` and `role: "admin"` to any other (old documents have no role).
2. Save the current rules text as a rollback copy, then publish the new rules and test in the Rules playground.
3. Push the new code to `main`.
4. Run the acceptance tests above. If anything fails, revert the push and republish the old rules.

If step 3 happens before steps 1 and 2, the Users tab will not work, but the survey keeps working.

## 10. Left to the builder

Internal structure of the added code, exact CSS, the dialog and menu components, icon/size details, the copy of the login and not-registered pages (Indonesian), how to test rules (Rules playground or the emulator), and whether the splash waits for fonts. Any call made on these should be noted in the commit message.

## 10b. Where things are, and calls made after the builder check

**Where things are**
- Work happens in the git repo `C:\Users\muhammad.faisal\redco-mockup` (remote `snifferisme/redco-engagement-fit-mockup`, branch `main`, in sync with origin). Its `index.html` is the deployed file. New files (`manifest.webmanifest`, `sw.js`, `icons/`, `brand/`) go at the repo root.
- The mockup is copied into the repo at `docs/superpowers/specs/mockups/pwa-login-users-mockup.html` (with the three SVG logos beside it). Open it directly in a browser. Emails in it are fictional.
- The brand kit is `C:\Users\muhammad.faisal\Downloads\REDCO-brand-kit.zip`, as sent by the researcher's colleague and treated as final. Extract it into its own folder; do not run anything from inside it. The SVGs were checked and contain no scripts.
- The live Firestore rules cover exactly four collections (`admins`, `invited`, `survei`, `agregat`) and the draft in 7.3 replaces them entirely. The app also writes `agregat/2026-pegawai`, `2026-uji`, `2026-tema` and `hasil-*`; all are under the `agregat` rule.

**Decisions by the user after the builder check**
- **iPhone installed-PWA login (option A):** detect iOS standalone mode. If Google popup login fails there, show "Buka di Safari untuk masuk" with a link to the site URL. The Firebase session is not shared between Safari and the installed app, so the message also explains that after signing in on Safari the user can keep using Safari, or reopen the app and try again. The researcher tests on a real iPhone before the link is shared. Add this to acceptance test 6.
- **Deleting a respondent (option A):** only access is revoked. Their answers stay in `survei` and in the aggregates. The Users table does not show who has answered, because answers have no email. No new rules or data fields are added for this.

**Calls I made (please check)**
- **Admin keeps every existing researcher feature** (publishing aggregates, seeing all responses, editing the employee count, policy-test caching). In the current code "owner" means "has a document in `admins`", and that stays true. Owner differs from Admin only in Users management.
- **First owners:** set in the Firebase console during rollout step 1. No in-app bootstrap.
- **Service worker:** bump the cache name on every release that changes the shell.

## 11. Open items outside this change

- Revoke the leaked service-account key and roll the Cloudflare token.
- Set the app name in Google Auth Platform branding so the Google chooser looks right.
- Raise the researcher to Admin on the GitHub repository once they accept the invitation.
- The deployed `index.html` is still not verified against the original artifact.
