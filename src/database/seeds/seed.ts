import { DataSource } from 'typeorm';
import { Person } from '../../persons/person.entity';
import { BankAccount } from '../../accounts/bank-account.entity';
import { Transaction } from '../../accounts/transaction.entity';
import { config } from 'dotenv';

config();

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'bankuser',
  password: process.env.DB_PASSWORD || 'bankpass',
  database: process.env.DB_DATABASE || 'bankdb',
  entities: [Person, BankAccount, Transaction],
  synchronize: false,
});

// IBAN Generator
function generateIBAN(): string {
  const countryCode = 'DE';
  const checkDigits = Math.floor(Math.random() * 90 + 10).toString();
  const bankCode = Math.floor(Math.random() * 90000000 + 10000000).toString();
  const accountNumber = Math.floor(
    Math.random() * 9000000000 + 1000000000,
  ).toString();
  return `${countryCode}${checkDigits}${bankCode}${accountNumber}`;
}

// Name Generator
function generateName(): string {
  const firstNames = [
    'Christian',
    'Max',
    'Anna',
    'Tom',
    'Lisa',
    'Paul',
    'Sarah',
    'Felix',
    'Emma',
    'Jonas',
    'Marie',
    'Lukas',
    'Sophie',
    'Noah',
    'Hannah',
    'Ben',
    'Mia',
    'Finn',
    'Lena',
    'Leon',
    'Emily',
    'Julian',
    'Laura',
    'David',
    'Julia',
    'Tim',
    'Lea',
    'Moritz',
    'Amelie',
    'Niklas',
    'Clara',
  ];
  const lastNames = [
    'Hoffmann',
    'Müller',
    'Schmidt',
    'Schneider',
    'Fischer',
    'Weber',
    'Meyer',
    'Wagner',
    'Becker',
    'Schulz',
    'Schäfer',
    'Koch',
    'Bauer',
    'Richter',
    'Klein',
    'Wolf',
    'Schröder',
    'Neumann',
    'Schwarz',
    'Zimmermann',
  ];
  return `${firstNames[Math.floor(Math.random() * firstNames.length)]} ${lastNames[Math.floor(Math.random() * lastNames.length)]}`;
}

// Email Generator
function generateEmail(name: string): string {
  const normalizedName = name.toLowerCase().replace(/\s+/g, '.');
  const domains = ['example.com', 'test.de', 'demo.org', 'sample.net'];
  return `${normalizedName}@${domains[Math.floor(Math.random() * domains.length)]}`;
}

async function seed(size: 'small' | 'medium' | 'large') {
  console.log(`Starting seed with size: ${size}`);

  const config = {
    small: {
      persons: 10,
      accountsPerPerson: 2,
      transactionsPerAccount: 50,
      friendships: 15,
    },
    medium: {
      persons: 100,
      accountsPerPerson: 2,
      transactionsPerAccount: 100,
      friendships: 150,
    },
    large: {
      persons: 5000,
      accountsPerPerson: 2,
      transactionsPerAccount: 100,
      friendships: 7500,
    },
  };

  const {
    persons: numPersons,
    accountsPerPerson,
    transactionsPerAccount,
    friendships,
  } = config[size];

  await dataSource.initialize();
  console.log('Database connection established');

  const personRepository = dataSource.getRepository(Person);
  const accountRepository = dataSource.getRepository(BankAccount);
  const transactionRepository = dataSource.getRepository(Transaction);

  // Clear existing data
  // Use TRUNCATE CASCADE for much faster deletion, especially for large datasets
  // CASCADE automatically handles dependent tables (transactions, person_friends)
  console.log('Clearing existing data...');
  // TRUNCATE CASCADE will automatically delete dependent rows in related tables
  await dataSource.query('TRUNCATE TABLE persons CASCADE');
  console.log('Existing data cleared');

  // Create persons
  console.log(`Creating ${numPersons} persons...`);
  const persons: Person[] = [];
  const usedEmails = new Set<string>();
  for (let i = 0; i < numPersons; i++) {
    const name = generateName();
    let email = generateEmail(name);
    // Ensure unique email by adding a number if needed
    let counter = 1;
    while (usedEmails.has(email)) {
      const normalizedName = name.toLowerCase().replace(/\s+/g, '.');
      const domains = ['example.com', 'test.de', 'demo.org', 'sample.net'];
      const domain = domains[Math.floor(Math.random() * domains.length)];
      email = `${normalizedName}${counter}@${domain}`;
      counter++;
    }
    usedEmails.add(email);
    const person = personRepository.create({
      name,
      email,
      netWorth: 0,
      maxLoan: 0,
    });
    persons.push(person);
  }
  const savedPersons = await personRepository.save(persons);
  console.log(`${savedPersons.length} persons created`);

  // Create bank accounts
  console.log(`Creating bank accounts (${accountsPerPerson} per person)...`);
  const accounts: BankAccount[] = [];
  const usedIbans = new Set<string>();
  for (const person of savedPersons) {
    for (let i = 0; i < accountsPerPerson; i++) {
      let iban = generateIBAN();
      // Ensure unique IBAN
      let attempts = 0;
      while (usedIbans.has(iban) && attempts < 100) {
        iban = generateIBAN();
        attempts++;
      }
      if (usedIbans.has(iban)) {
        throw new Error(
          `Failed to generate unique IBAN after ${attempts} attempts`,
        );
      }
      usedIbans.add(iban);
      const account = accountRepository.create({
        iban,
        balance: 0,
        lastProcessedTransactionId: null,
        owner: person,
        ownerId: person.id,
      });
      accounts.push(account);
    }
  }
  const savedAccounts = await accountRepository.save(accounts);
  console.log(`${savedAccounts.length} bank accounts created`);

  // Create transactions
  console.log(
    `Creating transactions (${transactionsPerAccount} per account)...`,
  );
  const transactions: Transaction[] = [];
  const BATCH_SIZE = 1000; // Save in batches to avoid PostgreSQL parameter limit
  let totalTransactions = 0;
  for (const account of savedAccounts) {
    let balance = 0;
    for (let i = 0; i < transactionsPerAccount; i++) {
      const amount = Math.random() * 2000 - 1000; // Random amount between -1000 and 1000
      balance += amount;
      const transaction = transactionRepository.create({
        accountId: account.id,
        iban: account.iban,
        otherIban: generateIBAN(),
        amount,
        createdAt: new Date(
          Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
        ), // Random date within last 30 days
      });
      transactions.push(transaction);
      totalTransactions++;

      // Save in batches to avoid PostgreSQL parameter limit
      if (transactions.length >= BATCH_SIZE) {
        await transactionRepository.save(transactions);
        transactions.length = 0; // Clear array
      }
    }
    // Update account balance
    account.balance = balance;
    account.lastProcessedTransactionId = null; // Will be set by Process 1
  }
  // Save remaining transactions
  if (transactions.length > 0) {
    await transactionRepository.save(transactions);
  }
  await accountRepository.save(savedAccounts);
  console.log(`${totalTransactions} transactions created`);

  // Create friendships (bidirectional)
  console.log(`Creating ${friendships} friendships...`);
  let createdFriendships = 0;
  const friendshipMap = new Map<string, Set<string>>();

  for (const person of savedPersons) {
    friendshipMap.set(person.id, new Set());
  }

  while (createdFriendships < friendships) {
    const person1 =
      savedPersons[Math.floor(Math.random() * savedPersons.length)];
    const person2 =
      savedPersons[Math.floor(Math.random() * savedPersons.length)];

    if (person1.id !== person2.id) {
      const person1Friends = friendshipMap.get(person1.id)!;
      const person2Friends = friendshipMap.get(person2.id)!;

      if (!person1Friends.has(person2.id) && !person2Friends.has(person1.id)) {
        person1Friends.add(person2.id);
        person2Friends.add(person1.id);
        createdFriendships += 2; // Bidirectional

        // Add to TypeORM ManyToMany relationship
        if (!person1.friends) {
          person1.friends = [];
        }
        if (!person2.friends) {
          person2.friends = [];
        }
        person1.friends.push(person2);
        person2.friends.push(person1);
      }
    }
  }

  // Save friendships
  await personRepository.save(savedPersons);
  console.log(
    `${createdFriendships} friendship relationships created (${createdFriendships / 2} bidirectional)`,
  );

  console.log(`\nSeed completed successfully!`);
  console.log(`- Persons: ${savedPersons.length}`);
  console.log(`- Bank Accounts: ${savedAccounts.length}`);
  console.log(`- Transactions: ${totalTransactions}`);
  console.log(`- Friendships: ${createdFriendships / 2}`);

  await dataSource.destroy();
}

// Function to add only new transactions (for testing nightly processing)
async function addTransactionsOnly(size: 'small' | 'medium' | 'large') {
  console.log(`Adding new transactions with size: ${size}`);

  const config = {
    small: {
      transactionsPerAccount: 50,
    },
    medium: {
      transactionsPerAccount: 100,
    },
    large: {
      transactionsPerAccount: 100,
    },
  };

  const { transactionsPerAccount } = config[size];

  await dataSource.initialize();
  console.log('Database connection established');

  const accountRepository = dataSource.getRepository(BankAccount);
  const transactionRepository = dataSource.getRepository(Transaction);

  // Get all existing accounts
  const accounts = await accountRepository.find();
  if (accounts.length === 0) {
    console.error('No accounts found. Please run seed first.');
    await dataSource.destroy();
    process.exit(1);
  }

  console.log(
    `Found ${accounts.length} accounts. Adding ${transactionsPerAccount} transactions per account...`,
  );

  // Create transactions
  const transactions: Transaction[] = [];
  const BATCH_SIZE = 1000; // Save in batches to avoid PostgreSQL parameter limit
  let totalTransactions = 0;

  for (const account of accounts) {
    let balance = parseFloat(account.balance.toString());
    for (let i = 0; i < transactionsPerAccount; i++) {
      const amount = Math.random() * 2000 - 1000; // Random amount between -1000 and 1000
      balance += amount;
      const transaction = transactionRepository.create({
        accountId: account.id,
        iban: account.iban,
        otherIban: generateIBAN(),
        amount,
        createdAt: new Date(
          Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
        ), // Random date within last 30 days
      });
      transactions.push(transaction);
      totalTransactions++;

      // Save in batches to avoid PostgreSQL parameter limit
      if (transactions.length >= BATCH_SIZE) {
        await transactionRepository.save(transactions);
        transactions.length = 0; // Clear array
      }
    }
    // Update account balance (but don't update lastProcessedTransactionId - that's what Process 1 will do)
    account.balance = balance;
  }

  // Save remaining transactions
  if (transactions.length > 0) {
    await transactionRepository.save(transactions);
  }
  // Update account balances
  await accountRepository.save(accounts);

  console.log(`\n${totalTransactions} new transactions added successfully!`);
  console.log(
    `Account balances updated (but lastProcessedTransactionId not updated - Process 1 will handle this)`,
  );

  await dataSource.destroy();
}

// Main execution
const mode = process.argv[2] as 'seed' | 'add-transactions';
const size = process.argv[3] as 'small' | 'medium' | 'large';

if (mode === 'add-transactions') {
  if (!size || !['small', 'medium', 'large'].includes(size)) {
    console.error(
      'Usage: ts-node seed.ts add-transactions <small|medium|large>',
    );
    process.exit(1);
  }
  addTransactionsOnly(size)
    .then(() => {
      console.log('Transaction addition completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Error during transaction addition:', error);
      process.exit(1);
    });
} else {
  // Default to seed mode for backward compatibility
  const seedSize =
    mode && ['small', 'medium', 'large'].includes(mode)
      ? (mode as 'small' | 'medium' | 'large')
      : size;

  if (!seedSize || !['small', 'medium', 'large'].includes(seedSize)) {
    console.error('Usage: ts-node seed.ts [seed] <small|medium|large>');
    console.error(
      '   or: ts-node seed.ts add-transactions <small|medium|large>',
    );
    process.exit(1);
  }

  seed(seedSize)
    .then(() => {
      console.log('Seeding completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Error during seeding:', error);
      process.exit(1);
    });
}
