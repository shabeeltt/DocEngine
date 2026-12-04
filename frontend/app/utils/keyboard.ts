// true when the key press happened inside a text field, so single key shortcuts should not fire
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

// true when ctrl (windows, linux) or cmd (mac) is held
export function isModifier(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey;
}
