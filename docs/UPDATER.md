# ✧ Starlight Updater

In **Settings → Starlight Updater**, check the current configured Git tracking branch, review the target commit, then explicitly select Update and restart. It fetches from the configured remote and permits only a verified fast-forward to the checked upstream SHA. No force reset, branch switching, automatic stash or credential prompting. Local changes (including untracked non-ignored files), divergent history, stale checks, unsupported runtime requirements and another registered launcher instance block the update. Exact pinned runtime dependency changes and verified public-registry npm v3 lockfile updates are staged in the candidate checkout, with install scripts disabled. Flat exact-version overrides are supported only with a verified lockfile.

The first version containing this feature must be obtained using your existing update method. The revised Start-Starlight BAT files and `npm start` launch a small persistent Node parent; the server exits with a dedicated restart code only after completing a confirmed update. The parent starts the new code on the same address with the same environment/data root, without opening another browser. Direct `node server.js` remains available for development but cannot perform an automatic restart. On Termux use `npm start`.

Save open editors and drafts, finish any active generation/import and close other Starlight instances before updating. In-flight server handlers block apply; new requests are rejected during merge. Other tabs need a refresh, and unsaved browser editors are not guaranteed to survive reload. A registered second launcher in the same checkout blocks apply. Old manually launched server processes and external Git commands are not coordinated; close them first.

The updater uses existing local Git authentication without an interactive prompt. On Git authentication failure, resolve credentials in the terminal. Ordinary supported dependency changes install automatically in the isolated candidate. Node engine, package manager, registry configuration, unsupported override or lockfile changes still require a manual update. A one-time manual fast-forward is necessary when upgrading an older updater that does not yet support lockfiles. If restart fails, check the terminal and start normally; no automatic destructive rollback. An interrupted update can leave the Git-directory `starlight-update.lock`; after verifying that all Starlight and update processes have stopped, remove that lock file manually before retrying. No user data or API keys are uploaded by the updater.

Synthetic local-remote and browser tests cover the supported flow; real Windows and Termux restart acceptance remains pending.

Before an in-app fast-forward, the updater now checks the exact target in a temporary detached Git worktree: syntax of tracked JS modules under lib/public/scripts and server.js, dependency installation when needed (npm ci for an accepted lockfile), then a short isolated server startup on a dynamically assigned port with temporary data and no supervisor. Failures leave the current checkout unchanged. This is a startup smoke check, not a full functional test; it needs temporary disk space. The BAT manual update path still uses git pull --ff-only and does not run this gate.

## Development branch rename

On 25 December 2026, `experiment/silly-streaming` became `dev`. The earlier development branches are preserved as `archive/dev-first-light-0.0.2` and `archive/dev-eternal-memory-evidence-hardening`. The default `main` branch is unchanged by the rename.

For an existing development checkout, save drafts, stop the server/launcher and run these commands **from the existing Silver Grimoire folder**. Check that the current branch is `experiment/silly-streaming`. If a local `dev` branch already exists or there are local commits/changes, stop and inspect them rather than force-renaming or resetting.

```sh
git status
git remote set-branches origin '*'
git fetch --prune origin
git branch -m experiment/silly-streaming dev
git branch --set-upstream-to=origin/dev dev
git status
```

This changes Git tracking for the existing checkout, not its library, settings, API keys or saved chats. Fetching all branches also works for a prior single-branch clone; pruning removes obsolete remote-tracking names, not local commits. The commands do not update the checked-out files; start the launcher and use Starlight Updater normally to apply the verified fast-forward. Installations on `main` need no change.
