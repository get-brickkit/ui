export function stepServices(root: HTMLElement, event: KeyboardEvent): void {
  const { key, altKey, ctrlKey, metaKey, shiftKey, target } = event;
  if (altKey || ctrlKey || metaKey || shiftKey || event.defaultPrevented) {
    return;
  }
  const all = [...root.querySelectorAll<HTMLElement>("[data-service]")];
  if (key === "Escape") {
    const open = all.find(
      (each) => each.getAttribute("aria-expanded") === "true",
    );
    if (!open) return;
    event.preventDefault();
    open.click();
    open.focus();
    return;
  }
  const by = { ArrowDown: 1, ArrowUp: -1 }[key];
  const at = all.indexOf(target as HTMLElement);
  const to = by === undefined || at < 0 ? undefined : all[at + by];
  if (!to) return;
  event.preventDefault();
  to.focus();
}
export function walkServices(root: HTMLElement): () => void {
  const listen = (event: KeyboardEvent) => stepServices(root, event);
  root.addEventListener("keydown", listen);
  return () => root.removeEventListener("keydown", listen);
}
