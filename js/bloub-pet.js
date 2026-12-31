/**
 * ValdezData mascot host.
 *
 * Mounts the Bloub matrix avatar on every `[data-vd-bloub-pet]` root, but only
 * as an enhancement: the `> o_o` prompt pet is live first, and Bloub swaps in
 * on its first `ready` status. The prompt returns on reduced motion, missing
 * WebGL 2, import failure, render/material error, or context loss.
 */

import { createPromptPet } from "./pet.js";

// Mount sizes fall back to the brand defaults when data attributes are absent.
const DEFAULT_SIZE = 96;
const DEFAULT_COMPACT_SIZE = 72;
const COMPACT_MEDIA = "(max-width: 700px)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

// Fixed Bloub identity: squircle matrix panel, Fiber LEDs, dark theme always.
const BLOUB_OPTIONS = {
  shape: "squircle",
  material: "matrix",
  color: "#08829C",
  theme: "dark",
  state: "idle",
  follow: true,
  view: "auto",
};

// Hero click cycles one gesture per press; Enter/Space reuse the same button.
const HERO_GESTURES = ["wink", "nod", "tilt"];
// Rare idle gestures alternate between the two, every 14-24 s when visible.
const IDLE_GESTURES = ["peek", "glance"];
const IDLE_GESTURE_MIN_MS = 14000;
const IDLE_GESTURE_MAX_MS = 24000;

/**
 * Read a positive numeric mount size from a data attribute.
 * Invalid or missing values fall back to the brand size.
 *
 * @param {DOMStringMap} dataset
 * @param {string} key
 * @param {number} fallback
 */
function readSize(dataset, key, fallback) {
  const value = Number(dataset[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Mount one mascot root (prompt button + hidden canvas).
 *
 * @param {HTMLElement} root Element with `[data-vd-bloub-pet]`.
 */
function mountRoot(root) {
  const button = root.querySelector("[data-vd-pet]");
  const canvas = root.querySelector(".vd-bloub-pet__canvas");
  if (!button || !canvas) {
    // Without both faces there is nothing safe to mount; leave the markup alone.
    return;
  }

  const desktopSize = readSize(root.dataset, "vdBloubSize", DEFAULT_SIZE);
  const compactSize = readSize(root.dataset, "vdBloubCompactSize", DEFAULT_COMPACT_SIZE);
  const compactQuery = window.matchMedia(COMPACT_MEDIA);
  const motionQuery = window.matchMedia(REDUCED_MOTION);

  // The prompt pet starts working synchronously, before any Bloub import.
  const prompt = createPromptPet(button);

  // `avatar` is the mounted Bloub handle; `mountToken` invalidates stale
  // callbacks from an avatar we already destroyed.
  let avatar = null;
  let mountToken = 0;
  let clickIndex = 0;
  let idleIndex = 0;
  let idleTimer = 0;
  let disposed = false;

  /** CSS-pixel size for the current viewport. */
  function currentSize() {
    return compactQuery.matches ? compactSize : desktopSize;
  }

  /** Stop any scheduled peek/glance gesture. */
  function clearIdleTimer() {
    clearTimeout(idleTimer);
    idleTimer = 0;
  }

  /**
   * Schedule the next rare idle gesture. Hidden tabs skip the gesture;
   * reduced motion and fallback states never schedule one.
   */
  function scheduleIdleGesture(token) {
    clearIdleTimer();
    if (token !== mountToken || !avatar || motionQuery.matches) {
      return;
    }
    const range = IDLE_GESTURE_MAX_MS - IDLE_GESTURE_MIN_MS;
    const delay = IDLE_GESTURE_MIN_MS + Math.random() * range;
    idleTimer = setTimeout(() => {
      idleTimer = 0;
      if (
        token !== mountToken ||
        !avatar ||
        motionQuery.matches ||
        document.hidden ||
        !root.classList.contains("is-bloub")
      ) {
        return;
      }
      const gesture = IDLE_GESTURES[idleIndex % IDLE_GESTURES.length];
      idleIndex += 1;
      avatar.play(gesture);
      scheduleIdleGesture(token);
    }, delay);
  }

  /** Show Bloub and hand clicks/keyboard focus to its gesture cycle. */
  function activate(token) {
    if (token !== mountToken || disposed) {
      return;
    }
    root.classList.add("is-bloub");
    prompt.setActive(false);
    scheduleIdleGesture(token);
  }

  /**
   * Destroy the avatar (if any) and restore the prompt pet. Bumps the token so
   * late status/material callbacks from the destroyed mount are ignored.
   */
  function disposeAvatar(token = mountToken) {
    if (token !== mountToken) {
      return;
    }
    mountToken += 1;
    clearIdleTimer();
    root.classList.remove("is-bloub");
    if (avatar) {
      const current = avatar;
      avatar = null;
      current.destroy();
    }
    if (!disposed) {
      prompt.setActive(true);
    }
  }

  /**
   * Options passed to `mountAvatar` (and again to every `update`, which
   * replaces the whole configuration).
   */
  function avatarOptions(token) {
    return {
      ...BLOUB_OPTIONS,
      size: currentSize(),
      onRenderStatus(status) {
        if (token !== mountToken || disposed) {
          return;
        }
        if (status === "ready") {
          activate(token);
        } else if (status === "lost") {
          // Context loss is recoverable: show the prompt until ready returns.
          root.classList.remove("is-bloub");
          clearIdleTimer();
          prompt.setActive(true);
        } else if (status === "error" || status === "unavailable") {
          disposeAvatar(token);
        }
      },
      onMaterialError() {
        if (token === mountToken) {
          disposeAvatar(token);
        }
      },
    };
  }

  /** Import the player on demand and mount it if the page still wants Bloub. */
  function mountBloub() {
    if (disposed || motionQuery.matches) {
      return;
    }
    const token = (mountToken += 1);
    import("./bloub/player/index.js")
      .then((player) => {
        if (token !== mountToken || disposed || motionQuery.matches) {
          return;
        }
        const handle = player.mountAvatar(canvas, avatarOptions(token));
        // If a status callback tore us down synchronously, release the handle.
        if (token !== mountToken || disposed || motionQuery.matches) {
          handle.destroy();
          return;
        }
        avatar = handle;
      })
      .catch(() => {
        // Import failure or a synchronous mount throw: prompt pet stays live.
        if (token === mountToken) {
          disposeAvatar(token);
        }
      });
  }

  // Click and native Enter/Space activation cycle wink -> nod -> tilt while
  // Bloub owns the face. The prompt's own listener ignores inactive clicks.
  button.addEventListener("click", () => {
    if (!avatar || !root.classList.contains("is-bloub")) {
      return;
    }
    const gesture = HERO_GESTURES[clickIndex % HERO_GESTURES.length];
    clickIndex += 1;
    avatar.play(gesture);
  });

  // `avatar.update` replaces the entire configuration, so rebuild all options.
  compactQuery.addEventListener("change", () => {
    if (avatar && !disposed && !motionQuery.matches) {
      avatar.update(avatarOptions(mountToken));
    }
  });

  // Reduced motion tears Bloub down; restoring motion remounts it. The prompt
  // pet listens to the same query and starts/stops blinking on its own.
  motionQuery.addEventListener("change", () => {
    if (disposed) {
      return;
    }
    if (motionQuery.matches) {
      disposeAvatar(mountToken);
    } else {
      mountBloub();
    }
  });

  if (!motionQuery.matches) {
    mountBloub();
  }
}

// Mount every mascot root on the page (brand rule: at most one per page).
for (const root of document.querySelectorAll("[data-vd-bloub-pet]")) {
  mountRoot(root);
}
