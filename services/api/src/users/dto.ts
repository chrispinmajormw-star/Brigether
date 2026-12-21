import { IsString, MaxLength, MinLength } from 'class-validator';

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
