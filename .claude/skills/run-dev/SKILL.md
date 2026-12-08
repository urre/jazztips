---
name: run-dev
description: Start the Jazztips Astro dev server locally and open it in the browser pane. Use when the user says "run dev", "run locally", "start the site", "start the dev server", "preview it" or /run-dev.
---

# Run the Jazztips dev server

The dev server is defined in `.claude/launch.json` as **`jazztips-dev`** (`npm run dev -- --port 4324`, port **4324**).

## Start it

1. If `node_modules` is missing, run `npm install` first.
2. Start it with the preview tools: `preview_start` with `{ name: "jazztips-dev" }`. That runs the server and opens http://localhost:4324 in the browser pane. Never start it with a plain Bash `npm run dev`.
3. Tell the user the URL: http://localhost:4324

Outside the desktop app (no preview tools), run `npm run dev -- --port 4324` in the background instead.

## If the port is taken

`preview_start` refuses when port 4324 is busy. Find out what holds it:

```bash
lsof -ti tcp:4324 | xargs ps -o pid=,command= -p
```

- **It's this project's Astro server** (the command path contains `jazztips-astro`): it's already running. Navigate the browser pane to http://localhost:4324 and check the page is Jazztips.
- **It's another project** (for example `urre.me`, the ui-kit docs or jazzkonserter, which use 4321–4323): leave it alone. Pick the next free port from 4325 up (`lsof -ti tcp:<port>` prints nothing when free), update both `"port"` and the `--port` argument in `.claude/launch.json`, and start again. Mention the new port to the user.

## Stale pages or styles

Astro's dev server sometimes misses changes:

- **A new record in `src/content/` shows 404**, or **a component's old CSS keeps being served** after an edit: stop the server (`preview_stop`) and start it again.
- If the content still looks wrong after a restart, delete `.astro/data-store.json` and restart; it regenerates.

## Checking a change

After an edit that shows in the browser, reload the page in the pane and check it with `read_page`, `find` or a `javascript_tool` query (computed styles, element state) rather than asking the user to look. Screenshots and zoom take coordinates in the screenshot's frame, which may differ from the page's CSS pixels; clicking by `ref` from `find` avoids that. The pane blocks clipboard writes, so a copy button there ends in its error state.
