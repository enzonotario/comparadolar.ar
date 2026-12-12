/**
 * Listeners for tracked outbound links. A link opened with the middle button never fires
 * `click` (browsers send `auxclick` instead), so tracking only `@click` misses every
 * "open in new tab" done that way. `click` covers the primary button and keyboard activation;
 * `auxclick` is tracked only for the middle button (right-click opens the context menu, which
 * is not a visit), so one activation never fires the handler twice.
 */

/** Middle mouse button (`MouseEvent.button`). */
export const MIDDLE_BUTTON = 1;

export function isMiddleClick(event: { button?: number } | null | undefined) {
  return event?.button === MIDDLE_BUTTON;
}

export interface OutboundClickHandlers<E extends { button?: number }> {
  onClick: (event: E) => void;
  onAuxclick: (event: E) => void;
}

/**
 * `onClick` / `onAuxclick` for a tracked link. Works with `v-bind="…"` in templates and as
 * props of `h()`.
 */
export function outboundClickHandlers<
  E extends { button?: number } = MouseEvent,
>(handler: (event: E) => void): OutboundClickHandlers<E> {
  return {
    onClick: (event) => handler(event),
    onAuxclick: (event) => {
      if (isMiddleClick(event)) handler(event);
    },
  };
}
