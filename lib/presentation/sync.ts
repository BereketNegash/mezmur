/**
 * Presenter-side message planning: the smallest set of protocol messages that takes the
 * display from `prev` to `next`. Falls back to a full snapshot when that's simpler.
 */
import type { DisplayState, MessageBody, SlideContent } from "./schema";

const json = (value: unknown) => JSON.stringify(value);

function sameSlide(a: SlideContent | null, b: SlideContent | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.key === b.key &&
    a.secondary === b.secondary &&
    a.lang === b.lang &&
    a.lines.join("\n") === b.lines.join("\n") &&
    json(a.verses ?? null) === json(b.verses ?? null)
  );
}

export function diffDisplayStates(prev: DisplayState | null, next: DisplayState): MessageBody[] {
  if (!prev || prev.logoText !== next.logoText || prev.logoUrl !== next.logoUrl)
    return [{ type: "STATE_SNAPSHOT", state: next }];
  const messages: MessageBody[] = [];
  if (!sameSlide(prev.slide, next.slide))
    messages.push({ type: "SLIDE_CHANGE", slide: next.slide });
  if (prev.black !== next.black) messages.push({ type: "BLACK", on: next.black });
  // SLIDE_CHANGE already lifts clear/logo on the display; only send explicit changes.
  const slideChanged = messages[0]?.type === "SLIDE_CHANGE";
  if (prev.clear !== next.clear && !(slideChanged && !next.clear))
    messages.push({ type: "CLEAR", on: next.clear });
  if (prev.logo !== next.logo && !(slideChanged && !next.logo))
    messages.push({ type: "LOGO", on: next.logo });

  const { background: prevBg, ...prevRest } = prev.theme;
  const { background: nextBg, ...nextRest } = next.theme;
  if (json(prevRest) !== json(nextRest)) messages.push({ type: "THEME_CHANGE", theme: next.theme });
  else if (json(prevBg) !== json(nextBg))
    messages.push({ type: "BACKGROUND_CHANGE", background: nextBg });

  return messages.length > 3 ? [{ type: "STATE_SNAPSHOT", state: next }] : messages;
}
