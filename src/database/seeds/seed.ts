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
    'Müller',
    'Schmidt',
    'Schneider',
    'Fischer',
    'Weber',
    'Meyer',
    'Wagner',
    'Becker',
    'Schulz',
    'Hoffmann',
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

  // Clear existing data (in correct order to respect foreign keys)
  console.log('Clearing existing data...');
  await transactionRepository.createQueryBuilder().delete().execute();
  await accountRepository.createQueryBuilder().delete().execute();
  // Clear friendships join table first
  await dataSource.query('DELETE FROM person_friends');
  await personRepository.createQueryBuilder().delete().execute();
  console.log('Existing data cleared');

  // Create persons
  console.log(`Creating ${numPersons} persons...`);
  const persons: Person[] = [];
  for (let i = 0; i < numPersons; i++) {
    const name = generateName();
    const email = generateEmail(name);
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
  for (const person of savedPersons) {
    for (let i = 0; i < accountsPerPerson; i++) {
      const account = accountRepository.create({
        iban: generateIBAN(),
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
    }
    // Update account balance
    account.balance = balance;
    account.lastProcessedTransactionId = null; // Will be set by Process 1
  }
  await transactionRepository.save(transactions);
  await accountRepository.save(savedAccounts);
  console.log(`${transactions.length} transactions created`);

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
  console.log(`- Transactions: ${transactions.length}`);
  console.log(`- Friendships: ${createdFriendships / 2}`);

  await dataSource.destroy();
}

// Main execution
const size = process.argv[2] as 'small' | 'medium' | 'large';

if (!size || !['small', 'medium', 'large'].includes(size)) {
  console.error('Usage: ts-node seed.ts <small|medium|large>');
  process.exit(1);
}

seed(size)
  .then(() => {
    console.log('Seeding completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error during seeding:', error);
    process.exit(1);
  });
