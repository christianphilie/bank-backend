import { Injectable, ConflictException, Logger } from '@nestjs/common';
import { Process1Service } from './process1/process1.service';
import { Process2Service } from './process2/process2.service';
import { Process3Service } from './process3/process3.service';

/**
 * Service for orchestrating the execution of processing processes.
 * Manages sequential execution of processes 1, 2, and 3, and provides
 * an application-level lock to prevent concurrent execution.
 */
@Injectable()
export class ProcessingService {
  private readonly logger = new Logger(ProcessingService.name);
  private isProcessing = false;
  private readonly lockTimeout = 300000; // 5 minutes timeout

  constructor(
    private readonly process1Service: Process1Service,
    private readonly process2Service: Process2Service,
    private readonly process3Service: Process3Service,
  ) {}

  /**
   * Executes processing processes sequentially based on the provided processId.
   * If processId is 3, processes 1, 2, and 3 are executed in order.
   * Uses an application-level lock to prevent concurrent execution.
   * @param processId - Process ID to execute (1-3). All previous processes will be executed first.
   * @returns Object containing success status, results, and executed process IDs
   * @throws ConflictException if processing is already in progress
   */
  async executeProcesses(processId: number): Promise<{
    success: boolean;
    results: {
      process1?: {
        processedAccounts: number;
        updatedBalances: number;
        processedTransactions: number;
      };
      process2?: {
        processedPersons: number;
        updatedNetWorth: number;
      };
      process3?: {
        processedPersons: number;
        updatedMaxLoan: number;
      };
    };
    executedProcesses: number[];
  }> {
    // Check and acquire lock
    if (this.isProcessing) {
      throw new ConflictException(
        'Processing is already in progress. Please wait for the current process to complete.',
      );
    }

    this.isProcessing = true;
    const startTime = Date.now();

    try {
      const executedProcesses: number[] = [];
      const results: {
        process1?: {
          processedAccounts: number;
          updatedBalances: number;
          processedTransactions: number;
        };
        process2?: {
          processedPersons: number;
          updatedNetWorth: number;
        };
        process3?: {
          processedPersons: number;
          updatedMaxLoan: number;
        };
      } = {};

      // Execute processes sequentially based on processId
      if (processId >= 1) {
        this.logger.log('Starting Process 1: Update account balances...');
        const process1Result = await this.process1Service.execute();
        results.process1 = process1Result;
        executedProcesses.push(1);
        this.logger.log(
          `Process 1 completed: ${process1Result.processedAccounts} accounts processed, ${process1Result.updatedBalances} balances updated, ${process1Result.processedTransactions} transactions processed`,
        );
      }

      if (processId >= 2) {
        this.logger.log('Starting Process 2: Calculate net worth...');
        const process2Result = await this.process2Service.execute();
        results.process2 = process2Result;
        executedProcesses.push(2);
        this.logger.log(
          `Process 2 completed: ${process2Result.processedPersons} persons processed, ${process2Result.updatedNetWorth} net worth values updated`,
        );
      }

      if (processId >= 3) {
        this.logger.log('Starting Process 3: Calculate max loan amounts...');
        const process3Result = await this.process3Service.execute();
        results.process3 = process3Result;
        executedProcesses.push(3);
        this.logger.log(
          `Process 3 completed: ${process3Result.processedPersons} persons processed, ${process3Result.updatedMaxLoan} max loan values updated`,
        );
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `All processes completed successfully in ${duration}ms. Executed processes: ${executedProcesses.join(', ')}`,
      );

      return {
        success: true,
        results,
        executedProcesses,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`Error during processing: ${errorMessage}`, errorStack);
      throw error;
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Returns the current processing status.
   * @returns Object indicating whether a process is currently running
   */
  getProcessingStatus(): { isProcessing: boolean } {
    return { isProcessing: this.isProcessing };
  }
}
