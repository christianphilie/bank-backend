import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { AccountsService } from './accounts.service';
import { BankAccount } from './bank-account.entity';

describe('AccountsService', () => {
  let service: AccountsService;
  let repository: Repository<BankAccount>;

  const mockRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        {
          provide: getRepositoryToken(BankAccount),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<AccountsService>(AccountsService);
    repository = module.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all accounts', async () => {
      const accounts = [
        createMockAccount('iban1', 1000),
        createMockAccount('iban2', 2000),
      ];

      mockRepository.find.mockResolvedValue(accounts);

      const result = await service.findAll();

      expect(result).toEqual(accounts);
      expect(mockRepository.find).toHaveBeenCalledWith({
        relations: ['owner', 'transactions'],
        order: { iban: 'ASC' },
      });
    });
  });

  describe('findOne', () => {
    it('should return account with IBAN', async () => {
      const account = createMockAccount('iban1', 1000);

      mockRepository.findOne.mockResolvedValue(account);

      const result = await service.findOne('iban1');

      expect(result).toEqual(account);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { iban: 'iban1' },
        relations: ['owner', 'transactions'],
        order: { transactions: { id: 'DESC' } },
      });
    });

    it('should load relations (owner, transactions)', async () => {
      const account = createMockAccount('iban1', 1000);

      mockRepository.findOne.mockResolvedValue(account);

      await service.findOne('iban1');

      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { iban: 'iban1' },
        relations: ['owner', 'transactions'],
        order: { transactions: { id: 'DESC' } },
      });
    });

    it('should throw NotFoundException when account not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // Helper functions
  function createMockAccount(iban: string, balance: number): BankAccount {
    const account = new BankAccount();
    account.id = `account-${iban}`;
    account.iban = iban;
    account.balance = balance;
    account.lastProcessedTransactionId = null;
    account.ownerId = 'owner-1';
    account.transactions = [];
    return account;
  }
});

