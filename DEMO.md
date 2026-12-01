# wHACKiest kit: 2-minute demo

**In one line:** it reads your code changes to write meaningful commit messages, and reads your whole project to write a README that fits it. Automatically, and offline.

## What it does

**1. Commit messages (git hooks).** When you commit, it looks at what you actually changed and picks the wHACKiest prefix:

| Prefix | For | Example signal |
| --- | --- | --- |
| `whack` | New features | a new file with a new function |
| `unbreak` | Bug fixes | "fix" wording plus a null check or try/catch |
| `polish` | UI/UX | stylesheets, layout and style properties |
| `brainwave` | AI/ML | model, prompt or dataset code |
| `experiment` | Prototypes | code under `experiments/` or `sandbox/` |
| `blueprint` | Architecture | renames, moves, build or CI config |
| `scribble` | Documentation | Markdown, docs |
| `tune` | Performance | caching, memoisation, batching |
| `checkpoint` | Testing | test files |

It writes the whole message (`whack: add google login`), shows **why** it chose that prefix, and lets you edit before saving. Mixed commits get the other kinds named in the message body, with a hint on which files to unstage to split them. Messages without a valid prefix are rejected.

**2. README (GitHub Action).** On every push it reads the problem statement and the code, works out the project's category (AI/ML, fintech, web app, mobile app, developer tool), and writes the sections that category needs. It keeps everything people wrote by hand, and only rewrites its own sections. This repository's own [README](README.md) is maintained this way, and the [Actions tab](https://github.com/shashwat106/bwchallenge1/actions) shows it running.

## Live demo (Windows PowerShell)

**Setup, once** (needs internet the first time, to fetch the kit):

```powershell
mkdir whackiest-demo; cd whackiest-demo; git init -b main
npx github:shashwat106/bwchallenge1 install
```

**1. A feature → `whack`**

```powershell
mkdir src; Set-Content src/login.js "export function googleLogin(token) {`n  return token;`n}"; git add .; git commit -m "Add Google login"
```

Result: `whack: add Google login`

**2. A bug fix → `unbreak`** (opens the editor with the suggestion and the reasons; save and close to accept)

```powershell
Add-Content src/login.js "// fix: crashed when the token was missing`nexport function safeLogin(t) {`n  if (!t) return null;`n  return googleLogin(t);`n}"; git add .; git commit
```

**3. Styling → `polish`**

```powershell
mkdir src/styles; Set-Content src/styles/theme.css ".card { padding: 16px; border-radius: 12px; }"; git add .; git commit -m "Nicer cards"
```

Result: `polish: nicer cards`

**4. Docs → `scribble`**

```powershell
Set-Content README.md "# Demo"; git add .; git commit -m "Write readme"
```

Result: `scribble: write readme`

**5. The convention is enforced**

```powershell
git commit --allow-empty -m "feat: something"
```

Result: rejected, with the list of valid prefixes.

**6. See every decision**

```powershell
git log --oneline
```

## Using it on any repository

- **Hooks:** `npx github:shashwat106/bwchallenge1 install` in the repository. Skip once with `WHACKIEST_SKIP=1`. Remove with `node .git/hooks/whackiest/bin/whackiest.js uninstall`.
- **README:** add `.github/workflows/readme.yml`:

```yaml
on:
  push:
    branches: [main]
    paths-ignore: [README.md]
permissions:
  contents: write
jobs:
  readme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: shashwat106/bwchallenge1@main
```

## Design choices worth knowing

- **Offline and explainable.** The classifier is rule-based, so every suggestion has reasons. Code (which can contain secrets) never leaves the laptop.
- **The developer stays in charge.** Every suggestion can be edited before it is saved: review, edit, approve.
- **Safe Action.** Inputs reach scripts as environment variables (no shell injection); it never reads `.env` or key files; the README commit cannot trigger itself in a loop.
- **Tested.** 41 tests, including real commits in throwaway repositories, run on Node 18, 20 and 22 on every push.
