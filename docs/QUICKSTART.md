<p align="center"><img src="assets/silver-astrolabe.svg" width="112" height="112" alt="Silver Grimoire astrolabe"></p>

# ✧ Your first constellation

**Silver Grimoire · Quick start**  
[Русский](QUICKSTART.ru.md) · [Project home](../README.md)

> Development preview. Try it on a separate library first and keep backups. The active preview is on `experiment/silly-streaming`; the default branch may be an older snapshot. These steps do not replace your existing SillyTavern installation.

## 1 · Install and open the Grimoire

You need Git, [Node.js 22 or newer](https://nodejs.org/en/download), npm, and a modern browser.

**Android (Termux):** keep the installation inside Termux's home directory. In a supported Termux installation run:

```sh
pkg update
pkg install git nodejs-lts npm
node --version
npm --version
```

The [official Termux Node.js LTS package](https://github.com/termux/termux-packages/tree/master/packages/nodejs-lts) provides Node.js; check that its major version is at least 22. If you already have a suitable Node.js and npm, you can skip installing them.

**Windows:** install Git and Node.js, then open Command Prompt in the directory where you want to install the app. **Linux:** open a terminal with the same prerequisites.

```sh
git clone --branch experiment/silly-streaming https://github.com/nothingsuspiciousright/Silver-Grimoire.git
cd Silver-Grimoire
npm install --ignore-scripts --no-audit --no-fund
npm start
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787) on the same device and leave the terminal running. On Windows you can also use `Start-Starlight.bat` from the cloned folder once Git and Node.js are installed. To stop the server, press Ctrl+C in its terminal.

## 2 · Choose your guardian

V welcomes you in the Winter Garden, and the Plain Doll in the Hunter's Dream. Choose once on the home page. Change your mind at any time in **Appearance Studio → Хранитель Гримуара (Grimoire guardian)**. Your collected letters and stories stay yours.

A clean install contains an empty Assistant profile and a built-in minimal RP preset. It does not contain preconfigured provider accounts or a sample personal library.

## 3 · Connect a model

Open **Подключения (Connections)**. Give the profile a name, enter the API Base URL supplied by your provider, the model ID, and your own API key. Use **Sync** to discover available models if supported, or enter a known ID manually. Enable the keyless switch only when your server actually accepts keyless requests.

Wait for the profile to report that it is saved and active. There is no built-in paid model subscription. Reading and editing locally work without a model; requests send context to the configured provider and may incur that provider's charges.

## 4 · Import a character and a preset

1. Home → **Персонажи (Characters)** → import (upload icon). Choose a SillyTavern JSON or PNG character card.
2. Orbit menu → **Промпт (Prompt Engine)** → **Импорт пресета SillyTavern** → choose a preset JSON. Confirm the new preset is selected. You can use the built-in minimal preset instead.
3. Optionally add a persona in **Персоны** and lorebooks in **Лорбуки**.
4. Return to Characters, tap the imported character, open their definitions using the definitions button, select **Выбор вступления** if the card has a greeting, and click **Начать историю**. Or create a blank chat to start your own scene.

If you already have a SillyTavern library, read [Migration Studio](MIGRATION-STUDIO.md) before importing it. Use a copy of your original data.

## 5 · Write your first turn

Enter a message in the composer and press the astrolabe. The same control stops a running generation. When the response is finished, it is saved in the chat. Start with a small test message before using a long context or an expensive provider.

The Orbit menu opens the tools. **Observatory** can inspect assembled context. **Chronicle** is the long-term story memory: begin with the default settings, and use its simplified mode (when appropriate) for a one-button volume and audit workflow. You do not need to tune every memory layer on day one.

## 6 · Keep your world safe

- Make a backup in **Backup Manager** before updating or migrating. See [Updater](UPDATER.md).
- If there is an interrupted response, open **Recovery Vault** and inspect the saved fragment before retrying. Some recoveries require manual restoration.
- If the app does not open, check that the terminal is still running and that port 8787 is available.
- If the model cannot answer, check the active connection, model ID, provider response and key. Never publish an API key or your private chat export.

The clean preview installation and first-response workflow were verified on Linux with desktop and mobile Chromium and a local test provider, with no paid requests. This is not a separate native Windows or Termux test result.

*Every story is a star. Every world, a constellation.*
