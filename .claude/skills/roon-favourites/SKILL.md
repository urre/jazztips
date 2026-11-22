---
name: roon-favourites
description: Pull the user's latest Qobuz favourite albums from their local Roon Core and add the jazz ones that aren't on Jazztips yet as records, using the jazztips skill. Use when the user asks to add their latest favourites, "pull new records from Roon", "what have I favourited that isn't on Jazztips", or /roon-favourites [count].
---

# Roon favourites → Jazztips records

The user favourites albums on Qobuz, and their Roon Core sees those favourites under
Qobuz → My Qobuz → Favorite Albums, newest favourite first. `scripts/roon/favourites.mjs`
reads that list over the Roon extension API and marks which albums already have a record.

## 1. Read the favourites

```bash
cd "$CLAUDE_PROJECT_DIR"
[ -d scripts/roon/node_modules ] || npm --prefix scripts/roon install --silent
npm --prefix scripts/roon run --silent favourites -- --new --limit 40 --json
```

- `--new` drops albums already on Jazztips. `--limit N` caps the output. Without `--json` it prints a table.
- **First run on a machine, or "No Roon Core answered":** ask the user to open Roon → Settings → Extensions and click **Enable** next to **Jazztips favourites**, then run the command again. The pairing token is stored in `scripts/roon/config.json` (git-ignored, never commit it).
- The matching is fuzzy. Before adding an album marked new, `grep -il` its title in `src/content/` to be sure it isn't there under a different title.

## 2. Choose which albums to add

Go through the new albums in list order (newest favourite first) and keep the ones that are:

- **Jazz.** Skip classical, pop, rap, country and so on. Judge from artist and title; if unsure, look the album up with the iTunes Search API (`primaryGenreName`).
- **Original albums.** Skip compilations, best-ofs and box sets (e.g. "Finest Hour", "Best of", "The Emarcy Sessions", "Collection", "Vol. X" series of various artists) unless the user asks for them.

Take as many as the user asked for. If they didn't give a number, list the first ~10 candidates and ask how many. Tell the user which albums you skipped and why.

## 3. Add each album with the jazztips skill

For each chosen album, follow the `jazztips` skill (`.claude/skills/jazztips/SKILL.md`) with `Artist - Album`. Use the clean title (edition notes like "(Remastered 2006)" removed) and the leading artist. Several albums can be researched in parallel, then written, uploaded, built and committed together; commit each record on its own (`Add record: <Artist> - <Album>`) and push once at the end.

Tips that save time for older catalogue albums:

- **Streaming links:** web search rarely returns Spotify, TIDAL or Qobuz album URLs. Use the built-in browser on each service's own search page and read the `/album/` links from the DOM:
  - Spotify: `https://open.spotify.com/search/<query>/albums` (works logged out)
  - Qobuz: `https://www.qobuz.com/se-en/search/albums/<query>`; once on qobuz.com, `fetch()` further search pages from the same origin
  - TIDAL: `https://tidal.com/search/albums?q=<query>` (the first load may return 403, the app then renders; wait a few seconds)
  - Apple: the iTunes Search API (`https://itunes.apple.com/search?term=...&entity=album`)
- **Prefer the version that was favourited.** The Roon title tells you which edition (e.g. "(Remastered)"); pick that edition's Qobuz link. The label and year in the record are still the original release's.
- **Cover:** the Qobuz album page's `og:image`, with `_600.jpg` swapped for `_max.jpg`, is a clean, large cover that Cloudinary can fetch.

## 4. Report

List the added records with their commit SHAs, the albums skipped (and why), and any link that couldn't be found.
