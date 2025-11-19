import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { DataSource } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Person } from '../../src/persons/person.entity';
import { BankAccount } from '../../src/accounts/bank-account.entity';
import { Transaction } from '../../src/accounts/transaction.entity';
import { seedTestData, addTestTransactions } from './test-helpers';

describe('E2E Workflow Tests', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let personRepository: Repository<Person>;
  let accountRepository: Repository<BankAccount>;
  let transactionRepository: Repository<Transaction>;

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

    dataSource = moduleFixture.get<DataSource>(DataSource);
    personRepository = moduleFixture.get<Repository<Person>>(
      getRepositoryToken(Person),
    );
    accountRepository = moduleFixture.get<Repository<BankAccount>>(
      getRepositoryToken(BankAccount),
    );
    transactionRepository = moduleFixture.get<Repository<Transaction>>(
      getRepositoryToken(Transaction),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Clear database before each test
    await dataSource.query('TRUNCATE TABLE persons CASCADE');
  });

  describe('Szenario 1: Neue Transaktionen verarbeiten', () => {
    it('should process new transactions correctly', async () => {
      // 1. Seed-Daten erstellen (small)
      await seedTestData(
        personRepository,
        accountRepository,
        transactionRepository,
        'small',
      );

      // 2. Process 1 ausführen → Kontostände aktualisieren
      const process1Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 1 })
        .expect(200);

      expect(
        process1Response.body.results.process1.processedAccounts,
      ).toBeGreaterThan(0);

      expect(
        process1Response.body.results.process1.processedTransactions,
      ).toBeGreaterThan(0);

      // 3. Process 2 ausführen → Nettovermögen berechnen
      const process2Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      expect(
        process2Response.body.results.process2.processedPersons,
      ).toBeGreaterThan(0);

      // 4. Process 3 ausführen → Maximaler Leihbetrag berechnen
      const process3Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      expect(
        process3Response.body.results.process3.processedPersons,
      ).toBeGreaterThan(0);

      // 5. Neue Transaktionen hinzufügen
      await addTestTransactions(
        accountRepository,
        transactionRepository,
        'small',
      );

      // 6. Process 1 erneut ausführen → nur neue Transaktionen verarbeiten
      const process1Response2 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 1 })
        .expect(200);

      expect(
        process1Response2.body.results.process1.processedTransactions,
      ).toBeGreaterThan(0);

      // 7. Process 2 erneut ausführen → Nettovermögen aktualisieren
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      // 8. Process 3 erneut ausführen → Maximaler Leihbetrag aktualisieren
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);
    }, 60000);
  });

  describe('Szenario 2: Sequenzielle Ausführung', () => {
    it('should execute processes sequentially when processId = 3', async () => {
      // 1. Seed-Daten erstellen
      await seedTestData(
        personRepository,
        accountRepository,
        transactionRepository,
        'small',
      );

      // 2. Process 3 direkt ausführen → führt automatisch 1 und 2 aus
      const response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      // 3. Verifizieren, dass alle drei Prozesse ausgeführt wurden
      expect(response.body.executedProcesses).toEqual([1, 2, 3]);
      expect(response.body.results).toHaveProperty('process1');
      expect(response.body.results).toHaveProperty('process2');
      expect(response.body.results).toHaveProperty('process3');

      // 4. Verifizieren, dass Ergebnisse korrekt sind
      expect(response.body.results.process1.processedAccounts).toBeGreaterThan(
        0,
      );
      expect(response.body.results.process2.processedPersons).toBeGreaterThan(
        0,
      );
      expect(response.body.results.process3.processedPersons).toBeGreaterThan(
        0,
      );
    }, 60000);
  });

  describe('Szenario 3: Idempotenz', () => {
    it('should be idempotent when executed multiple times', async () => {
      // 1. Seed-Daten erstellen
      await seedTestData(
        personRepository,
        accountRepository,
        transactionRepository,
        'small',
      );

      // 2. Process 1 ausführen → updatedBalances > 0
      const process1Response1 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 1 })
        .expect(200);

      expect(
        process1Response1.body.results.process1.updatedBalances,
      ).toBeGreaterThan(0);

      // 3. Process 1 erneut ausführen → updatedBalances = 0
      const process1Response2 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 1 })
        .expect(200);

      expect(process1Response2.body.results.process1.updatedBalances).toBe(0);

      // 4. Process 2 ausführen → updatedNetWorth > 0
      const process2Response1 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      expect(
        process2Response1.body.results.process2.updatedNetWorth,
      ).toBeGreaterThan(0);

      // 5. Process 2 erneut ausführen → updatedNetWorth = 0
      const process2Response2 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      expect(process2Response2.body.results.process2.updatedNetWorth).toBe(0);

      // 6. Process 3 ausführen → updatedMaxLoan > 0
      const process3Response1 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      expect(
        process3Response1.body.results.process3.updatedMaxLoan,
      ).toBeGreaterThan(0);

      // 7. Process 3 erneut ausführen → updatedMaxLoan = 0
      const process3Response2 = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      expect(process3Response2.body.results.process3.updatedMaxLoan).toBe(0);
    }, 60000);
  });
});
