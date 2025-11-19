import {
  Controller,
  Post,
  Body,
  Get,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ProcessingService } from './processing.service';
import { ProcessRequestDto } from './dto/process-request.dto';

@ApiTags('processing')
@Controller('webhook')
export class ProcessingController {
  constructor(private readonly processingService: ProcessingService) {}

  @Post('process')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Execute processing processes',
    description:
      'Executes processes 1 through processId sequentially. Process 1 updates account balances, Process 2 calculates net worth, Process 3 calculates max loan amounts.',
  })
  @ApiResponse({
    status: 200,
    description: 'Processes executed successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        results: {
          type: 'object',
          properties: {
            process1: {
              type: 'object',
              properties: {
                processedAccounts: { type: 'number' },
                updatedBalances: { type: 'number' },
                processedTransactions: { type: 'number' },
              },
            },
            process2: {
              type: 'object',
              properties: {
                processedPersons: { type: 'number' },
                updatedNetWorth: { type: 'number' },
              },
            },
            process3: {
              type: 'object',
              properties: {
                processedPersons: { type: 'number' },
                updatedMaxLoan: { type: 'number' },
              },
            },
          },
        },
        executedProcesses: {
          type: 'array',
          items: { type: 'number' },
        },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description: 'Processing is already in progress',
  })
  async process(@Body() body: ProcessRequestDto) {
    return await this.processingService.executeProcesses(body.processId);
  }

  @Get('status')
  @ApiOperation({
    summary: 'Get processing status',
    description:
      'Returns the current processing status. Use this endpoint to check if a process is currently running before triggering a new one.',
  })
  @ApiResponse({
    status: 200,
    description: 'Processing status',
    schema: {
      type: 'object',
      properties: {
        isProcessing: {
          type: 'boolean',
          example: false,
          description: 'Whether a process is currently running',
        },
      },
    },
  })
  getStatus() {
    return this.processingService.getProcessingStatus();
  }
}
