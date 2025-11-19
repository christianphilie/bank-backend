import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { PersonsService } from './persons.service';
import { Person } from './person.entity';

describe('PersonsService', () => {
  let service: PersonsService;
  let repository: Repository<Person>;

  const mockRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PersonsService,
        {
          provide: getRepositoryToken(Person),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<PersonsService>(PersonsService);
    repository = module.get<Repository<Person>>(getRepositoryToken(Person));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all persons', async () => {
      const persons = [
        createMockPerson('person-1', 1000, 500, []),
        createMockPerson('person-2', 2000, 1000, []),
      ];

      mockRepository.find.mockResolvedValue(persons);

      const result = await service.findAll();

      expect(result).toEqual(persons);
      expect(mockRepository.find).toHaveBeenCalledWith({
        relations: ['accounts', 'friends'],
      });
    });
  });

  describe('findOne', () => {
    it('should return person with ID', async () => {
      const person = createMockPerson('person-1', 1000, 500, []);

      mockRepository.findOne.mockResolvedValue(person);

      const result = await service.findOne('person-1');

      expect(result).toEqual(person);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'person-1' },
        relations: ['accounts', 'friends'],
      });
    });

    it('should load relations (accounts, friends)', async () => {
      const person = createMockPerson('person-1', 1000, 500, []);

      mockRepository.findOne.mockResolvedValue(person);

      await service.findOne('person-1');

      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'person-1' },
        relations: ['accounts', 'friends'],
      });
    });

    it('should throw NotFoundException when person not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getFriends', () => {
    it('should return friends of a person', async () => {
      const friend1 = createMockPerson('friend-1', 2000, 1000, []);
      const friend2 = createMockPerson('friend-2', 3000, 1500, []);
      const person = createMockPerson('person-1', 1000, 500, [
        friend1,
        friend2,
      ]);

      mockRepository.findOne.mockResolvedValue(person);

      const result = await service.getFriends('person-1');

      expect(result).toEqual([friend1, friend2]);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'person-1' },
        relations: ['friends'],
      });
    });

    it('should return empty array when person has no friends', async () => {
      const person = createMockPerson('person-1', 1000, 500, []);

      mockRepository.findOne.mockResolvedValue(person);

      const result = await service.getFriends('person-1');

      expect(result).toEqual([]);
    });

    it('should throw NotFoundException when person not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.getFriends('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getMaxLoan', () => {
    it('should return maxLoan value from person', async () => {
      const person = createMockPerson('person-1', 1000, 500, []);

      mockRepository.findOne.mockResolvedValue(person);

      const result = await service.getMaxLoan('person-1');

      expect(result).toEqual({ maxLoan: 500 });
    });

    it('should throw NotFoundException when person not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.getMaxLoan('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // Helper functions
  function createMockPerson(
    id: string,
    netWorth: number,
    maxLoan: number,
    friends: Person[],
  ): Person {
    const person = new Person();
    person.id = id;
    person.name = `Person ${id}`;
    person.email = `${id}@test.com`;
    person.netWorth = netWorth;
    person.maxLoan = maxLoan;
    person.friends = friends;
    person.accounts = [];
    return person;
  }
});

