import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import { AccessToken } from 'livekit-server-sdk';

@Injectable()
export class LivekitService {
  private readonly log = new Logger(LivekitService.name);
  private key = process.env.LIVEKIT_API_KEY ?? 'devkey';
  private secret = process.env.LIVEKIT_API_SECRET ?? 'secret';

  constructor() {
    if (!process.env.LIVEKIT_API_SECRET) {
      this.log.warn('LIVEKIT_API_SECRET not set - host keys will not match the token Worker');
    }
  }

  async tokenFor(roomName: string, identity: string, name: string) {
    const at = new AccessToken(this.key, this.secret, { identity, name, ttl: '4h' });
    at.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true });
    return await at.toJwt();
  }

  /**
   * Same host key the brigether-tokens Worker computes:
   * base64url(HMAC-SHA256(LIVEKIT_API_SECRET, "host:" + CODE)).
   * Only works if this secret matches the Worker's LIVEKIT_API_SECRET.
   */
  hostKey(code: string): string {
    return createHmac('sha256', this.secret).update('host:' + code.toUpperCase()).digest('base64url');
  }
}
