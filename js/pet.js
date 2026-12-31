/**
 * ValdezData `> o_o` prompt pet.
 *
 * This is the required fallback and the brand's text face. It renders before
 * Bloub (the markup is already in the HTML) and keeps its own reactions while
 * active: three quick blinks at load, then one blink every 1.5 s, and a click
 * that cycles happy -> surprised -> wink for 1.4 s. Reduced motion disables
 * blinking, but clicks still change the face.
 */

// Timing constants for the prompt pet's blink rhythm and reaction holds.
const LOAD_BLINKS = 3;
const LOAD_BLINK_GAP_MS = 550;
const BLINK_PERIOD_MS = 1500;
const BLINK_HOLD_MS = 120;
const REACTION_HOLD_MS = 1400;
// Click reactions cycle in this order; no other faces or commands are allowed.
const REACTIONS = ["happy", "surprised", "wink"];

/**
 * Wire prompt-pet behavior to a `[data-vd-pet]` button.
 * Returns handles for the host (bloub-pet.js) to pause/resume the face while
 * Bloub is mounted.
 *
 * @param {HTMLButtonElement} button
 */
export function createPromptPet(button) {
  if (!(button instanceof HTMLButtonElement)) {
    throw new TypeError("createPromptPet expects a button element");
  }

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  // `active` is false while Bloub owns the face; timers pause and clicks ignore.
  let active = true;
  let reactionIndex = 0;
  let reactionTimer = 0;
  let blinkResetTimer = 0;
  let blinkInterval = 0;
  let loadTimers = [];

  /** Set the face via `data-face`; CSS maps each state to its glyphs. */
  function setFace(face) {
    button.dataset.face = face;
  }

  /** Stop every blink/reaction timer so fallback state never lingers. */
  function clearTimers() {
    for (const timer of loadTimers) {
      clearTimeout(timer);
    }
    loadTimers = [];
    clearTimeout(reactionTimer);
    reactionTimer = 0;
    clearTimeout(blinkResetTimer);
    blinkResetTimer = 0;
    clearInterval(blinkInterval);
    blinkInterval = 0;
  }

  /** One blink (closed for 120 ms), skipped if a click reaction is showing. */
  function blink() {
    if (!active || motionQuery.matches || button.dataset.face !== "idle") {
      return;
    }
    setFace("blink");
    blinkResetTimer = setTimeout(() => {
      // Only close a blink that is still showing; never clobber a reaction.
      if (button.dataset.face === "blink") {
        setFace("idle");
      }
    }, BLINK_HOLD_MS);
  }

  /** Restart the blink sequence from a clean idle face. */
  function startBlinking() {
    clearTimers();
    setFace("idle");
    if (!active || motionQuery.matches) {
      // Reduced motion: no blinking, but the click reactions still work.
      return;
    }
    // Three quick blinks at load, 550 ms apart.
    for (let i = 1; i <= LOAD_BLINKS; i += 1) {
      loadTimers.push(setTimeout(blink, i * LOAD_BLINK_GAP_MS));
    }
    // After the quick sequence ends, start the steady 1.5 s rhythm (first
    // steady blink lands another 1.5 s later, not on top of the load blinks).
    loadTimers.push(setTimeout(() => {
      if (!active || motionQuery.matches) {
        return;
      }
      blinkInterval = setInterval(blink, BLINK_PERIOD_MS);
    }, LOAD_BLINKS * LOAD_BLINK_GAP_MS));
  }

  /** Click reaction: happy -> surprised -> wink, held for 1.4 s. */
  function react() {
    if (!active) {
      return;
    }
    setFace(REACTIONS[reactionIndex % REACTIONS.length]);
    reactionIndex += 1;
    clearTimeout(reactionTimer);
    reactionTimer = setTimeout(() => {
      if (active) {
        setFace("idle");
      }
    }, REACTION_HOLD_MS);
  }

  /** Keep blinking in sync with live prefers-reduced-motion changes. */
  function onMotionChange() {
    if (active) {
      startBlinking();
    }
  }

  button.addEventListener("click", react);
  motionQuery.addEventListener("change", onMotionChange);
  startBlinking();

  return {
    /**
     * Pause the prompt (Bloub ready) or resume it (fallback restored).
     * Resuming restarts the load blink sequence from a clean idle face.
     */
    setActive(next) {
      active = Boolean(next);
      if (active) {
        startBlinking();
      } else {
        clearTimers();
        setFace("idle");
      }
    },
    /** Remove listeners and timers when the host page is torn down. */
    destroy() {
      active = false;
      clearTimers();
      button.removeEventListener("click", react);
      motionQuery.removeEventListener("change", onMotionChange);
    },
  };
}
