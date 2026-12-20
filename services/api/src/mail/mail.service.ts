import { Injectable, Logger } from '@nestjs/common';

export interface MailAttachment {
  filename: string;
  /** base64-encoded file content */
  content: string;
  contentType?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: MailAttachment[];
}

/** Sends email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
@Injectable()
export class MailService {
  private readonly log = new Logger(MailService.name);
  private readonly key = process.env.RESEND_API_KEY;
  readonly from = process.env.MAIL_FROM ?? 'Brigether <onboarding@resend.dev>';

  get enabled(): boolean {
    return !!this.key;
  }

  async send(msg: MailMessage): Promise<boolean> {
    if (!this.key) {
      this.log.warn(`RESEND_API_KEY not set - skipped "${msg.subject}" to ${msg.to}`);
      return false;
    }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: this.from,
          to: [msg.to],
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
          attachments: msg.attachments?.map((a) => ({
            filename: a.filename,
            content: a.content,
            ...(a.contentType ? { content_type: a.contentType } : {}),
          })),
        }),
      });
      if (!res.ok) {
        this.log.error(`Resend ${res.status} for ${msg.to}: ${await res.text()}`);
        return false;
      }
      return true;
    } catch (err) {
      this.log.error(`Resend request failed for ${msg.to}: ${(err as Error).message}`);
      return false;
    }
  }
}
