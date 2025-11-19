import { IsInt, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ProcessRequestDto {
  @ApiProperty({
    description:
      'Process ID to execute (1-3). All previous processes will be executed first.',
    example: 3,
    minimum: 1,
    maximum: 3,
  })
  @IsInt()
  @Min(1)
  @Max(3)
  processId: number;
}
