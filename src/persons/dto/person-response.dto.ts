import { ApiProperty } from '@nestjs/swagger';
import { BankAccount } from '../../accounts/bank-account.entity';

export class PersonResponseDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: 'Max Mustermann' })
  name: string;

  @ApiProperty({ example: 'max.mustermann@example.com' })
  email: string;

  @ApiProperty({ example: 50000.0 })
  netWorth: number;

  @ApiProperty({ example: 10000.0 })
  maxLoan: number;

  @ApiProperty({
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174001'],
  })
  friendIds?: string[];

  @ApiProperty({ type: [Object], required: false })
  accounts?: BankAccount[];
}
