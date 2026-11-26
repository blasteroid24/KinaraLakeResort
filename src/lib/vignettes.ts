/**
 * Registry linking the Experience cards' vignette slots (DOM) to the scissored mini-scenes
 * rendered into the single WebGL canvas. Hover is written here by the DOM and eased in 3D.
 */
export const vignetteEls = new Map<string, HTMLElement>();
export const vignetteHover = new Map<string, boolean>();

export const registerVignette = (id: string) => (el: HTMLElement | null) => {
  if (el) vignetteEls.set(id, el);
  else vignetteEls.delete(id);
};
