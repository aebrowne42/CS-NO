# Playing CS NO with other people

## Now: on the same network (LAN)

1. Double-click **Start LAN Game** in the game's folder. A black window opens (keep it open) and so does your browser.
2. Click Play. You are in the lobby.
3. The lobby shows an address such as `http://192.168.1.71:8123`. Friends on the same Wi-Fi type it into Chrome or Edge.
   They do not need to install anything.
4. The first one in is the **host**: they pick the bots and the goal, then press START.

Good to know:

- The host's game runs the bots and the score. Keep the host's window visible: a minimised or hidden window stops them.
- If the host leaves, the match ends and everyone goes back to the lobby.
- You can also host from inside Spritez: start the server, open the `menu` scene, press Play, and set Opponents to Multiplayer.
- To try it alone, open two browser windows side by side at `http://localhost:8123`.
- A friend cannot connect? Check that they are on the same network (not guest Wi-Fi), and that Windows is allowed to
  let "Node.js" through the firewall on private networks.
- The first visit downloads about 45 MB (pictures, models, the engine), which takes a few seconds on Wi-Fi. After that a friend's
  browser keeps them and only fetches what changed.
- Friends need a computer with a graphics card or a fairly recent laptop. The game lowers its own graphics when it has to.
- After you change the game, friends only need to reload the page. Restart the server only if `server.mjs` changed.

## Later: over the internet

The game is ready for this. The page connects back to wherever it was loaded from, so no code has to change.
You only need to put the server somewhere friends can reach. Two ways:

### A. A quick evening with friends (free, no account)

A "tunnel" gives your own computer a temporary public address.

1. Once: open a terminal and run `winget install Cloudflare.cloudflared`, then open a new terminal.
2. Double-click **Start LAN Game**.
3. In the terminal run `cloudflared tunnel --url http://localhost:8123`
4. It prints an address like `https://some-random-words.trycloudflare.com`. Send friends that address with a room name
   behind it, for example `https://some-random-words.trycloudflare.com/?room=pizza`. Open the same address yourself.
5. Close both windows when you are done. The address is different every time.

The first visit downloads about 45 MB from your computer, so with a slow upload speed it can take a minute or two per friend.

While it runs, anyone with the address can open the game. The server only hands out the game's own files.

### B. Always online (a web host)

This example uses Render, which has a free plan. Any host that runs Node.js and allows WebSockets works.

1. In Spritez, press **Export**. This makes `export/CS-NO.html`.
2. Copy that file into the `multiplayer` folder and rename it to `game.html`.
3. Make a free account on https://github.com. The game is about 60 MB, and GitHub's website only takes files up to 25 MB,
   so use their free program GitHub Desktop (https://desktop.github.com):
   - File > New repository, name it for example `cs-no-online`.
   - Repository > Show in Explorer opens its folder. Copy these three files into it: `server.mjs`, `package.json` and `game.html`.
   - Type a short note at the bottom left, press **Commit to main**, then **Publish repository**.
4. Make an account on https://render.com, choose New > Web Service, and pick that repository. Settings:
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/healthz`
   - Instance type: Free
   - Leave the port alone. The server uses the one Render gives it.
5. Render gives you an address like `https://cs-no.onrender.com`. Play with friends in your own room:
   `https://cs-no.onrender.com/?room=pizza`
6. After changing the game: export again, replace `game.html` in that folder, press **Commit to main** and **Push origin** in
   GitHub Desktop, and Render updates itself.

The free plan goes to sleep after 15 minutes without players, and then takes about a minute to wake up.
Pick a region near you and your friends: distance is what causes lag.

## Before letting strangers in

This is made for friends. Still missing for a public game:

- **Cheating.** Each player's game reports its own position and hits, and the server believes it. That keeps the game
  fast and forgiving, but a cheater could abuse it. The fix is to let the server check or run the match.
- **Room list and passwords.** The room name in the address is the only lock.
- **Typed names and chat.** Names come from a fixed list on purpose, so there is nothing to moderate.
- **Lag.** Hits count on the shooter's screen, which is fair up to roughly 150 ms. Over long distances you will
  sometimes be hit just after ducking behind a wall.

You can ask Claude: "Read multiplayer/ONLINE.md and help me with option B".

## For Claude: how it works

- `server.mjs`: serves the game and relays JSON messages inside a room (8 players, 200 messages per second each). It stamps
  `from` on every message. With Spritez on the computer it serves the live game folder, otherwise `game.html` beside it.
- `scripts/net.js`: the connection, players, lobby and host. Shared by import, and survives scene changes.
- `scripts/online.js`: in the arena. Sends positions 20 times a second and handles shots, hits, kills, the pickup and late joiners.
- `scripts/remote.js` with `prefabs/Remote.prefab.json`: anyone run by another computer.
- Every fighter has a `key` (p1, b0). Only the game that owns a fighter changes its health. The host owns the bots, the score
  (`match.js`) and the pickup. Shots with strength 0 are only for show.
- Loose crates are removed in multiplayer because their physics would differ on every computer.
