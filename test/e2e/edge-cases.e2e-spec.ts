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

describe('E2E Edge Case Tests', () => {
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

  describe('Szenario 4: Person ohne Konten', () => {
    it('should handle person without accounts correctly', async () => {
      // 1. Person erstellen (ohne Konten)
      const timestamp = Date.now();
      const person = personRepository.create({
        name: 'Person Without Accounts',
        email: `noaccounts-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(person);

      // 2. Process 2 ausführen → netWorth = 0
      const process2Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      // Verify person has netWorth = 0
      const personResponse = await request(app.getHttpServer())
        .get(`/persons/${savedPerson.id}`)
        .expect(200);

      expect(parseFloat(personResponse.body.netWorth.toString())).toBe(0);

      // 3. Process 3 ausführen → maxLoan basierend auf Freunden
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);
    });
  });

  describe('Szenario 5: Person ohne Freunde', () => {
    it('should handle person without friends correctly', async () => {
      // 1. Person mit Konten erstellen (ohne Freunde)
      const timestamp = Date.now();
      const person = personRepository.create({
        name: 'Person Without Friends',
        email: `nofriends-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(person);

      const account = accountRepository.create({
        iban: `DE8937040044053${timestamp.toString().slice(-5)}`,
        balance: 1000,
        ownerId: savedPerson.id,
      });
      await accountRepository.save(account);

      // 2. Process 2 ausführen → netWorth berechnet
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      // 3. Process 3 ausführen → maxLoan = 0
      const process3Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      const personResponse = await request(app.getHttpServer())
        .get(`/persons/${savedPerson.id}/max-loan`)
        .expect(200);

      expect(parseFloat(personResponse.body.maxLoan.toString())).toBe(0);
    });
  });

  describe('Szenario 6: Person mit negativem Nettovermögen', () => {
    it('should handle person with negative net worth correctly', async () => {
      // 1. Person mit Konten mit negativen Balances erstellen
      const timestamp = Date.now();
      const person = personRepository.create({
        name: 'Person With Negative Net Worth',
        email: `negative-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(person);

      const account = accountRepository.create({
        iban: `DE8937040044053${timestamp.toString().slice(-5)}`,
        balance: -5000,
        ownerId: savedPerson.id,
      });
      await accountRepository.save(account);

      // 2. Process 2 ausführen → netWorth < 0
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 2 })
        .expect(200);

      const personResponse = await request(app.getHttpServer())
        .get(`/persons/${savedPerson.id}`)
        .expect(200);

      expect(parseFloat(personResponse.body.netWorth.toString())).toBeLessThan(0);

      // 3. Process 3 ausführen → maxLoan basierend auf Freunden mit positivem netWorth
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);
    });
  });

  describe('Szenario 7: Freundschafts-Beziehungen', () => {
    it('should handle friendship relationships correctly', async () => {
      // 1. Zwei Personen als Freunde erstellen
      const timestamp = Date.now();
      const person1 = personRepository.create({
        name: 'Friend 1',
        email: `friend1-${timestamp}@example.com`,
        netWorth: 1000,
        maxLoan: 0,
      });
      const savedPerson1 = await personRepository.save(person1);

      const person2 = personRepository.create({
        name: 'Friend 2',
        email: `friend2-${timestamp}@example.com`,
        netWorth: 2000,
        maxLoan: 0,
      });
      const savedPerson2 = await personRepository.save(person2);

      // Create friendship
      const p1 = await personRepository.findOne({
        where: { id: savedPerson1.id },
        relations: ['friends'],
      });
      const p2 = await personRepository.findOne({
        where: { id: savedPerson2.id },
        relations: ['friends'],
      });
      if (p1 && p2) {
        p1.friends = [p2];
        p2.friends = [p1];
        await personRepository.save([p1, p2]);
      }

      // 2. Process 3 ausführen → beide können voneinander leihen (wenn Bedingungen erfüllt)
      await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 3 })
        .expect(200);

      // 3. Verifizieren, dass Freundschaften bidirektional sind
      const friends1 = await request(app.getHttpServer())
        .get(`/persons/${savedPerson1.id}/friends`)
        .expect(200);

      const friends2 = await request(app.getHttpServer())
        .get(`/persons/${savedPerson2.id}/friends`)
        .expect(200);

      expect(friends1.body.length).toBe(1);
      expect(friends2.body.length).toBe(1);
      expect(friends1.body[0].id).toBe(savedPerson2.id);
      expect(friends2.body[0].id).toBe(savedPerson1.id);
    });
  });

  describe('Szenario 8: Transaktionen mit Summe = 0', () => {
    it('should handle transactions with sum = 0 correctly', async () => {
      // 1. Konto mit Balance = 1000 erstellen
      const timestamp = Date.now();
      const person = personRepository.create({
        name: 'Person With Zero Sum Transactions',
        email: `zerosum-${timestamp}@example.com`,
        netWorth: 0,
        maxLoan: 0,
      });
      const savedPerson = await personRepository.save(person);

      const account = accountRepository.create({
        iban: `DE8937040044053${timestamp.toString().slice(-5)}`,
        balance: 1000,
        ownerId: savedPerson.id,
        lastProcessedTransactionId: null,
      });
      const savedAccount = await accountRepository.save(account);

      // 2. Transaktionen hinzufügen: +500, -500 (Summe = 0)
      const transaction1 = transactionRepository.create({
        accountId: savedAccount.id,
        iban: savedAccount.iban,
        otherIban: 'DE89370400440532013000',
        amount: 500,
      });
      await transactionRepository.save(transaction1);

      const transaction2 = transactionRepository.create({
        accountId: savedAccount.id,
        iban: savedAccount.iban,
        otherIban: 'DE89370400440532013001',
        amount: -500,
      });
      await transactionRepository.save(transaction2);

      // 3. Process 1 ausführen → Balance bleibt 1000, aber lastProcessedTransactionId wird aktualisiert
      const process1Response = await request(app.getHttpServer())
        .post('/webhook/process')
        .send({ processId: 1 })
        .expect(200);

      // 4. updatedBalances = 0 (weil Balance sich nicht geändert hat)
      expect(process1Response.body.results.process1.updatedBalances).toBe(0);

      // 5. processedTransactions = 2 (weil 2 Transaktionen verarbeitet wurden)
      expect(process1Response.body.results.process1.processedTransactions).toBe(2);

      // Verify balance is still 1000
      const accountResponse = await request(app.getHttpServer())
        .get(`/accounts/${savedAccount.iban}`)
        .expect(200);

      expect(parseFloat(accountResponse.body.balance.toString())).toBe(1000);
    });
  });
});

