/** Reads auth emails from the local Supabase Mailpit inbox. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

interface MailpitSummary {
  ID: string;
  Subject: string;
}

export async function waitForEmailLink(
  to: string,
  pattern: RegExp,
  { timeoutMs = 20_000 }: { timeoutMs?: number } = {},
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=5`,
    );
    if (search.ok) {
      const { messages } = (await search.json()) as { messages: MailpitSummary[] };
      for (const message of messages) {
        const res = await fetch(`${MAILPIT_URL}/api/v1/message/${message.ID}`);
        const body = (await res.json()) as { HTML: string; Text: string };
        const match = `${body.HTML}\n${body.Text}`.match(pattern);
        if (match) return match[0].replaceAll("&amp;", "&");
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email matching ${pattern} arrived for ${to}`);
}
