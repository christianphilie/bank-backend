import { ApiProperty } from '@nestjs/swagger';
import { Transaction } from '../transaction.entity';
import { Person } from '../../persons/person.entity';

export class AccountResponseDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: 'DE89370400440532013000' })
  iban: string;

  @ApiProperty({ example: 5000.0 })
  balance: number;

  @ApiProperty({ example: 12345, nullable: true })
  lastProcessedTransactionId: number | null;

  @ApiProperty({
    type: String,
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  ownerId: string;

  @ApiProperty({ type: Object, required: false })
  owner?: Person;

  @ApiProperty({ type: [Object], required: false })
  transactions?: Transaction[];
}
