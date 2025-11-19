import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PersonsService } from './persons.service';
import { PersonResponseDto } from './dto/person-response.dto';

@ApiTags('persons')
@Controller('persons')
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @Get()
  @ApiOperation({
    summary: 'Get all persons',
    description:
      'Returns a list of all persons with their accounts, net worth, max loan amount, and friends.',
  })
  @ApiResponse({ status: 200, type: [PersonResponseDto] })
  findAll() {
    return this.personsService.findAll();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a person by ID',
    description:
      'Returns a person with all their accounts, net worth, max loan amount, and friends. The netWorth and maxLoan values are calculated by Process 2 and Process 3 respectively.',
  })
  @ApiResponse({ status: 200, type: PersonResponseDto })
  @ApiResponse({ status: 404, description: 'Person not found' })
  @ApiResponse({ status: 400, description: 'Invalid UUID format' })
  findOne(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    id: string,
  ) {
    return this.personsService.findOne(id);
  }

  @Get(':id/friends')
  @ApiOperation({
    summary: 'Get friends of a person',
    description:
      'Returns all friends of a person. Friendships are bidirectional (if A is friend of B, then B is also friend of A).',
  })
  @ApiResponse({ status: 200, type: [PersonResponseDto] })
  @ApiResponse({ status: 404, description: 'Person not found' })
  @ApiResponse({ status: 400, description: 'Invalid UUID format' })
  getFriends(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    id: string,
  ) {
    return this.personsService.getFriends(id);
  }

  @Get(':id/max-loan')
  @ApiOperation({
    summary: 'Get maximum loan amount for a person',
    description:
      'Returns the maximum amount that a person can borrow from their friends. This value is calculated by Process 3 and stored in the person entity for performance.',
  })
  @ApiResponse({
    status: 200,
    description: 'Maximum loan amount',
    schema: {
      type: 'object',
      properties: {
        maxLoan: {
          type: 'number',
          example: 10000.0,
          description: 'Maximum amount the person can borrow from friends',
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Person not found' })
  @ApiResponse({ status: 400, description: 'Invalid UUID format' })
  getMaxLoan(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    id: string,
  ) {
    return this.personsService.getMaxLoan(id);
  }
}
