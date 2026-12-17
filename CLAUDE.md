# tim-koko.ch website

Hugo site for <https://tim-koko.ch>. German is the default language (no URL prefix, `content/de/`), English lives under `/en/` (`content/en/`). Netlify builds and deploys `main`; every PR gets a deploy preview.

This repo is **public**. Commits, PRs, issues and this file must not contain internal information: no client names without approval, no internal process details, no personal data. Internal context lives in the private repos listed below.

## Commands

- Install with `npm ci`. Hugo comes from npm (`hugo-extended`), so always use `npm run start` (dev server) and `npm run build`. Never use a globally installed `hugo`: it is usually older and lacks Dart Sass. In a worktree or fresh checkout run `npm ci` too, don't symlink `node_modules` (Hugo's security policy blocks it).
- Ask before starting the dev server; people often run it themselves.
- Checks, the same as CI (`.github/workflows/node.js-ci.yml`):
  - `npm test`: ESLint, Stylelint, markdownlint, image metadata (`npm run lint:images`)
  - `npm run build && npm run lint:html`: html-validate on `public/`, including non-empty `alt` on every `<img>`
  - `npm run lint:seo`: every `<title>` is 60 characters or less
  - `npm run lint:third-party`: the site loads only third-party hosts listed in `scripts/third-party-allowlist.json` (build with `HUGO_UMAMI_CODE=true` to include the analytics script, as in production)
- Drafts and future-dated posts are not built by default. Add `-- -D -F` to the build to check them too.

### Pull requests and `main`

- `main` is protected by a GitHub ruleset: no direct pushes, no force pushes, every change goes through a pull request.
- A PR can only be merged when these checks are green: `build (ubuntu-latest)`, `Analyze (javascript)`, `netlify/tim-koko-ch/deploy-preview`, `Build base`, `Build pr` and `Compare output`.
- If a PR shows "BLOCKED" although nothing is red, a required check never ran, usually because the branch is older than a new workflow. Update the branch ("Update branch" → "Update with merge commit" on the PR page, or `gh pr update-branch <nr>`), and all checks run again. Don't rebase and force-push shared PR branches.

## Content rules

- **Always update both languages.** Every change in `content/de/` or `data/de/` gets the same change in `content/en/` or `data/en/`: text, images, alt texts, captions. Per-language images live in `content/{de,en}/blog/images/`. `assets/` is shared and needs only one change.
- **`seoTitle`:** if `title` is longer than 49 characters, add a `seoTitle` of 49 characters or less in both languages, with the main keyword first. It only replaces the `<title>` tag; the H1 and social titles keep `title`.
- **`description`** is required on every page.
- **Alt texts:** `custom-image` takes the alt text as its third parameter. Teaser and header images use the page title automatically.
- **`lastmod`:** set it to today's date on any content change to an existing page, even if you only change `seoTitle`, a description or an alt text. Pure typography or formatting fixes (quotation marks, dashes, whitespace) are not content changes: leave `lastmod` as it is. After each production deploy, `functions/deploy-succeeded.js` reports pages with a `lastmod` from the last 7 days to IndexNow (Bing). Pages without a new `lastmod` are not reported.
- **Image metadata:** new images must not carry GPS position, names, camera serials or similar. Run `npm run images:strip -- <file>` on every new photo or graphic before committing; `npm test` (CI) fails otherwise. The strip keeps pixels, colour profile, orientation and the copyright notice of licensed photos. Also check the image itself: no people who haven't agreed, no serial numbers, MAC addresses or licence keys in screenshots.
- **Images of future-dated posts are public immediately.** Hugo publishes the folders `content/{de,en}/blog/images/…` on the next deploy, even if the post's `date` is still in the future. Images that must stay unpublished until the post appears belong in the drafts (content-toolkit), not here.
- **Internal links** always use `relref`, never fixed URLs.
- **Typography (Swiss rules):** German texts use «…» (inner quotes ‹…›), the en dash – with spaces as a dash and without spaces for ranges (2022–2024), no em dash —, and ’ as thousands separator (69’558.25 CHF). English texts use “…” and the en dash with spaces. Code, front matter syntax and shortcodes keep straight quotes. The full rules are in `../processes/prozesse/tk-operative-prozesse/sprache-und-tonalitaet.md` (section «Typografie»).
- The full blog and reference process (front matter template, images, checklist) is in `../processes/prozesse/tk-operative-prozesse/marketing.md`. That file is the source of truth: read it there and don't copy it here.

## Dependency updates

Dependabot opens update PRs after a 7-day cooldown (security updates immediately). The workflow `.github/workflows/build-diff.yml` builds the site from the base branch and from the PR in parallel and compares the generated `public/` folders; the result is in the job summary of every PR.

Dependabot PRs are merged automatically only if they are not a major update, the generated site is identical, and every package is in class A or B:

| Class | Packages | Auto-merge |
| --- | --- | --- |
| A: tooling, only affects checks | eslint, @eslint/*, globals, stylelint (+ configs), markdownlint-cli2, html-validate, exiftool-vendored, auto-changelog, shx, gonzales-pe, scss-parser, GitHub Actions | yes (minor/patch, grouped into one PR) |
| B: build chain | hugo-extended, sass-embedded, postcss, postcss-cli, autoprefixer, purgecss, @babel/*, @thulite/images | yes, if the generated site is identical |
| C: runs in the visitor's browser | swiper, swup (+ plugins), animejs, headroom.js, scroll-out, dotlottie-web, bootstrap, @popperjs/core, lazysizes, quicklink | no, check the deploy preview |

We use Dependabot, not Renovate (decided 2026-12-02). The site has almost only npm dependencies, and Dependabot covers them with the setup above without an extra GitHub App or service provider. Reconsider Renovate if all tim&koko repos should share one update configuration, or if the site gets versions outside npm (containers, versions in config files). Dependabot does not update the Node version in `.nvmrc`: raise it by hand when a new Node LTS comes out.

A new dependency goes into one of the classes: add it to the list in `build-diff.yml` (A and B) and, for class A, to the `tooling` group in `.github/dependabot.yml`. Unlisted packages are never merged automatically.

## Privacy

The privacy policy is `content/{de,en}/datenschutzerklaerung.md`. It currently covers: forms via Netlify Forms with forwarding to Google Chat (`functions/submission-created.js`), newsletter sign-ups imported manually into Brevo, Umami analytics without cookies, YouTube embeds in privacy mode, and server logs.

Any change that adds or changes processing of personal data needs, in the same PR:

- the privacy policy updated in DE and EN, with a new `lastmod`
- a note in the PR asking the owner of the privacy process to check the data processing agreement register (`../processes/prozesse/tk-support-prozesse/adv-verzeichnis.md`) and the GDPR assessment in `../processes/prozesse/tk-support-prozesse/datenschutz.md`

Examples: a new form or form field, a new third-party script, embed, font or CDN, analytics or tracking, a Netlify function that sends data to another service, a new newsletter tool or automation.

CI enforces the third-party part: `npm run lint:third-party` fails when the built site loads a host that isn't in `scripts/third-party-allowlist.json`. Add a host there only together with the privacy policy update, with its purpose and the policy section. Prefer self-hosting (fonts, scripts) over adding a host.

## Data and AI tools

The team's rules for AI tools are in the private processes repo. When it is checked out next to this repo, they are loaded here:

@../processes/prozesse/tk-support-prozesse/ki-tools.md

Without access to it, at least: never put secrets (passwords, tokens, keys) into prompts, files or commits, and nothing internal or confidential into this public repo.

## Related repos

tim&koko repos are cloned next to each other (`../<repo>`). If one is missing locally, read it with `gh api repos/tim-koko/<repo>/contents/<path>` and suggest cloning it next to this one.

| Repo | Visibility | What's there |
| --- | --- | --- |
| `../processes` | private | Marketing process with the blog/reference workflow and SEO rules (`prozesse/tk-operative-prozesse/marketing.md`), language and tone (`sprache-und-tonalitaet.md`), confidentiality (`kommunikations-guidelines.md`), data protection with GDPR assessment and the yearly deletion of form submissions (`prozesse/tk-support-prozesse/datenschutz.md`), register of data processors (`adv-verzeichnis.md`), rules for AI tools (`ki-tools.md`) |
| `../content-toolkit` | private | Claude skills for blog posts and LinkedIn posts, blog drafts (`drafts/blog/`) before they become a PR here |
| `../brand` | public | Brand guide brand.tim-koko.ch: logo, colours, typography, photography |

If you change something here that the processes repo documents (front matter, CI checks, shortcodes, the publishing workflow, forms or third-party services), suggest the matching update to `../processes/prozesse/tk-operative-prozesse/marketing.md` or `../processes/prozesse/tk-support-prozesse/datenschutz.md` in the same task.

## Keeping this file current

This file is the team's shared memory for this repo. When you learn a lasting convention for this repo, suggest adding it here through a PR instead of only saving it to your local memory. Personal or temporary notes, such as the status of open PRs, stay in local memory.
