import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { LivekitService } from './livekit.service';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [AuthModule],
  controllers: [MeetingsController],
  providers: [MeetingsService, LivekitService, NotificationsService],
  exports: [MeetingsService],
})
export class MeetingsModule {}
