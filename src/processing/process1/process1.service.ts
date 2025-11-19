import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { BankAccount } from '../../accounts/bank-account.entity';
import { Transaction } from '../../accounts/transaction.entity';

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

  async execute(): Promise<{
    processedAccounts: number;
    updatedBalances: number;
  }> {
    let processedAccounts = 0;
    let updatedBalances = 0;
    let offset = 0;

    while (true) {
      // Fetch batch of accounts
      const accounts = await this.accountRepository.find({
        take: this.BATCH_SIZE,
        skip: offset,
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
        processedAccounts++;
      }

      offset += this.BATCH_SIZE;

      // If we got less than batch size, we're done
      if (accounts.length < this.BATCH_SIZE) {
        break;
      }
    }

    return { processedAccounts, updatedBalances };
  }

  private async processAccount(
    account: BankAccount,
  ): Promise<{ updated: boolean }> {
    const lastProcessedId = account.lastProcessedTransactionId || 0;

    // Query new transactions and calculate sum
    interface RawResult {
      sum: string;
      maxId: string | null;
    }
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const rawResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('COALESCE(SUM(transaction.amount), 0)', 'sum')
      .addSelect('MAX(transaction.id)', 'maxId')
      .where('transaction.iban = :iban', { iban: account.iban })
      .andWhere('transaction.id > :lastProcessedId', { lastProcessedId })
      .getRawOne();

    const result = rawResult as RawResult | undefined;

    const sumAmount = parseFloat(String(result?.sum ?? '0'));
    const maxId = result?.maxId
      ? parseInt(String(result.maxId), 10)
      : lastProcessedId;

    // Only update if there are new transactions
    if (maxId > lastProcessedId) {
      // Use transaction for atomic update
      await this.dataSource.transaction(async (manager) => {
        const newBalance = parseFloat(account.balance.toString()) + sumAmount;
        await manager.update(
          BankAccount,
          { id: account.id },
          {
            balance: newBalance,
            lastProcessedTransactionId: maxId,
          },
        );
      });

      return { updated: true };
    }

    return { updated: false };
  }
}
