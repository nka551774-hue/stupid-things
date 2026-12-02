# Rug Dodge 🪙 (v2)

A one-thumb arcade dodger for [play.fun](https://play.fun): dodge the rugs,
stack SOL, don't get rekt.

v2 was rebuilt from scratch through the DeepSeek → GPT → DeepSeek pipeline:
DeepSeek wrote the build plan, GPT wrote all the game code, and the code was
reviewed, fixed and re-verified before this deploy. Same game, fresh code.

## Play

- **Move:** ← / → (or A / D), or tap the left / right half of the screen to
  switch lanes. Three lanes, one thumb.
- **Dodge:** red rugs, bearish red candles, and void holes. You have 3 hearts.
- **Collect:** SOL coins (+10 × combo, up to 5x), 💎 Diamond Hands (shield —
  absorbs one hit), 🌙 Moon (2x points for 8s).
- **Score:** survival time + coins. Best score is saved locally.
- A round lasts 1–3 minutes. Speed and density ramp up as you survive.

## Tech

- Phaser 3 (CDN primary, vendored `phaser.min.js` fallback, no build step), all art procedural
  (no image files), all music/SFX synthesized with raw WebAudio (no audio
  files). Single self-contained static site: `index.html` + `game.js` +
  `phaser.min.js`.
- Play.fun JS SDK integrated per the
  [AI Integration Guide](https://docs.play.fun/integrations/ai-integration-guide.md):
  `OpenGameSDK` → `init({ gameId })` → `addPoints(n)` → `endGame()`.
  Every SDK call is guarded: if the SDK fails to load or init fails, the
  game still plays fully offline with local scoring.

## Play.fun setup (do this after creating the game on play.fun)

1. On play.fun, **Create Game** and note the **Game ID** and **API key**.
2. In `index.html`, replace `YOUR_API_KEY` in the
   `<meta name="x-ogp-key">` tag.
3. In `game.js`, replace `YOUR_GAME_ID` in `GAME_CONFIG` (same API key value).
4. Redeploy. The points widget and `endGame()` login modal then work live.
5. To publish: claim ownership with the meta tag play.fun gives you, then
   optionally launch a playcoin (costs ~0.07 SOL, paid from your own wallet).

## Local dev / QA

```bash
python3 -m http.server 8902   # then open http://127.0.0.1:8902/
node qa.js http://127.0.0.1:8902/index.html   # headless Playwright checks
```

`qa.js` needs `playwright-core` and a Chromium build; screenshots land in
`screenshots/`. `window.RUGDODGE` exposes a small debug handle
(`state()`, `score()`, `start()`, `move(d)`, `kill()`, `ogpReady()`).
