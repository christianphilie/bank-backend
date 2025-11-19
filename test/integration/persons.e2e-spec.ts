import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Person } from '../../src/persons/person.entity';
import { BankAccount } from '../../src/accounts/bank-account.entity';

describe('Persons Integration Tests', () => {
  let app: INestApplication;
  let personRepository: Repository<Person>;
  let accountRepository: Repository<BankAccount>;
  let dataSource: DataSource;
  let testPerson1: Person;
  let testPerson2: Person;
  let testAccount: BankAccount;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    personRepository = moduleFixture.get<Repository<Person>>(
      getRepositoryToken(Person),
    );
    accountRepository = moduleFixture.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
    dataSource = moduleFixture.get<DataSource>(DataSource);
  });

  beforeEach(async () => {
    // Clear database before each test to avoid conflicts
    await dataSource.query('TRUNCATE TABLE persons CASCADE');
    // Create test data with unique emails
    const timestamp = Date.now();
    testPerson1 = personRepository.create({
      name: 'Test Person 1',
      email: `test1-${timestamp}@example.com`,
      netWorth: 1000,
      maxLoan: 500,
    });
    testPerson1 = await personRepository.save(testPerson1);

    testPerson2 = personRepository.create({
      name: 'Test Person 2',
      email: `test2-${timestamp}@example.com`,
      netWorth: 2000,
      maxLoan: 1000,
    });
    testPerson2 = await personRepository.save(testPerson2);

    // Create friendship (ManyToMany relationship)
    const p1 = await personRepository.findOne({
      where: { id: testPerson1.id },
      relations: ['friends'],
    });
    const p2 = await personRepository.findOne({
      where: { id: testPerson2.id },
      relations: ['friends'],
    });
    if (p1 && p2) {
      p1.friends = [p2];
      p2.friends = [p1];
      await personRepository.save([p1, p2]);
      testPerson1 = p1;
      testPerson2 = p2;
    }

    // Create account for person 1 with unique IBAN
    testAccount = accountRepository.create({
      iban: `DE8937040044053${timestamp.toString().slice(-5)}`,
      balance: 1000,
      ownerId: testPerson1.id,
    });
    testAccount = await accountRepository.save(testAccount);
  });

  afterEach(async () => {
    // Clean up test data using TRUNCATE CASCADE to handle friendships
    if (testPerson1 || testPerson2 || testAccount) {
      // Use raw query to delete specific test data
      if (testPerson1) {
        await personRepository
          .createQueryBuilder()
          .delete()
          .from('person_friends')
          .where('person_id = :id OR friend_id = :id', { id: testPerson1.id })
          .execute();
      }
      if (testPerson2) {
        await personRepository
          .createQueryBuilder()
          .delete()
          .from('person_friends')
          .where('person_id = :id OR friend_id = :id', { id: testPerson2.id })
          .execute();
      }
      if (testAccount) {
        await accountRepository.delete({ id: testAccount.id });
      }
      if (testPerson1) {
        await personRepository.delete({ id: testPerson1.id });
      }
      if (testPerson2) {
        await personRepository.delete({ id: testPerson2.id });
      }
    }
    // Reset variables
    testPerson1 = null as any;
    testPerson2 = null as any;
    testAccount = null as any;
  });

  describe('GET /persons', () => {
    it('should return list of all persons', async () => {
      const response = await request(app.getHttpServer())
        .get('/persons')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);
      const person = response.body.find((p: Person) => p.id === testPerson1.id);
      expect(person).toBeDefined();
      expect(person).toHaveProperty('name', 'Test Person 1');
    });
  });

  describe('GET /persons/:id', () => {
    it('should return person with details', async () => {
      const response = await request(app.getHttpServer())
        .get(`/persons/${testPerson1.id}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', testPerson1.id);
      expect(response.body).toHaveProperty('name', 'Test Person 1');
      expect(response.body).toHaveProperty('email');
      expect(response.body.email).toContain('test1-');
      expect(response.body).toHaveProperty('netWorth');
      expect(response.body).toHaveProperty('maxLoan');
      expect(response.body).toHaveProperty('accounts');
      expect(response.body).toHaveProperty('friends');
    });

    it('should return 404 Not Found for non-existent person', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const response = await request(app.getHttpServer())
        .get(`/persons/${fakeId}`)
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message');
    });

    it('should return 400 Bad Request for invalid UUID format', async () => {
      const response = await request(app.getHttpServer())
        .get('/persons/invalid-uuid')
        .expect(400);

      expect(response.body).toHaveProperty('statusCode', 400);
    });
  });

  describe('GET /persons/:id/friends', () => {
    it('should return friends of a person', async () => {
      if (!testPerson1 || !testPerson2) {
        return; // Skip if test data not available
      }
      const response = await request(app.getHttpServer())
        .get(`/persons/${testPerson1.id}/friends`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(1);
      expect(response.body[0]).toHaveProperty('id', testPerson2.id);
    });

    it('should return empty array for person without friends', async () => {
      const timestamp = Date.now();
      const personWithoutFriends = personRepository.create({
        name: 'Person Without Friends',
        email: `nofriends-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(personWithoutFriends);

      const response = await request(app.getHttpServer())
        .get(`/persons/${savedPerson.id}/friends`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);

      // Clean up handled by beforeEach TRUNCATE
    });

    it('should return 404 Not Found for non-existent person', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .get(`/persons/${fakeId}/friends`)
        .expect(404);
    });
  });

  describe('GET /persons/:id/max-loan', () => {
    it('should return max loan amount for a person', async () => {
      const response = await request(app.getHttpServer())
        .get(`/persons/${testPerson1.id}/max-loan`)
        .expect(200);

      expect(response.body).toHaveProperty('maxLoan');
      // maxLoan can be string (from database decimal) or number
      expect(
        typeof response.body.maxLoan === 'number' ||
          typeof response.body.maxLoan === 'string',
      ).toBe(true);
    });

    it('should return maxLoan = 0 for person without friends', async () => {
      const timestamp = Date.now();
      const personWithoutFriends = personRepository.create({
        name: 'Person Without Friends',
        email: `nofriends2-${timestamp}@example.com`,
        netWorth: 1000,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(personWithoutFriends);

      const response = await request(app.getHttpServer())
        .get(`/persons/${savedPerson.id}/max-loan`)
        .expect(200);

      expect(response.body).toHaveProperty('maxLoan');
      // maxLoan can be string "0" or number 0
      const maxLoan =
        typeof response.body.maxLoan === 'string'
          ? parseFloat(response.body.maxLoan)
          : response.body.maxLoan;
      expect(maxLoan).toBe(0);

      // Clean up handled by beforeEach TRUNCATE
    });

    it('should return 404 Not Found for non-existent person', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .get(`/persons/${fakeId}/max-loan`)
        .expect(404);
    });
  });

  afterAll(async () => {
    await app.close();
  });
});

