import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Global so AuthService and MeetingsService can inject PrismaService
// without each module importing PrismaModule.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
