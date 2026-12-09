# FitNotes Merger

Merge any number of [FitNotes](http://www.fitnotesapp.com/) `.fitnotes` backups into one —
as a website (100% in-browser, SQLite compiled to WebAssembly), a CLI, or a library.

> **Live demo:** https://espipj.github.io/fitnotes-merger/ — drop your backups, get one file back.
> Nothing is uploaded: the page runs SQLite in your browser and never talks to a server.

## Why this works

A `.fitnotes` backup is not a proprietary blob — it is a plain SQLite database
(`FitNotes_Backup.fitnotes`) with the app's tables inside. FitNotes itself only imports a
backup by *replacing* everything on the phone, so moving history from two phones or merging
an old backup into a new one means merging the databases.

This project does that merge with well-defined rules:

| Data | Rule |
| --- | --- |
| Workout sets (`training_log`) | union; a set present in several backups is kept **once** (counts merge as `max`, not sum), while sets logged twice on purpose stay twice |
| Exercises & categories | matched **by name**, ids rewired; missing ones are added with their category |
| Routines | copied wholesale (sections → exercises → sets) when the name is new; existing routines are left untouched |
| Body weight, measurements, goals, workout notes/times | union; exact duplicates dropped |
| Settings, plates, units, locale | always taken from the **base** file; differences are reported |

The result is verified with `PRAGMA integrity_check` before it is handed back.

## Website

1. On the phone, open FitNotes → Settings → Backup. Do it on **every** device whose history
   you want, and keep the files safe.
2. Open the [website](https://espipj.github.io/fitnotes-merger/) and drop the files in.
   Pick one as the *base* (its settings and plates win); the biggest is chosen by default.
3. Download `FitNotes_Backup_merged.fitnotes`, copy it to the phone and open it — FitNotes
   offers *Copy to FitNotes*.

Before anything is written, the page shows a **merge preview**: per-table added / duplicate /
skipped counts and a list of exercise names that look like the same movement ("Bench" vs
"Bench Press", or names differing only by case/spacing). Tick a pair to merge it into the
base file's spelling and the preview updates; unticked names stay separate. Nothing is
written until you press **Merge backups**.

> ⚠️ Importing a backup **overwrites** the data on the phone. Take a fresh backup first, so
> nothing is lost if you change your mind.

### Privacy

The footer's **Privacy** link opens a short notice in a dialog. In summary: backups are opened
and merged in the browser, nothing is uploaded, and there are no accounts, cookies, analytics or
trackers. Everything is discarded when the tab is closed or reloaded; the only file written is
the merged backup you download. Share links carry one workout in the URL fragment (browsers do
not send that fragment to the server), so treat a share link like the workout itself — anyone
with it can read that session.

### Reading a backup

The **Read backup** tab opens one `.fitnotes` file directly in the browser and turns it into
a browsable dashboard: overview stats, weekly volume, a full workout history, per-exercise
charts and personal bests, body weight/measurements, routines and goals. Weights can be shown
in kg or lb; distances follow the same toggle. The file is opened read-only with SQLite in
WebAssembly — it is never uploaded and is discarded when you close the tab. The reader is a
single-page app with hash routes, so deep links such as `#/read/workouts` survive a refresh.

**Sharing a workout.** Open any workout and choose **Share**. That workout is compressed and
encoded into the link's `#` fragment — for example
`#/share/workout/2026-01-10?d=…` — so the link opens the date, tables and totals on any
device without a server or the original backup. Only that session is included, nothing is
uploaded, and anyone with the link can read it. The panel reports the link length and warns
when a messaging app might truncate it.

## CLI

```bash
npm install
node src/cli.js -o merged.fitnotes backup-old.fitnotes backup-new.fitnotes [more.fitnotes ...]

# optional: choose which file supplies settings/plates
node src/cli.js --base backup-new.fitnotes -o merged.fitnotes backup-old.fitnotes backup-new.fitnotes
```

It prints a per-table report of added/duplicate/skipped rows and any warnings.

## Library

```js
import { readFileSync } from 'node:fs';
import { mergeBackups } from './src/core/merge.js';

const files = ['a.fitnotes', 'b.fitnotes'].map((path) => ({
  name: path,
  bytes: new Uint8Array(readFileSync(path)),
}));

const { bytes, report } = await mergeBackups(files);
// bytes: Uint8Array of the merged SQLite database
// report: { integrity, totals, tables: [{table, added, duplicates, skipped}], warnings }
```

`mergeBackups(files, { baseIndex, aliases })` accepts any number of files (2+). `aliases` maps
exercise names from non-base files to a canonical name, e.g. `{ Bench: 'Bench Press' }`.
`inspectBackup(bytes)` returns `{ ok, sets, exercises, firstDate, lastDate, userVersion }` for
quick previews. `analyzeMerge(files, { baseIndex })` returns exercise usage plus near-duplicate
suggestions, and `previewMerge(files, { baseIndex, aliases })` runs the merge in memory and
returns only the report — useful for showing what would change before writing a file.

`readBackup(bytes)` in `src/core/read.js` returns a denormalised snapshot for display:
`{ summary, workouts, exercises, bodyWeights, measurements, routines, goals }`. It opens the
database read-only, builds plain objects and closes it again, so nothing has to stay mounted.

## Development

```bash
npm install
npm run build     # bundle src/ui/main.tsx -> app.js (esbuild, minified)
npm test          # unit tests; see below for the real-backup integration test

# run the website locally (ES modules and the wasm need http, not file://)
python3 -m http.server 4173
# then open http://localhost:4173/
```

The UI is React 19 + React Router (hash routing, so it works on GitHub Pages) with TanStack
Table and Recharts. `app.js` is a committed build artefact — rebuild it before committing UI
changes, and CI will fail if it is stale.

Integration test against real backups (paths never committed):

```bash
FITNOTES_MERGE_FILES="$HOME/a.fitnotes:$HOME/b.fitnotes" npm test
```

### Layout

```
index.html app.js style.css    website (GitHub Pages root, app.js is built)
vendor/                        sql.js + SQLite wasm, vendored (no CDN)
src/core/sqlite.js             loads sql.js in browser and Node
src/core/db.js                 small helpers over a SQLite handle
src/core/adapters.js           declarative per-table merge rules
src/core/merge.js              engine + report
src/core/read.js               read-only snapshot used by the reader UI
src/cli.js                     CLI using the same core
src/ui/main.tsx                React entry point (HashRouter + routes)
src/ui/App.tsx                 app shell, navigation and route table
src/ui/pages/                  merge page, overview, workouts, exercises, body, routines
src/ui/pages/SharedWorkoutPage.tsx  read-only view for a link-encoded workout
src/ui/lib/share.ts            workout URL compression, validation and clipboard helper
src/ui/reader/                 file picker, reader layout and React context
src/ui/components/             shared table, panel and dropzone components
tests/                         node:test unit tests + fixtures
```

Adding support for a new FitNotes table (or a new schema version) means adding an entry in
`src/core/adapters.js` — the engine does not know about individual tables.

## Caveats

- FitNotes is closed source; the schema here was reverse-engineered from real backups
  (SQLite `user_version` **22**). Merging files with different versions is refused.
- Personal-record flags are carried over verbatim; FitNotes may not recompute them until
  new entries are logged.
- A few rarely used tables (`Comment` owner ids, favourites) are copied best-effort; the
  report tells you when that happens.
- Always keep your original backups until the merged one is restored and verified.

Not affiliated with FitNotes. MIT licensed.
