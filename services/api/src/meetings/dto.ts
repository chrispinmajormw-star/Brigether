import {
  ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsISO8601, IsOptional, IsString, MaxLength, MinLength, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateMeetingDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsISO8601()
  scheduledStart?: string;

  @IsOptional()
  @IsISO8601()
  scheduledEnd?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  recordingEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  lowBandwidthDefault?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  invitees?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(150, { each: true })
  agenda?: string[];

  @IsOptional()
  @IsIn(['weekly', 'biweekly', 'monthly'])
  recurrence?: 'weekly' | 'biweekly' | 'monthly';
}

export class RsvpDto {
  @IsIn(['going', 'declined'])
  response!: 'going' | 'declined';
}

export class NoteDto {
  @IsString()
  @MaxLength(20000)
  content!: string;
}

export class PresentDto {
  @IsString() @MaxLength(40) identity!: string;
  @IsString() @MaxLength(60) name!: string;
  @IsOptional() @IsBoolean() host?: boolean;
}

export class AttendanceDto {
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => PresentDto)
  present!: PresentDto[];
}

export class AgendaItemDto {
  @IsString() @MaxLength(40) id!: string;
  @IsString() @MaxLength(150) text!: string;
  @IsBoolean() done!: boolean;
  @IsOptional() @IsString() @MaxLength(60) by?: string;
}

export class AgendaDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AgendaItemDto)
  items!: AgendaItemDto[];
}

export class SuggestAgendaDto {
  @IsString() @MinLength(1) @MaxLength(150) text!: string;
}

/** Poll results and Q&A the host's browser saves for the after-meeting summary. Cleaned up by the service. */
export class RecapDto {
  @IsOptional() @IsArray() @ArrayMaxSize(5) polls?: any[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) questions?: any[];
}
