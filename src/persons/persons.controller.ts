import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PersonsService } from './persons.service';
import { PersonResponseDto } from './dto/person-response.dto';

@ApiTags('persons')
@Controller('persons')
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all persons' })
  @ApiResponse({ status: 200, type: [PersonResponseDto] })
  findAll() {
    return this.personsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a person by ID' })
  @ApiResponse({ status: 200, type: PersonResponseDto })
  @ApiResponse({ status: 404, description: 'Person not found' })
  findOne(@Param('id') id: string) {
    return this.personsService.findOne(id);
  }

  @Get(':id/friends')
  @ApiOperation({ summary: 'Get friends of a person' })
  @ApiResponse({ status: 200, type: [PersonResponseDto] })
  @ApiResponse({ status: 404, description: 'Person not found' })
  getFriends(@Param('id') id: string) {
    return this.personsService.getFriends(id);
  }

  @Get(':id/max-loan')
  @ApiOperation({ summary: 'Get maximum loan amount for a person' })
  @ApiResponse({ status: 200, description: 'Maximum loan amount' })
  @ApiResponse({ status: 404, description: 'Person not found' })
  getMaxLoan(@Param('id') id: string) {
    return this.personsService.getMaxLoan(id);
  }
}
