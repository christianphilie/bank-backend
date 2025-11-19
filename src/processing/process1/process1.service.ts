import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { BankAccount } from '../../accounts/bank-account.entity';
import { Transaction } from '../../accounts/transaction.entity';

/**
 * Service for Process 1: Update account balances based on new transactions.
 * Processes accounts in batches and uses lastProcessedTransactionId to efficiently
 * identify new transactions. Updates are performed atomically using database transactions.
 */
@Injectable()
export class Process1Service {
  private readonly BATCH_SIZE = 1000;

  constructor(
    @InjectRepository(BankAccount)
    private accountRepository: Repository<BankAccount>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    private dataSource: DataSource,
  ) {}

  /**
   * Executes Process 1: Updates account balances based on new transactions.
   * Processes accounts in batches of 1000. Only accounts with new transactions
   * (id > lastProcessedTransactionId) are updated. Uses epsilon comparison to
   * avoid unnecessary updates due to floating-point precision issues.
   * @returns Object containing counts of processed accounts, updated balances, and processed transactions
   */
  async execute(): Promise<{
    processedAccounts: number;
    updatedBalances: number;
    processedTransactions: number;
  }> {
    let processedAccounts = 0;
    let updatedBalances = 0;
    let processedTransactions = 0;
    let offset = 0;

    while (true) {
      // Fetch batch of accounts
      const accounts = await this.accountRepository.find({
        take: this.BATCH_SIZE,
        skip: offset,
        order: { id: 'ASC' },
      });

      if (accounts.length === 0) {
        break;
      }

      // Process each account in the batch
      for (const account of accounts) {
        const result = await this.processAccount(account);
        if (result.updated) {
          updatedBalances++;
        }
        processedTransactions += result.processedTransactions;
        processedAccounts++;
      }

      offset += this.BATCH_SIZE;

      // If we got less than batch size, we're done
      if (accounts.length < this.BATCH_SIZE) {
        break;
      }
    }

    return { processedAccounts, updatedBalances, processedTransactions };
  }

  private async processAccount(
    account: BankAccount,
  ): Promise<{ updated: boolean; processedTransactions: number }> {
    const lastProcessedId = account.lastProcessedTransactionId || 0;

    // Query new transactions and calculate sum
    interface RawResult {
      sum: string;
      maxId: string | null;
      count: string;
    }
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const rawResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('COALESCE(SUM(transaction.amount), 0)', 'sum')
      .addSelect('MAX(transaction.id)', 'maxId')
      .addSelect('COUNT(transaction.id)', 'count')
      .where('transaction.iban = :iban', { iban: account.iban })
      .andWhere('transaction.id > :lastProcessedId', { lastProcessedId })
      .getRawOne();

    const result = rawResult as RawResult | undefined;

    const sumAmount = parseFloat(String(result?.sum ?? '0'));
    const maxId = result?.maxId
      ? parseInt(String(result.maxId), 10)
      : lastProcessedId;
    const transactionCount = result?.count
      ? parseInt(String(result.count), 10)
      : 0;

    // Only update if there are new transactions
    if (maxId > lastProcessedId) {
      // Use transaction for atomic update
      let balanceChanged = false;
      await this.dataSource.transaction(async (manager) => {
        const currentBalance = parseFloat(account.balance.toString());
        const newBalance = currentBalance + sumAmount;

        // Only update if balance actually changed (avoid updates due to rounding errors)
        // Compare with small epsilon to handle floating point precision issues
        balanceChanged = Math.abs(newBalance - currentBalance) > 0.01;

        if (balanceChanged) {
          await manager.update(
            BankAccount,
            { id: account.id },
            {
              balance: newBalance,
              lastProcessedTransactionId: maxId,
            },
          );
        } else {
          // Balance didn't change (e.g., sum of transactions is 0), but update lastProcessedTransactionId
          await manager.update(
            BankAccount,
            { id: account.id },
            {
              lastProcessedTransactionId: maxId,
            },
          );
        }
      });

      // Only count as updated if balance actually changed
      // Note: We still update lastProcessedTransactionId even if balance didn't change
      return {
        updated: balanceChanged,
        processedTransactions: transactionCount,
      };
    }

    return { updated: false, processedTransactions: 0 };
  }
}
