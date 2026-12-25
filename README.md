# Ray Mirror（極簡光束）

[Open Ray Mirror](https://peterkuo.github.io/ray-mirror/) · [More apps by TaiOne](https://peterkuo.github.io/webApps/)

A quiet architectural optical puzzle for phones, tablets, and desktops. Tap 45° mirrors (`/` or `\`) to guide soft warm light past stone pillars, through glass prism splitters, and into every matching receiver—including dual-color amber and teal stages.

- **Status**: `v001 · Beta`
- **Core features**: Daily 3 deterministic puzzles, Endless progressive mode, guaranteed-solvable procedural matrix generator, single-step Hint, Undo/Reset, deep-link puzzle sharing, and automatic local save that survives refreshes and interruptions.
- **Silent by design**: Zero audio permissions, zero ads, zero login, zero external CDN dependencies.

## How to play

- Tap any **45° mirror** to flip between `/` and `\`.
- **Stone pillars** block beams. **Glass diamond prisms** split incoming rays left and right.
- **Dual-color stages** require amber and teal beams to light their matching receivers.
- Keyboard shortcuts: `Tab` focus mirror, `Enter` / `Space` rotate, `Z` undo, `H` hint, `R` reset, `Esc` close, `?` help, `Ctrl+S` / `⌘S` download offline HTML.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. An installed home-screen app keeps its own copy and updates only via **? → Check for updates and install**. Use **? → Download offline HTML** (or `Ctrl+S` / `⌘S`) to save a fixed standalone HTML snapshot that never updates itself.

- **iPhone / iPad**: Open in Safari → Share → **Add to Home Screen** → Add.
- **Android**: Open in Chrome → menu `⋮` → **Install** or **Add to Home screen**.

## Privacy & analytics

All puzzle progress and language preferences stay in `localStorage` on your device. On the official site (`https://peterkuo.github.io/ray-mirror/`), [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page views under the fixed path `/ray-mirror/` with a fixed title and random cache buster—excluding URL parameters, fragments, puzzle state, and actions. Local previews, offline launches, and downloaded files do not send requests.

## Development

Use Node.js 22.15+ (or 24+) and Git:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/smoke.mjs
node tools/preview.mjs
```

Publish on clean `main` via `../webapp-kit/tools/publish-app.mjs ray-mirror --publish --queue` after authorization.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md) · [Knowledge](docs/KNOWLEDGE.md) · [Rights](docs/RIGHTS.md)
