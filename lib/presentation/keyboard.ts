/**
 * Live keyboard controls (Spec §9.5). Pure mapping from a key event to a command; the
 * studio ignores shortcuts while the user is typing in a field.
 */
export type KeyCommand =
  | { type: "next" }
  | { type: "prev" }
  | { type: "first" }
  | { type: "last" }
  | { type: "digit"; digit: number }
  | { type: "enter" }
  | { type: "black" }
  | { type: "clear" }
  | { type: "logo" }
  | { type: "escape" };

interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const TYPING_ROLES = new Set([
  "textbox",
  "combobox",
  "searchbox",
  "spinbutton",
  "listbox",
  "option",
  "menuitem",
  "menuitemradio",
]);

/** True when key presses belong to a form field (shortcuts must not fire). */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (target.tagName && TYPING_TAGS.has(target.tagName.toUpperCase())) return true;
  const role = target.getAttribute?.("role");
  return Boolean(role && TYPING_ROLES.has(role));
}

export function commandForKey(event: KeyLike, target?: TargetLike | null): KeyCommand | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTypingTarget(target)) return null;
  switch (event.key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
    case " ":
    case "Spacebar":
      return { type: "next" };
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
      return { type: "prev" };
    case "Home":
      return { type: "first" };
    case "End":
      return { type: "last" };
    case "Enter":
      return { type: "enter" };
    case "Escape":
      return { type: "escape" };
    case "b":
    case "B":
    case ".": // many presentation clickers send "." for black screen
      return { type: "black" };
    case "c":
    case "C":
      return { type: "clear" };
    case "l":
    case "L":
      return { type: "logo" };
    default:
      if (/^[0-9]$/.test(event.key)) return { type: "digit", digit: Number(event.key) };
      return null;
  }
}
