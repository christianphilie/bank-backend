import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Process3Service } from './process3.service';
import { Person } from '../../persons/person.entity';
import { BankAccount } from '../../accounts/bank-account.entity';

describe('Process3Service', () => {
  let service: Process3Service;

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
        Process3Service,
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

    service = module.get<Process3Service>(Process3Service);
    personRepository = module.get<Repository<Person>>(
      getRepositoryToken(Person),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations to ensure clean state
    mockPersonRepository.find.mockReset();
    mockPersonRepository.save.mockReset();
  });

  describe('execute', () => {
    it('should calculate max loan correctly', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', 2000, []);
      person.friends = [friend1];

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(result.processedPersons).toBe(1);
      expect(result.updatedMaxLoan).toBe(1);
      expect(person.maxLoan).toBe(1000); // min(2000-1000, 2000) = 1000
    });

    it('should handle person without friends', async () => {
      const person = createMockPerson('person-1', 1000, []);

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      await service.execute();

      expect(person.maxLoan).toBe(0);
    });

    it('should handle person with friends all having negative netWorth', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', -500, []);
      person.friends = [friend1];

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      await service.execute();

      expect(person.maxLoan).toBe(0);
    });

    it('should handle person with friends all having lower netWorth', async () => {
      const person = createMockPerson('person-1', 2000, []);
      const friend1 = createMockPerson('friend-1', 1000, []);
      person.friends = [friend1];

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      await service.execute();

      expect(person.maxLoan).toBe(0);
    });

    it('should handle person with one friend who has more', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', 3000, []);
      person.friends = [friend1];

      // First call: get persons with friends (batch processing)
      // Second call: get friends with netWorth (in calculateMaxLoan for person-1)
      // Third call: empty batch to end loop
      mockPersonRepository.find
        .mockResolvedValueOnce([person]) // Batch of persons
        .mockResolvedValueOnce([friend1]) // Friends loaded in calculateMaxLoan
        .mockResolvedValueOnce([]); // Empty batch to end loop
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(person.maxLoan).toBe(2000); // min(3000-1000, 3000) = 2000
      expect(result.processedPersons).toBe(1);
      expect(result.updatedMaxLoan).toBe(1);
    });

    it('should sum loanable amounts from multiple friends', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', 2000, []);
      const friend2 = createMockPerson('friend-2', 3000, []);
      person.friends = [friend1, friend2];

      // First call: get batch of persons
      // Second call: get friends for person-1 (in calculateMaxLoan)
      // Third call: empty batch to end loop
      mockPersonRepository.find
        .mockResolvedValueOnce([person]) // Batch of persons
        .mockResolvedValueOnce([friend1, friend2]) // Friends loaded in calculateMaxLoan
        .mockResolvedValueOnce([]); // Empty batch to end loop
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      // min(2000-1000, 2000) + min(3000-1000, 3000) = 1000 + 2000 = 3000
      expect(person.maxLoan).toBe(3000);
      expect(result.processedPersons).toBe(1);
      expect(result.updatedMaxLoan).toBe(1);
    });

    it('should load persons for processing with a deterministic order', async () => {
      mockPersonRepository.find.mockResolvedValueOnce([]); // Initial batch only

      await service.execute();

      expect(mockPersonRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          order: { id: 'ASC' },
        }),
      );
    });

    it('should not count friend with positive netWorth but less than person', async () => {
      const person = createMockPerson('person-1', 2000, []);
      const friend1 = createMockPerson('friend-1', 1000, []); // Positive but less
      person.friends = [friend1];

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      await service.execute();

      expect(person.maxLoan).toBe(0);
    });

    it('should handle person with negative netWorth and friend with positive', async () => {
      const person = createMockPerson('person-1', -5000, []);
      const friend1 = createMockPerson('friend-1', 1000, []);
      person.friends = [friend1];

      // First call: get batch of persons
      // Second call: get friends for person-1 (in calculateMaxLoan)
      // Third call: empty batch to end loop
      mockPersonRepository.find
        .mockResolvedValueOnce([person]) // Batch of persons
        .mockResolvedValueOnce([friend1]) // Friends loaded in calculateMaxLoan
        .mockResolvedValueOnce([]); // Empty batch to end loop
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      // Difference would be 1000 - (-5000) = 6000, but friend only has 1000
      // min(6000, 1000) = 1000
      expect(person.maxLoan).toBe(1000);
      expect(result.processedPersons).toBe(1);
      expect(result.updatedMaxLoan).toBe(1);
    });

    it('should not exceed friend netWorth when calculating loanable amount', async () => {
      const person = createMockPerson('person-1', -10000, []);
      const friend1 = createMockPerson('friend-1', 1000, []);
      person.friends = [friend1];

      // First call: get batch of persons
      // Second call: get friends for person-1 (in calculateMaxLoan)
      // Third call: empty batch to end loop
      mockPersonRepository.find
        .mockResolvedValueOnce([person]) // Batch of persons
        .mockResolvedValueOnce([friend1]) // Friends loaded in calculateMaxLoan
        .mockResolvedValueOnce([]); // Empty batch to end loop
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      // Difference would be 1000 - (-10000) = 11000, but friend only has 1000
      // min(11000, 1000) = 1000
      expect(person.maxLoan).toBe(1000);
      expect(result.processedPersons).toBe(1);
      expect(result.updatedMaxLoan).toBe(1);
    });

    it('should handle rounding errors with epsilon comparison', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', 2000.005, []);
      person.friends = [friend1];
      person.maxLoan = 1000.004; // Very close to calculated value (1000.005)

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      // Calculated: min(2000.005 - 1000, 2000.005) = min(1000.005, 2000.005) = 1000.005
      // Current: 1000.004
      // Difference: 0.001 < 0.01 (epsilon) → should not update
      expect(result.updatedMaxLoan).toBe(0); // Should not update due to epsilon
    });

    it('should process in batches', async () => {
      const persons = Array(1000)
        .fill(null)
        .map((_, i) => {
          const person = createMockPerson(`person-${i}`, 1000, []);
          const friend = createMockPerson(`friend-${i}`, 2000, []);
          person.friends = [friend];
          return person;
        });

      // First call: get batch of persons
      // Then 1000 calls: get friends for each person in calculateMaxLoan
      // Last call: empty batch to end loop
      let friendCallIndex = 0;
      mockPersonRepository.find
        .mockResolvedValueOnce(persons) // Batch of persons
        .mockImplementation(() => {
          if (friendCallIndex < persons.length) {
            const friends = [persons[friendCallIndex].friends[0]];
            friendCallIndex++;
            return Promise.resolve(friends);
          }
          return Promise.resolve([]);
        });
      mockPersonRepository.save.mockResolvedValue(persons);

      const result = await service.execute();

      expect(result.processedPersons).toBe(1000);
    });

    it('should handle batch size less than BATCH_SIZE', async () => {
      const persons = Array(500)
        .fill(null)
        .map((_, i) => {
          const person = createMockPerson(`person-${i}`, 1000, []);
          const friend = createMockPerson(`friend-${i}`, 2000, []);
          person.friends = [friend];
          return person;
        });

      // First call: get batch of persons
      // Then 500 calls: get friends for each person in calculateMaxLoan
      // Last call: empty batch to end loop
      let friendCallIndex = 0;
      mockPersonRepository.find
        .mockResolvedValueOnce(persons) // Batch of persons
        .mockImplementation(() => {
          if (friendCallIndex < persons.length) {
            const friends = [persons[friendCallIndex].friends[0]];
            friendCallIndex++;
            return Promise.resolve(friends);
          }
          return Promise.resolve([]);
        });
      mockPersonRepository.save.mockResolvedValue(persons);

      const result = await service.execute();

      expect(result.processedPersons).toBe(500);
    });
  });

  describe('idempotency', () => {
    it('should return updatedMaxLoan = 0 when no changes', async () => {
      const person = createMockPerson('person-1', 1000, []);
      const friend1 = createMockPerson('friend-1', 2000, []);
      person.friends = [friend1];
      person.maxLoan = 1000; // Already set correctly

      mockPersonRepository.find
        .mockResolvedValueOnce([person])
        .mockResolvedValueOnce([friend1])
        .mockResolvedValueOnce([]);
      mockPersonRepository.save.mockResolvedValue([person]);

      const result = await service.execute();

      expect(result.updatedMaxLoan).toBe(0);
    });
  });

  // Helper functions
  function createMockPerson(
    id: string,
    netWorth: number,
    friends: Person[],
  ): Person {
    const person = new Person();
    person.id = id;
    person.name = `Person ${id}`;
    person.email = `${id}@test.com`;
    person.netWorth = netWorth;
    person.maxLoan = 0;
    person.friends = friends;
    return person;
  }
});
