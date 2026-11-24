/**
 * Enhances the native `<details>` language disclosure: closes on Escape
 * (returning focus to the trigger), on an outside press and when focus leaves.
 * `peer` is the communities menu, so only one header menu stays open.
 *
 * Returns a cleanup function, so re-running on `astro:page-load` never stacks
 * handlers.
 */
export function initLanguageSelector(details: HTMLDetailsElement, peer?: HTMLElement | null): () => void {
  const summary = details.querySelector("summary");
  if (!summary) return () => {};

  const close = () => {
    details.open = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !details.open) return;
    event.preventDefault();
    close();
    summary.focus();
  };
  const onPointerDown = (event: PointerEvent) => {
    if (details.open && event.target instanceof Node && !details.contains(event.target)) close();
  };
  const onFocusOut = (event: FocusEvent) => {
    if (event.relatedTarget instanceof Node && !details.contains(event.relatedTarget)) close();
  };
  const onToggle = () => {
    if (!details.open) return;
    // The communities menu stays open while it holds focus.
    const active = document.activeElement;
    if (active instanceof HTMLElement && peer?.contains(active)) active.blur();
  };

  details.addEventListener("keydown", onKeyDown);
  details.addEventListener("focusout", onFocusOut);
  details.addEventListener("toggle", onToggle);
  document.addEventListener("pointerdown", onPointerDown);
  peer?.addEventListener("mouseenter", close);
  peer?.addEventListener("focusin", close);

  return () => {
    details.removeEventListener("keydown", onKeyDown);
    details.removeEventListener("focusout", onFocusOut);
    details.removeEventListener("toggle", onToggle);
    document.removeEventListener("pointerdown", onPointerDown);
    peer?.removeEventListener("mouseenter", close);
    peer?.removeEventListener("focusin", close);
  };
}
