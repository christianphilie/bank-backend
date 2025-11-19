import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BankAccount } from './bank-account.entity';

/**
 * Service for managing bank account-related operations.
 * Provides methods to query accounts and their transactions.
 */
@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(BankAccount)
    private accountRepository: Repository<BankAccount>,
  ) {}

  /**
   * Retrieves all bank accounts with their owners and transactions.
   * Results are ordered by IBAN in ascending order.
   * @returns Array of all bank accounts
   */
  async findAll(): Promise<BankAccount[]> {
    return await this.accountRepository.find({
      relations: ['owner', 'transactions'],
      order: { iban: 'ASC' },
    });
  }

  /**
   * Retrieves a bank account by IBAN with its owner and transactions.
   * Transactions are ordered by ID in descending order (newest first).
   * @param iban - IBAN of the bank account
   * @returns Bank account entity with owner and transactions
   * @throws NotFoundException if account is not found
   */
  async findOne(iban: string): Promise<BankAccount> {
    const account = await this.accountRepository.findOne({
      where: { iban },
      relations: ['owner', 'transactions'],
      order: { transactions: { id: 'DESC' } },
    });

    if (!account) {
      throw new NotFoundException(`Account with IBAN ${iban} not found`);
    }

    return account;
  }
}
