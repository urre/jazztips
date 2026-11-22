// Lists the Qobuz favourite albums on the local Roon Core, newest favourite
// first, and marks the ones that already have a record in src/content.
//
//   npm --prefix scripts/roon run favourites -- [--new] [--limit N] [--json]
//
//   --new       only albums that aren't on Jazztips yet
//   --limit N   stop after N albums (counted after --new filtering)
//   --json      print JSON instead of a table
//
// The first run pairs with Roon: enable "Jazztips favourites" under
// Roon → Settings → Extensions. The pairing token is kept in config.json
// next to this script (git-ignored).

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const RoonApi = require("node-roon-api");
const RoonApiBrowse = require("node-roon-api-browse");
const RoonApiStatus = require("node-roon-api-status");

const here = path.dirname(fileURLToPath(import.meta.url));
const content = path.resolve(here, "../../src/content");
const FAVOURITES = ["Qobuz", "My Qobuz", "Favorite Albums"];

const args = process.argv.slice(2);
const onlyNew = args.includes("--new");
const asJson = args.includes("--json");
const limitAt = args.indexOf("--limit");
const limit = limitAt >= 0 ? Number(args[limitAt + 1]) : Infinity;

// node-roon-api keeps its pairing in ./config.json
process.chdir(here);

// Roon subtitles link artists as [[id|Name]]
const plainArtist = (subtitle = "") => subtitle.replace(/\[\[\d+\|([^\]]+)\]\]/g, "$1").trim();

// Streaming titles carry edition noise that Jazztips titles don't
const cleanTitle = (title) =>
  title
    .replace(/\s*[([][^)\]]*(remaster|edition|instrumental|deluxe|reissue|anniversary|rvg|mono|stereo)[^)\]]*[)\]]/gi, "")
    .trim();

const norm = (text = "") =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[([][^)\]]*[)\]]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const frontmatterValue = (source, key) =>
  source.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, "m"))?.[1] ?? "";

const records = fs
  .readdirSync(content)
  .filter((file) => file.endsWith(".md"))
  .map((file) => {
    const source = fs.readFileSync(path.join(content, file), "utf8");
    return { file, title: norm(frontmatterValue(source, "title")), artist: norm(frontmatterValue(source, "artist")) };
  });

function findRecord(title, artist) {
  const t = norm(cleanTitle(title));
  const words = norm(artist).split(" ").filter((word) => word.length > 3);
  return records.find((record) => {
    if (!record.title) return false;
    const sameTitle =
      record.title === t ||
      (t.length > 4 && record.title.includes(t)) ||
      (record.title.length > 4 && t.includes(record.title));
    const sameArtist = words.some((word) => record.artist.includes(word) || record.title.includes(word));
    return sameTitle && (sameArtist || record.title === t);
  });
}

function report(favourites) {
  const rows = favourites
    .map((item, index) => {
      const artist = plainArtist(item.subtitle);
      const record = findRecord(item.title, artist);
      return {
        position: index + 1,
        title: item.title,
        cleanTitle: cleanTitle(item.title),
        artist,
        onJazztips: Boolean(record),
        record: record?.file ?? null,
      };
    })
    .filter((row) => !onlyNew || !row.onJazztips)
    .slice(0, limit);

  if (asJson) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  for (const row of rows) {
    const status = row.onJazztips ? `on site (${row.record})` : "NEW";
    console.log(`${String(row.position).padStart(3)}  ${status.padEnd(4)}  ${row.cleanTitle} — ${row.artist}`);
  }
  const total = favourites.length;
  const fresh = favourites.filter((item) => !findRecord(item.title, plainArtist(item.subtitle))).length;
  console.log(`\n${total} favourites, ${fresh} not on Jazztips`);
}

const roon = new RoonApi({
  extension_id: "se.jazztips.favourites",
  display_name: "Jazztips favourites",
  display_version: "1.0.0",
  publisher: "Jazztips",
  email: "noreply@jazztips.se",
  log_level: "none",
  core_unpaired: () => {},
  core_paired: async (core) => {
    const browse = core.services.RoonApiBrowse;
    const call = (method, options) =>
      new Promise((resolve, reject) =>
        browse[method]({ hierarchy: "browse", ...options }, (error, body) =>
          error ? reject(new Error(String(error))) : resolve(body)
        )
      );
    const loadAll = async (level) => {
      const items = [];
      for (;;) {
        const page = await call("load", { level, offset: items.length, count: 100 });
        items.push(...page.items);
        if (!page.items.length || items.length >= page.list.count) return items;
      }
    };

    try {
      let level = (await call("browse", { pop_all: true })).list.level;
      for (const title of FAVOURITES) {
        const item = (await loadAll(level)).find((entry) => entry.title === title);
        if (!item) throw new Error(`Roon has no "${title}" here. Is Qobuz connected in Roon?`);
        level = (await call("browse", { item_key: item.item_key })).list.level;
      }
      report(await loadAll(level));
      process.exit(0);
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  },
});

roon.init_services({
  required_services: [RoonApiBrowse],
  provided_services: [new RoonApiStatus(roon)],
});
roon.start_discovery();

setTimeout(() => {
  console.error(
    'No Roon Core answered within 60 s. Is Roon running on this network, and is "Jazztips favourites" enabled under Roon → Settings → Extensions?'
  );
  process.exit(1);
}, 60000);
