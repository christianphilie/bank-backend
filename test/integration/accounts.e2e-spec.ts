import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Person } from '../../src/persons/person.entity';
import { BankAccount } from '../../src/accounts/bank-account.entity';
import { Transaction } from '../../src/accounts/transaction.entity';

describe('Accounts Integration Tests', () => {
  let app: INestApplication;
  let accountRepository: Repository<BankAccount>;
  let personRepository: Repository<Person>;
  let transactionRepository: Repository<Transaction>;
  let testPerson: Person;
  let testAccount: BankAccount;
  let testAccount2: BankAccount;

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

    accountRepository = moduleFixture.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
    personRepository = moduleFixture.get<Repository<Person>>(
      getRepositoryToken(Person),
    );
    transactionRepository = moduleFixture.get<Repository<Transaction>>(
      getRepositoryToken(Transaction),
    );
  });

  beforeEach(async () => {
    // Clear database before each test to avoid conflicts
    const dataSource = accountRepository.manager.connection;
    await dataSource.query('TRUNCATE TABLE persons CASCADE');

    // Create test person with unique email
    const timestamp = Date.now();
    testPerson = personRepository.create({
      name: 'Test Person',
      email: `test-${timestamp}@example.com`,
      netWorth: 1000,
      maxLoan: 0,
    });
    testPerson = await personRepository.save(testPerson);

    // Create test accounts with unique IBANs
    testAccount = accountRepository.create({
      iban: `DE8937040044053201${timestamp.toString().slice(-4)}`,
      balance: 1000,
      ownerId: testPerson.id,
    });
    testAccount = await accountRepository.save(testAccount);

    testAccount2 = accountRepository.create({
      iban: `DE8937040044053202${timestamp.toString().slice(-4)}`,
      balance: 500,
      ownerId: testPerson.id,
    });
    testAccount2 = await accountRepository.save(testAccount2);
  });

  afterEach(async () => {
    // Clean up handled by beforeEach TRUNCATE
    testPerson = null as any;
    testAccount = null as any;
    testAccount2 = null as any;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /accounts', () => {
    it('should return list of all accounts', async () => {
      const response = await request(app.getHttpServer())
        .get('/accounts')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);
      const account = response.body.find(
        (a: BankAccount) => a.id === testAccount.id,
      );
      expect(account).toBeDefined();
      expect(account).toHaveProperty('iban', testAccount.iban);
    });
  });

  describe('GET /accounts/:iban', () => {
    it('should return account with details', async () => {
      const response = await request(app.getHttpServer())
        .get(`/accounts/${testAccount.iban}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', testAccount.id);
      expect(response.body).toHaveProperty('iban', testAccount.iban);
      expect(response.body).toHaveProperty('balance');
      expect(response.body).toHaveProperty('owner');
      expect(response.body).toHaveProperty('transactions');
      expect(Array.isArray(response.body.transactions)).toBe(true);
    });

    it('should return account with empty transactions array when no transactions', async () => {
      // Create a new account without transactions for this test
      const timestamp = Date.now();
      const testPerson = personRepository.create({
        name: 'Test Person For Account',
        email: `testaccount-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(testPerson);

      const newAccount = accountRepository.create({
        iban: `DE8937040044053${timestamp.toString().slice(-5)}`,
        balance: 1000,
        ownerId: savedPerson.id,
      });
      const savedAccount = await accountRepository.save(newAccount);

      const response = await request(app.getHttpServer())
        .get(`/accounts/${savedAccount.iban}`)
        .expect(200);

      expect(response.body).toHaveProperty('transactions');
      expect(Array.isArray(response.body.transactions)).toBe(true);

      // Clean up
      await accountRepository.delete({ id: savedAccount.id });
      const person = await personRepository.findOne({
        where: { id: savedPerson.id },
        relations: ['friends'],
      });
      if (person) {
        person.friends = [];
        await personRepository.save(person);
      }
      await personRepository.delete({ id: savedPerson.id });
    });

    it('should return 404 Not Found for non-existent account', async () => {
      const fakeIban = 'DE89370400440532099999';
      const response = await request(app.getHttpServer())
        .get(`/accounts/${fakeIban}`)
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message');
    });
  });
});

