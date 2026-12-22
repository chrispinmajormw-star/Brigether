import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class UpdateMeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  displayName!: string;
}

export class DeleteMeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class RoomDto {
  @IsString()
  @Matches(/^[A-Za-z0-9]{4,12}$/, { message: 'Use 4 to 12 letters or numbers, no spaces' })
  code!: string;
}
