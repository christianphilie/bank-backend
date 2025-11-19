import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PersonsService } from './persons.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { PersonResponseDto } from './dto/person-response.dto';

@ApiTags('persons')
@Controller('persons')
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new person' })
  @ApiResponse({ status: 201, description: 'Person created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createPersonDto: CreatePersonDto) {
    return this.personsService.create(createPersonDto);
  }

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

  @Patch(':id')
  @ApiOperation({ summary: 'Update a person' })
  @ApiResponse({ status: 200, type: PersonResponseDto })
  @ApiResponse({ status: 404, description: 'Person not found' })
  update(@Param('id') id: string, @Body() updatePersonDto: UpdatePersonDto) {
    return this.personsService.update(id, updatePersonDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a person' })
  @ApiResponse({ status: 204, description: 'Person deleted successfully' })
  @ApiResponse({ status: 404, description: 'Person not found' })
  remove(@Param('id') id: string) {
    return this.personsService.remove(id);
  }
}
