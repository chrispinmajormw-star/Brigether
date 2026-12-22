import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { LivekitService } from './livekit.service';
import { NotificationsService } from './notifications.service';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';
import { RecapService } from './recap.service';

@Module({
  imports: [AuthModule],
  controllers: [MeetingsController, NotesController],
  providers: [MeetingsService, LivekitService, NotificationsService, NotesService, RecapService],
  exports: [MeetingsService],
})
export class MeetingsModule {}
