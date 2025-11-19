import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner } from 'typeorm';
import { Process1Service } from './process1.service';
import { BankAccount } from '../../accounts/bank-account.entity';
import { Transaction } from '../../accounts/transaction.entity';

describe('Process1Service', () => {
  let service: Process1Service;
  let accountRepository: Repository<BankAccount>;
  let transactionRepository: Repository<Transaction>;
  let dataSource: DataSource;
  let queryRunner: QueryRunner;
  let manager: any;

  const mockAccountRepository = {
    find: jest.fn(),
  };

  const mockTransactionRepository = {
    createQueryBuilder: jest.fn(),
  };

  const mockDataSource = {
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    manager = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
    } as any;

    mockDataSource.transaction = jest
      .fn()
      .mockImplementation(async (callback) => {
        return callback(manager);
      });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Process1Service,
        {
          provide: getRepositoryToken(BankAccount),
          useValue: mockAccountRepository,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
      ],
    }).compile();

    service = module.get<Process1Service>(Process1Service);
    accountRepository = module.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
    transactionRepository = module.get<Repository<Transaction>>(
      getRepositoryToken(Transaction),
    );
    dataSource = module.get<DataSource>(DataSource);
  });

  afterEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations to ensure clean state
    mockTransactionRepository.createQueryBuilder.mockReset();
    mockAccountRepository.find.mockReset();
    mockDataSource.transaction.mockReset();
  });

  describe('execute', () => {
    it('should process accounts in batches', async () => {
      const account1 = createMockAccount('iban1', 1000, 10);
      const account2 = createMockAccount('iban2', 2000, 20);

      mockAccountRepository.find
        .mockResolvedValueOnce([account1, account2])
        .mockResolvedValueOnce([]);

      let callIndex = 0;
      const results = [
        { sum: '500', maxId: '15', count: '5' },
        { sum: '300', maxId: '25', count: '3' },
      ];

      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue(results[callIndex++] || null),
        };
      });

      const result = await service.execute();

      expect(result.processedAccounts).toBe(2);
      expect(result.updatedBalances).toBe(2);
      expect(result.processedTransactions).toBe(8);
    });

    it('should handle empty accounts', async () => {
      mockAccountRepository.find.mockResolvedValueOnce([]);

      const result = await service.execute();

      expect(result.processedAccounts).toBe(0);
      expect(result.updatedBalances).toBe(0);
      expect(result.processedTransactions).toBe(0);
    });

    it('should handle batch size exactly BATCH_SIZE', async () => {
      const accounts = Array(1000)
        .fill(null)
        .map((_, i) => createMockAccount(`iban${i}`, 1000, 5)); // All have lastProcessedId = 5

      mockAccountRepository.find
        .mockResolvedValueOnce(accounts)
        .mockResolvedValueOnce([]);

      // Create a new queryBuilder for each account
      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({
            sum: '100',
            maxId: '10', // maxId > lastProcessedId (5), so transactions will be processed
            count: '1',
          }),
        };
      });

      const result = await service.execute();

      expect(result.processedAccounts).toBe(1000);
      expect(result.updatedBalances).toBe(1000);
      expect(result.processedTransactions).toBe(1000);
    });
  });

  describe('processAccount', () => {
    it('should update balance when new transactions exist', async () => {
      const account = createMockAccount('iban1', 1000, 10);
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({
          sum: '500',
          maxId: '15',
          count: '2',
        }),
      };

      mockTransactionRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      expect(manager.update).toHaveBeenCalledWith(
        BankAccount,
        { id: account.id },
        expect.objectContaining({
          balance: 1500,
          lastProcessedTransactionId: 15,
        }),
      );
    });

    it('should not update balance when no new transactions', async () => {
      const account = createMockAccount('iban1', 1000, 10);
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({
          sum: '0',
          maxId: '10',
          count: '0',
        }),
      };

      mockTransactionRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      expect(manager.update).not.toHaveBeenCalled();
    });

    it('should update lastProcessedTransactionId even if balance unchanged (sum = 0)', async () => {
      const account = createMockAccount('iban1', 1000, 10);

      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({
            sum: '0',
            maxId: '15',
            count: '2',
          }),
        };
      });

      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      expect(manager.update).toHaveBeenCalledWith(
        BankAccount,
        { id: account.id },
        {
          lastProcessedTransactionId: 15,
        },
      );
    });

    it('should handle negative transaction amounts', async () => {
      const account = createMockAccount('iban1', 1000, 10);

      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({
            sum: '-300',
            maxId: '15',
            count: '2',
          }),
        };
      });

      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      expect(manager.update).toHaveBeenCalledWith(
        BankAccount,
        { id: account.id },
        expect.objectContaining({
          balance: 700,
        }),
      );
    });

    it('should handle large transaction amounts', async () => {
      const account = createMockAccount('iban1', 1000, 10);

      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({
            sum: '999999999.99',
            maxId: '15',
            count: '1',
          }),
        };
      });

      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      expect(manager.update).toHaveBeenCalledWith(
        BankAccount,
        { id: account.id },
        expect.objectContaining({
          balance: 1000000999.99,
        }),
      );
    });

    it('should handle rounding errors with epsilon comparison', async () => {
      const account = createMockAccount('iban1', 1000.005, 10);
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({
          sum: '0.004',
          maxId: '15',
          count: '1',
        }),
      };

      mockTransactionRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      await service.execute();

      // Should update lastProcessedTransactionId but not balance (difference < 0.01)
      expect(manager.update).toHaveBeenCalledWith(
        BankAccount,
        { id: account.id },
        {
          lastProcessedTransactionId: 15,
        },
      );
    });

    it('should count processedTransactions correctly', async () => {
      const account = createMockAccount('iban1', 1000, 10);

      mockTransactionRepository.createQueryBuilder.mockImplementation(() => {
        return {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({
            sum: '500',
            maxId: '15',
            count: '5',
          }),
        };
      });

      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      const result = await service.execute();

      expect(result.processedTransactions).toBe(5);
    });
  });

  describe('idempotency', () => {
    it('should return updatedBalances = 0 when no new transactions', async () => {
      const account = createMockAccount('iban1', 1000, 10);
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({
          sum: '0',
          maxId: '10',
          count: '0',
        }),
      };

      mockTransactionRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      const result = await service.execute();

      expect(result.updatedBalances).toBe(0);
      expect(result.processedTransactions).toBe(0);
    });

    it('should return processedTransactions = 0 when no new transactions', async () => {
      const account = createMockAccount('iban1', 1000, 10);
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({
          sum: '0',
          maxId: '10',
          count: '0',
        }),
      };

      mockTransactionRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockAccountRepository.find
        .mockResolvedValueOnce([account])
        .mockResolvedValueOnce([]);

      const result = await service.execute();

      expect(result.processedTransactions).toBe(0);
    });
  });

  // Helper functions
  function createMockAccount(
    iban: string,
    balance: number,
    lastProcessedId: number | null,
  ): BankAccount {
    const account = new BankAccount();
    account.id = `account-${iban}`;
    account.iban = iban;
    account.balance = balance;
    account.lastProcessedTransactionId = lastProcessedId;
    account.ownerId = 'owner-1';
    return account;
  }
});

