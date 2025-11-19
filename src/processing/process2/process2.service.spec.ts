import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Process2Service } from './process2.service';
import { Person } from '../../persons/person.entity';
import { BankAccount } from '../../accounts/bank-account.entity';

describe('Process2Service', () => {
  let service: Process2Service;
  let personRepository: Repository<Person>;
  let accountRepository: Repository<BankAccount>;

  const mockPersonRepository = {
    find: jest.fn(),
    save: jest.fn(),
  };

  const mockAccountRepository = {
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Process2Service,
        {
          provide: getRepositoryToken(Person),
          useValue: mockPersonRepository,
        },
        {
          provide: getRepositoryToken(BankAccount),
          useValue: mockAccountRepository,
        },
        {
          provide: DataSource,
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<Process2Service>(Process2Service);
    personRepository = module.get<Repository<Person>>(
      getRepositoryToken(Person),
    );
    accountRepository = module.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should calculate net worth correctly as sum of account balances', async () => {
      const person1 = createMockPerson('person-1', 0);
      const person2 = createMockPerson('person-2', 0);

      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '1500.50' },
        { ownerId: 'person-2', netWorth: '2500.75' },
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person1, person2])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person1, person2]);

      const result = await service.execute();

      expect(result.processedPersons).toBe(2);
      expect(result.updatedNetWorth).toBe(2);
      expect(person1.netWorth).toBe(1500.5);
      expect(person2.netWorth).toBe(2500.75);
    });

    it('should handle person without accounts', async () => {
      const person1 = createMockPerson('person-1', 100); // Has netWorth but no accounts
      const person2 = createMockPerson('person-2', 0);

      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-2', netWorth: '500' },
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person2])
        .mockResolvedValueOnce([person1, person2]);
      mockPersonRepository.save
        .mockResolvedValueOnce([person2])
        .mockResolvedValueOnce([person1]);

      const result = await service.execute();

      expect(result.processedPersons).toBe(2);
      expect(person1.netWorth).toBe(0);
    });

    it('should handle person with one account', async () => {
      const person = createMockPerson('person-1', 0);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '1000' },
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(result.processedPersons).toBe(1);
      expect(person.netWorth).toBe(1000);
    });

    it('should handle person with multiple accounts', async () => {
      const person = createMockPerson('person-1', 0);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '3000' }, // Sum of multiple accounts
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(person.netWorth).toBe(3000);
    });

    it('should handle person with accounts all having balance = 0', async () => {
      const person = createMockPerson('person-1', 100);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '0' },
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(person.netWorth).toBe(0);
      expect(result.updatedNetWorth).toBe(1);
    });

    it('should handle person with negative account balances', async () => {
      const person = createMockPerson('person-1', 0);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '-5000.50' },
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(person.netWorth).toBe(-5000.5);
    });

    it('should handle rounding errors with epsilon comparison', async () => {
      const person = createMockPerson('person-1', 1000.005);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '1000.009' }, // Difference < 0.01
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(result.updatedNetWorth).toBe(0); // Should not update
    });

    it('should process in batches', async () => {
      const persons = Array(1000)
        .fill(null)
        .map((_, i) => createMockPerson(`person-${i}`, 0));

      const netWorthResults = persons.map((p) => ({
        ownerId: p.id,
        netWorth: '1000',
      }));

      const queryBuilder = createMockQueryBuilder(netWorthResults);
      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce(persons)
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue(persons);

      const result = await service.execute();

      expect(result.processedPersons).toBe(1000);
    });

    it('should handle batch size less than BATCH_SIZE', async () => {
      const persons = Array(500)
        .fill(null)
        .map((_, i) => createMockPerson(`person-${i}`, 0));

      const netWorthResults = persons.map((p) => ({
        ownerId: p.id,
        netWorth: '1000',
      }));

      const queryBuilder = createMockQueryBuilder(netWorthResults);
      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce(persons)
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue(persons);

      const result = await service.execute();

      expect(result.processedPersons).toBe(500);
    });
  });

  describe('idempotency', () => {
    it('should return updatedNetWorth = 0 when no changes', async () => {
      const person = createMockPerson('person-1', 1000);
      const queryBuilder = createMockQueryBuilder([
        { ownerId: 'person-1', netWorth: '1000' }, // Same as current
      ]);

      mockAccountRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(result.updatedNetWorth).toBe(0);
    });
  });

  // Helper functions
  function createMockPerson(id: string, netWorth: number): Person {
    const person = new Person();
    person.id = id;
    person.name = `Person ${id}`;
    person.email = `${id}@test.com`;
    person.netWorth = netWorth;
    person.maxLoan = 0;
    return person;
  }

  function createMockQueryBuilder(results: any[]) {
    return {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue(results),
    };
  }
});

