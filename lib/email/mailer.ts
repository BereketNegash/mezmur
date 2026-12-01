import "server-only";

/**
 * Outgoing email behind one interface (Spec §3: Resend behind an interface).
 *  - Resend when RESEND_API_KEY and EMAIL_FROM are set (production).
 *  - The local Mailpit inbox in development (MAILPIT_URL), so invites can be tested.
 *  - Otherwise "not configured": callers show the link so it can be sent by hand.
 */
export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type SendResult =
  { sent: true; provider: string } | { sent: false; reason: "not_configured" | "failed" };

export interface Mailer {
  readonly name: string;
  send(email: Email): Promise<SendResult>;
}

class ResendMailer implements Mailer {
  readonly name = "resend";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(email: Email): Promise<SendResult> {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: this.from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
        }),
      });
      return res.ok ? { sent: true, provider: this.name } : { sent: false, reason: "failed" };
    } catch {
      return { sent: false, reason: "failed" };
    }
  }
}

class MailpitMailer implements Mailer {
  readonly name = "mailpit";
  constructor(private readonly url: string) {}

  async send(email: Email): Promise<SendResult> {
    try {
      const res = await fetch(`${this.url.replace(/\/$/, "")}/api/v1/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: "noreply@mezmur.local", Name: "Mezmur" },
          To: [{ Email: email.to }],
          Subject: email.subject,
          HTML: email.html,
          Text: email.text,
        }),
      });
      return res.ok ? { sent: true, provider: this.name } : { sent: false, reason: "failed" };
    } catch {
      return { sent: false, reason: "failed" };
    }
  }
}

export function getMailer(): Mailer | null {
  const { RESEND_API_KEY, EMAIL_FROM, MAILPIT_URL, NODE_ENV } = process.env;
  if (RESEND_API_KEY && EMAIL_FROM) return new ResendMailer(RESEND_API_KEY, EMAIL_FROM);
  if (MAILPIT_URL && NODE_ENV !== "production") return new MailpitMailer(MAILPIT_URL);
  return null;
}

export async function sendEmail(email: Email): Promise<SendResult> {
  const mailer = getMailer();
  return mailer ? mailer.send(email) : { sent: false, reason: "not_configured" };
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Bilingual invite email (Amharic first). */
export function inviteEmail({
  church,
  inviter,
  link,
}: {
  church: string;
  inviter: string;
  link: string;
}): Omit<Email, "to"> {
  const c = escapeHtml(church);
  const i = escapeHtml(inviter);
  return {
    subject: `${church} — የመዝሙር ግብዣ / Invitation to Mezmur`,
    text: `${inviter} ወደ ${church} በመዝሙር ጋብዘዎታል። ለመቀላቀል ይህን ማስፈንጠሪያ ይክፈቱ፦ ${link}\n\n${inviter} invited you to join ${church} on Mezmur. Open this link to accept: ${link}\n\nThe link expires in 7 days.`,
    html: `<div style="font-family:'Noto Sans Ethiopic',Nyala,Arial,sans-serif;line-height:1.7;color:#1b2030">
<h2>${i} ወደ ${c} ጋብዘዎታል</h2><p>ለመቀላቀል ከታች ያለውን ማስፈንጠሪያ ይጫኑ።</p>
<h2 lang="en">${i} invited you to join ${c}</h2><p lang="en">Use the button below to accept. The link expires in 7 days.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#5b5bd6;color:#fff;border-radius:8px;text-decoration:none">ተቀበል / Accept invitation</a></p>
<p style="color:#6b7280;font-size:13px">ይህን ያልጠበቁ ከሆነ ችላ ይበሉ። If you weren't expecting this, you can ignore it.</p></div>`,
  };
}
