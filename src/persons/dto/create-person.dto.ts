import { IsString, IsEmail, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePersonDto {
  @ApiProperty({ example: 'Max Mustermann' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'max.mustermann@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

