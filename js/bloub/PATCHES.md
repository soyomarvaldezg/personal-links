# Bloub vendoring notes

Source: `@meowsora/bloub-core` 3.0.1 (MIT, see `LICENSE`).
Vendored files are the package's `dist/` JavaScript modules (type declarations
removed) so the static site can import the player without a bundler.

## Local patch: `player/pointer.js`

Stock Bloub only tracks the pointer while it is over the avatar's canvas. The
ValdezData mascot follows the cursor across the whole page, so `pointer.js`
was patched to:

- listen for `pointermove` on the window and publish gaze for the whole page;
- clear gaze when the pointer leaves the window (`pointerout` with no
  `relatedTarget`) or the window blurs;
- map gaze relative to the canvas center and clamp it at the canvas edges
  (`±SENSITIVITY / 2`), preserving the stock mapping for pointers over the
  canvas;
- keep contact tracking canvas-local (`pointermove`/`pointerdown`/`pointerup`)
  and stop clearing gaze on the canvas's `pointerleave`.

Everything else is stock 3.0.1. Re-apply this patch when upgrading the player.
