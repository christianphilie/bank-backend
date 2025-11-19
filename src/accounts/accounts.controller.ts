import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AccountsService } from './accounts.service';
import { AccountResponseDto } from './dto/account-response.dto';

@ApiTags('accounts')
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  @ApiOperation({
    summary: 'Get all bank accounts',
    description:
      'Returns a list of all bank accounts with their owner information and transactions, ordered by IBAN.',
  })
  @ApiResponse({ status: 200, type: [AccountResponseDto] })
  findAll() {
    return this.accountsService.findAll();
  }

  @Get(':iban')
  @ApiOperation({
    summary: 'Get a bank account by IBAN',
    description:
      'Returns a bank account with its owner information and all transactions. Transactions are ordered by ID (newest first).',
  })
  @ApiParam({
    name: 'iban',
    description: 'IBAN of the bank account',
    example: 'DE89370400440532013000',
  })
  @ApiResponse({ status: 200, type: AccountResponseDto })
  @ApiResponse({ status: 404, description: 'Account not found' })
  findOne(@Param('iban') iban: string) {
    return this.accountsService.findOne(iban);
  }
}
