import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';

/**
 * Live meetings get their LiveKit tokens from the brigether-tokens Worker,
 * which enforces the waiting room. This API only computes the host key so the
 * signed-in owner can join as host.
 */
@Injectable()
export class LivekitService {
  private readonly log = new Logger(LivekitService.name);
  private secret = process.env.LIVEKIT_API_SECRET ?? 'secret';

  constructor() {
    if (!process.env.LIVEKIT_API_SECRET) {
      this.log.warn('LIVEKIT_API_SECRET not set - host keys will not match the token Worker');
    }
  }

  /** Same as the Worker: base64url(HMAC-SHA256(LIVEKIT_API_SECRET, "host:" + CODE)). */
  hostKey(code: string): string {
    return createHmac('sha256', this.secret).update('host:' + code.toUpperCase()).digest('base64url');
  }
}
