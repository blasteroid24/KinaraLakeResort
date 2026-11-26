/**
 * Registry linking HTML hotspot elements to their 3D anchor points. The R3F projector writes
 * screen positions straight into these elements each frame, so no React renders happen.
 */
export const hotspotEls = new Map<string, HTMLElement>();

export const registerHotspot = (id: string) => (el: HTMLElement | null) => {
  if (el) hotspotEls.set(id, el);
  else hotspotEls.delete(id);
};
