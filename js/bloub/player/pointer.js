import { VIEW_EXTENT } from "../constants.js";
/** Scales pointer offsets from the center to ±SENSITIVITY / 2 at the canvas edges. */
const SENSITIVITY = 1.7;
/** Keep gaze offsets within the same range as a pointer resting on the canvas edge. */
function clampGaze(offset) {
    return Math.max(-0.5, Math.min(0.5, offset));
}
/** Read layout once for gaze and contact, which use different coordinate scales. */
function trackPointer(canvas) {
    let tracking;
    let contactEnabled = false;
    let gaze = null;
    let position = null;
    let tap = null;
    function updatePosition(event) {
        const x = event.clientX;
        const y = event.clientY;
        const touch = event.pointerType === "touch";
        if (!contactEnabled || !event.isPrimary) {
            return;
        }
        const pressed = (event.buttons & 1) !== 0;
        position = touch && !pressed ? null : { x, y, pressed };
        // Keep short clicks between animation frames.
        if (event.type === "pointerdown") {
            tap = position;
        }
    }
    /** ValdezData patch: follow the cursor across the whole page, not only over the canvas. */
    function onGazeMove(event) {
        if (event.pointerType !== "touch") {
            gaze = { x: event.clientX, y: event.clientY };
        }
    }
    /** Clear gaze when the cursor leaves the window (pointerout with no related target). */
    function onGazeLeave(event) {
        if (!event.relatedTarget) {
            gaze = null;
        }
    }
    function onWindowBlur() {
        gaze = null;
    }
    function onLeave(event) {
        if (event.isPrimary) {
            position = null;
            if (event.type === "pointercancel") {
                tap = null;
            }
        }
    }
    function start(contact) {
        contactEnabled = contact;
        if (!contact) {
            position = null;
            tap = null;
        }
        if (tracking) {
            return;
        }
        tracking = new AbortController();
        const { signal } = tracking;
        const win = canvas.ownerDocument.defaultView;
        // Page-wide gaze listeners live on the window/document so the eyes track
        // even when the pointer is nowhere near the small canvas.
        win.addEventListener("pointermove", onGazeMove, { signal });
        canvas.ownerDocument.addEventListener("pointerout", onGazeLeave, { signal });
        win.addEventListener("blur", onWindowBlur, { signal });
        // Contact remains canvas-local: the pointer has to press on the avatar.
        for (const event of ["pointermove", "pointerdown", "pointerup"]) {
            canvas.addEventListener(event, updatePosition, { signal });
        }
        canvas.addEventListener("pointerleave", onLeave, { signal });
        canvas.addEventListener("pointercancel", onLeave, { signal });
    }
    function stop() {
        tracking?.abort();
        tracking = undefined;
        position = null;
        tap = null;
        gaze = null;
    }
    function read(follow) {
        const target = follow ? gaze : null;
        const point = position?.pressed ? position : (tap ?? position);
        tap = null;
        if (!target && !point) {
            return null;
        }
        const { left, top, right, bottom, width, height } = canvas.getBoundingClientRect();
        function inside({ x, y }) {
            return x >= left && x < right && y >= top && y < bottom;
        }
        const scale = VIEW_EXTENT / Math.min(width, height);
        return {
            // Map the offset from the canvas center and clamp at the canvas edges
            // so a pointer across the page still yields a bounded gaze direction.
            gaze: target
                ? {
                    x: clampGaze((target.x - (left + width / 2)) / width) * SENSITIVITY,
                    y: clampGaze((target.y - (top + height / 2)) / height) * SENSITIVITY,
                }
                : null,
            contact: point && inside(point)
                ? {
                    x: (point.x - left - width / 2) * scale,
                    y: (point.y - top - height / 2) * scale,
                    pressed: point.pressed,
                }
                : null,
        };
    }
    return { start, stop, read };
}
export { trackPointer };
