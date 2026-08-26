# CrossWorlds Leaderboard

A shared race-time leaderboard for Sonic Racing: CrossWorlds, built as a static site
you can host free on GitHub Pages. Data is shared between everyone who visits the
site, backed by a free Firestore database.

## What it does

- **Regular / Super Sonic toggle** — a switch at the top of the page selects which
  mode you're viewing and logging to. Each mode has its own completely separate
  data: its own race log, its own track rankings, and its own leaderboard. Times
  from one mode never affect the other.
- **Leaderboard** — everyone's average rank across every track they've raced in the
  selected mode (lower is better).
- **Track Rankings** — per-track breakdown of who's fastest, with each driver's best
  time, for the selected mode.
- **Race Log** — full history of every logged race in the selected mode. You never
  need to delete an old time when someone sets a new one — only each driver's best
  time per track counts toward rankings, so old entries just sit there as history.

## 1. Create a free Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and sign in
   with any Google account.
2. Click **Add project**, give it any name, and finish the setup wizard (you can
   disable Google Analytics for this project — not needed).
3. On the project's home screen, click the **Web** icon (`</>`) to register a new
   web app. Give it a nickname (e.g. "leaderboard"). You don't need Firebase
   Hosting — GitHub Pages will host the site.
4. Firebase will show you a code snippet containing a `firebaseConfig` object.
   Copy those values into **`firebase-config.js`** in this project, replacing the
   placeholder text.

## 2. Turn on the database

1. In the Firebase console, go to **Build > Firestore Database > Create database**.
2. Choose a location close to you and start in **test mode** (this allows read/write
   for 30 days, which is fine to get going).
3. Before test mode expires — or right away, if you'd rather do it properly — go to
   the **Rules** tab and replace the rules with:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /races/{raceId} {
         allow read, write: if true;
       }
       match /superSonicRaces/{raceId} {
         allow read, write: if true;
       }
     }
   }
   ```

   If you already published rules that only cover `races`, go back to the
   **Rules** tab and add the `superSonicRaces` block above, then **Publish**
   again — otherwise Super Sonic times will fail to save.

   This keeps things simple (no login system) since it's meant for a small group of
   friends. Anyone with the site's URL can add or delete race times — that's the
   trade-off for not building a login system. If that's ever a problem, the next
   step up would be adding Firebase Authentication, which is a bigger change.

## 3. Put this on GitHub

1. Create a new repository on GitHub (public or private both work for Pages, though
   private repos need a paid plan for Pages — public is simplest).
2. Upload all the files in this folder (`index.html`, `style.css`, `app.js`,
   `tracks.js`, `firebase-config.js`, `README.md`) to the repo — either drag-and-drop
   in the GitHub web UI, or via git:

   ```
   git init
   git add .
   git commit -m "Initial leaderboard site"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```

## 4. Turn on GitHub Pages

1. In the repo, go to **Settings > Pages**.
2. Under **Build and deployment**, set **Source** to "Deploy from a branch".
3. Set **Branch** to `main` and folder to `/ (root)`, then **Save**.
4. After a minute or two, your site will be live at:
   `https://YOUR-USERNAME.github.io/YOUR-REPO/`

Send that link to your friends — everyone who visits sees and can add to the same
shared leaderboard.

## Editing the track list

Open `tracks.js` to add, remove, or rename tracks. The dropdown on the form and the
Track Rankings tab both pull from that same list automatically.

## Local testing

You can open `index.html` directly in a browser to test, or run a simple local
server (`python3 -m http.server` in this folder) — either works, since there's no
build step.
