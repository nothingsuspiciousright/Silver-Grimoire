# Original SillyTavern Custom router

Source: https://github.com/SillyTavern/SillyTavern, pinned commit c96a1d0c6a8fccf458591829146f9df4acea4d9f. Original router blob: 22b0f92ecdfc8a72efc04f5cec5c87b78ee70e99. See upstream AGPL license in the submodule. This branch reuses the a-la-silly private worker and request adapter without replacing the main Starlight server.

```sh
git submodule update --init --recursive vendor/sillytavern
npm ci --prefix vendor/sillytavern --omit=dev --ignore-scripts --no-audit --no-fund
node --test test/silly-upstream.test.js test/silver-gateway.test.js
STARLIGHT_GATEWAY=silly-custom npm start
```

Without the environment setting, existing adapters remain active. The original Custom route is explicit, does not retry failures through another path, and retains Starlight response validation. Upstream logs are suppressed and temporary credentials removed on normal cleanup, cancellation or worker failure. An unclean process kill can leave a private temporary directory. The native upstream handlers are not activated because they do not preserve all existing request/response contracts. Pre-router preview is not actual wire capture. See docs/SILVER-FOUNDATION.md.

## Verified installation and update

From the Starlight checkout (including Termux):

```sh
npm install --ignore-scripts --no-audit --no-fund --package-lock=false
npm run gateway:install
npm run gateway:verify
```

The explicit installer checks the tracked pin and source, initializes only `vendor/sillytavern`, installs production dependencies with lifecycle scripts disabled, and verifies the router. It never resets or forces a dirty checkout. The launcher checks the installation when `STARLIGHT_GATEWAY=silly-custom` is explicitly selected. The native route remains available as before. When the upstream pin changes, use the manual fast-forward update and rerun `gateway:install`; the in-app updater does not silently change Git submodules. No Android device test is implied by Linux CI.
