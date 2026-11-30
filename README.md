# Disrupt OS

Disrupt OS is a browser-native desktop environment with movable windows, isolated virtual workspaces, a sandboxed terminal, and live collaboration for notes and chat.

![Disrupt OS desktop](screenshots/shot-desktop-clean.png)
![Disrupt OS desktop](screenshots/shot-desktop.png)

## Features

- Desktop shell with a dock, menu bar, app windows, window snapping, and Mission Control.
- First-run local account setup, with a Guest option that skips to the lock screen.
- Virtual filesystems kept separate by workspace and saved in the browser.
- Bash-like terminal with commands, pipes, redirection, aliases, and a virtual filesystem. Commands do not access your host filesystem.
- Shared notes and chat powered by Yjs, with browser-local collaboration and an optional WebSocket server.
- Appearance, wallpaper, dock, accessibility, and terminal settings.

## Run locally

You’ll need Node.js and npm.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The development command starts the Vite app and the collaboration server on port `1234`.

To run only the web app, use `npm run dev:web`. Collaboration will use browser-local broadcast when no WebSocket server is available. To run the collaboration server by itself, use `npm run server`.

## Collaboration on a local network

The collaboration server listens on `127.0.0.1` by default. To let other devices on your network connect, bind it to all interfaces:

```sh
COLLAB_HOST=0.0.0.0 npm run dev
```

Then open the app from another device using the development machine’s LAN address, and share the invite link from Settings → Collaboration or the Chat app. The link identifies the room; anyone with the link can join it. Keep invite links private when the room contains information you don’t want to share.

You can change the collaboration port with `COLLAB_PORT`:

```sh
COLLAB_HOST=0.0.0.0 COLLAB_PORT=1234 npm run dev
```

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite and the collaboration server. |
| `npm run dev:web` | Start Vite without the collaboration server. |
| `npm run server` | Start the collaboration server. |
| `npm run typecheck` | Run the TypeScript checker. |
| `npm run build` | Typecheck and create a production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |

## Try it out

Open Terminal and try:

```sh
help
neofetch
ls -la
tree
```

Use **Settings → Collaboration** to copy an invite link. Open that link in another browser session to see shared notes, chat, and presence update live.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘/Ctrl + K` | Open Spotlight |
| `⌘/Ctrl + \`` | Open Terminal |
| `⌘/Ctrl + ,` | Open Settings |
| `⌘/Ctrl + W` | Close the active window |
| `⌘/Ctrl + M` | Minimize the active window |
| `F3` or `Ctrl + ↑` | Open Mission Control |
| `Ctrl + ← / →` | Switch workspaces |
| `Ctrl + 1–4` | Open a workspace directly |
| `Ctrl + Alt + Arrow` | Snap or maximize the active window |
| `⌘/Ctrl + Alt + Q` | Lock the session |

## Project layout

```text
src/
  apps/        Desktop applications
  components/  Desktop shell and window components
  system/      State, virtual filesystem, collaboration, and shell runtime
  styles/      Design tokens and app-specific stylesheets
server/        Yjs WebSocket collaboration server
```

## About

Disrupt OS is a simulated desktop environment. Files and terminal commands operate inside browser-backed virtual workspaces; they do not read or modify files on your computer.

Created by [Florastein](https://github.com/Florastein).
