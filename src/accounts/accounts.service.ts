import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BankAccount } from './bank-account.entity';

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(BankAccount)
    private accountRepository: Repository<BankAccount>,
  ) {}

  async findAll(): Promise<BankAccount[]> {
    return await this.accountRepository.find({
      relations: ['owner', 'transactions'],
      order: { iban: 'ASC' },
    });
  }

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

