// Checks that images carry no revealing metadata: GPS position, location,
// people (owner, author, contact data), camera/device and serial numbers,
// computer and original file names. Hugo strips metadata only from resized
// copies; original files can still be served as-is.
//
// Usage:
//   node scripts/image-metadata.mjs [--fix] [files or folders...]
//   npm run lint:images     check all images in the repo (tracked and new)
//   npm run images:strip    remove the metadata from the flagged images
//
// --fix removes all metadata from the flagged (or explicitly given) images.
// Pixels are not touched. The colour profile (ICC), orientation and PNG
// gamma/sRGB/resolution are kept, so images look the same, and so are
// copyright, credit and usage terms of licensed photos.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { exiftoolPath } from "exiftool-vendored";

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|tiff?|heic|heif|avif)$/i;

// Revealing metadata, matched against "Family0:Family1:Tag" keys from exiftool
const SENSITIVE = [
  ["GPS position", /(^|:)GPS(:|[A-Z])|:GPS[A-Z]/],
  ["location", /:(Location\w*|City|Country\w*|Province\w*|State|Sub-?location|LocationCreated\w*|LocationShown\w*)$/i],
  ["person", /:(OwnerName|CameraOwnerName|Artist|Author|XPAuthor|By-?line\w*|Creator|CreatorContactInfo\w*|CreatorWork\w*|Contact\w*|Email\w*|Phone\w*|Address\w*)$/i],
  ["serial number", /Serial/i],
  ["camera/device", /^MakerNotes:|:(Make|Model|LensMake|LensModel|LensID|Lens|LensInfo|CameraModelName|UniqueCameraModel)$/],
  ["computer/file names", /:(HostComputer|RawFileName|OriginalFileName|PreservedFileName)$/],
  // Not flagged on purpose: editing history (tool names and random IDs) and
  // comments like "Created with GIMP", which every export tool writes. --fix
  // still removes them together with everything else.
];

const STRIP_ARGS = [
  "-all=",
  "--ICC_Profile:all",
  "-tagsFromFile", "@",
  "-Orientation",
  // Copyright information of licensed photos must stay (removing it can
  // breach the licence and copyright law)
  "-Copyright",
  "-CopyrightNotice",
  "-Rights",
  "-Credit",
  "-UsageTerms",
  "-PNG:Gamma",
  "-PNG:SRGBRendering",
  "-PNG-pHYs:all",
];

const args = process.argv.slice(2);
const fix = args.includes("--fix");
const paths = args.filter((a) => a !== "--fix");

const exiftool = await exiftoolPath();
const fileErrors = new Map();
// exiftool exits non-zero if a single file fails: collect those errors per
// file and carry on with the others.
const run = (exifArgs) => {
  const res = spawnSync(exiftool, exifArgs, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (res.error) throw res.error;
  for (const line of res.stderr.split("\n")) {
    const m = line.match(/^Error: (.*) - (.+)$/);
    if (m) fileErrors.set(m[2], m[1]);
  }
  return res.stdout;
};

// Tracked and new (not ignored) images, or only the given files/folders
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...paths], { encoding: "utf8" })
  .split("\n")
  .filter((f) => IMAGE_EXT.test(f) && existsSync(f) && statSync(f).isFile())
  .sort();

if (files.length === 0) {
  console.log("No images found.");
  process.exit(0);
}

const findSensitive = (list) => {
  const out = [];
  const stdout = run(["-j", "-G0:1", "-a", "-q", "-q", ...list]);
  for (const entry of stdout.trim() ? JSON.parse(stdout) : []) {
    const hits = new Map();
    for (const key of Object.keys(entry)) {
      if (/^(File|System|ExifTool|Composite)\b/.test(key)) continue;
      const hit = SENSITIVE.find(([, re]) => re.test(key));
      if (hit) hits.set(hit[0], [...(hits.get(hit[0]) || []), key.split(":").pop()]);
    }
    if (hits.size) out.push({ file: entry.SourceFile, hits });
  }
  return out;
};

const reportFileErrors = () => {
  if (fileErrors.size === 0) return false;
  console.error(`✖ ${fileErrors.size} image(s) could not be processed:\n`);
  for (const [f, msg] of fileErrors) console.error(`  ${f}\n      ${msg}`);
  console.error("\nA common cause is a wrong file extension (e.g. a PNG saved as .jpg): rename the file and its references.\n");
  return true;
};

let findings = findSensitive(files);

if (fix) {
  // Explicitly given files are always stripped, otherwise only flagged ones
  const targets = paths.length ? files : findings.map((f) => f.file);
  if (targets.length) run(["-q", "-q", "-overwrite_original", ...STRIP_ARGS, ...targets]);
  const failed = reportFileErrors();
  console.log(`Stripped metadata from ${targets.length - fileErrors.size} image(s). Pixels are unchanged.`);
  findings = findSensitive(targets.filter((t) => !fileErrors.has(t)));
  if (findings.length) {
    console.error(`✖ ${findings.length} image(s) still contain revealing metadata after stripping:`);
    for (const { file } of findings) console.error(`  ${file}`);
  }
  process.exit(failed || findings.length ? 1 : 0);
}

const failed = reportFileErrors();
if (findings.length === 0) {
  if (!failed) console.log(`✔ ${files.length} image(s) carry no revealing metadata.`);
  process.exit(failed ? 1 : 0);
}

console.error(`✖ ${findings.length} of ${files.length} image(s) contain revealing metadata:\n`);
for (const { file, hits } of findings) {
  const summary = [...hits].map(([cat, tags]) => `${cat} (${[...new Set(tags)].slice(0, 4).join(", ")})`).join("; ");
  console.error(`  ${file}\n      ${summary}`);
}
console.error("\nRun `npm run images:strip` (or `npm run images:strip -- <file>`) and commit the result.");
process.exit(1);
