"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var MailService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailService = void 0;
const common_1 = require("@nestjs/common");
/** Sends email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
let MailService = MailService_1 = class MailService {
    constructor() {
        this.log = new common_1.Logger(MailService_1.name);
        this.key = process.env.RESEND_API_KEY;
        this.from = process.env.MAIL_FROM ?? 'Brigether <onboarding@resend.dev>';
    }
    get enabled() {
        return !!this.key;
    }
    async send(msg) {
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
        }
        catch (err) {
            this.log.error(`Resend request failed for ${msg.to}: ${err.message}`);
            return false;
        }
    }
};
exports.MailService = MailService;
exports.MailService = MailService = MailService_1 = __decorate([
    (0, common_1.Injectable)()
], MailService);
