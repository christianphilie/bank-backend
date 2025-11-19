import { Repository } from 'typeorm';
import { Person } from '../../src/persons/person.entity';
import { BankAccount } from '../../src/accounts/bank-account.entity';
import { Transaction } from '../../src/accounts/transaction.entity';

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
  ];
  return `${firstNames[Math.floor(Math.random() * firstNames.length)]} ${lastNames[Math.floor(Math.random() * lastNames.length)]}`;
}

// Email Generator
function generateEmail(name: string, counter = 0): string {
  const normalizedName = name.toLowerCase().replace(/\s+/g, '.');
  const domains = ['example.com', 'test.de', 'demo.org', 'sample.net'];
  const domain = domains[Math.floor(Math.random() * domains.length)];
  return counter > 0
    ? `${normalizedName}${counter}@${domain}`
    : `${normalizedName}@${domain}`;
}

export async function seedTestData(
  personRepository: Repository<Person>,
  accountRepository: Repository<BankAccount>,
  transactionRepository: Repository<Transaction>,
  size: 'small' | 'medium' | 'large' = 'small',
) {
  const config = {
    small: {
      persons: 10,
      accountsPerPerson: 2,
      transactionsPerAccount: 25,
      friendships: 8,
    },
    medium: {
      persons: 100,
      accountsPerPerson: 2,
      transactionsPerAccount: 50,
      friendships: 75,
    },
    large: {
      persons: 5000,
      accountsPerPerson: 3,
      transactionsPerAccount: 100,
      friendships: 3750,
    },
  };

  const {
    persons: numPersons,
    accountsPerPerson,
    transactionsPerAccount,
    friendships,
  } = config[size];

  // Create persons
  const persons: Person[] = [];
  const usedEmails = new Set<string>();
  for (let i = 0; i < numPersons; i++) {
    const name = generateName();
    let email = generateEmail(name);
    let counter = 1;
    while (usedEmails.has(email)) {
      email = generateEmail(name, counter);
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

  // Create bank accounts
  const accounts: BankAccount[] = [];
  const usedIbans = new Set<string>();
  for (const person of savedPersons) {
    for (let i = 0; i < accountsPerPerson; i++) {
      let iban = generateIBAN();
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
        ownerId: person.id,
      });
      accounts.push(account);
    }
  }
  const savedAccounts = await accountRepository.save(accounts);

  // Create transactions
  const transactions: Transaction[] = [];
  const BATCH_SIZE = 1000;
  for (const account of savedAccounts) {
    let balance = 0;
    for (let i = 0; i < transactionsPerAccount; i++) {
      const amount = Math.random() * 2000 - 1000;
      balance += amount;
      const transaction = transactionRepository.create({
        accountId: account.id,
        iban: account.iban,
        otherIban: generateIBAN(),
        amount,
        createdAt: new Date(
          Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
        ),
      });
      transactions.push(transaction);

      if (transactions.length >= BATCH_SIZE) {
        await transactionRepository.save(transactions);
        transactions.length = 0;
      }
    }
    // Update balance after all transactions are created
    account.balance = balance;
  }
  if (transactions.length > 0) {
    await transactionRepository.save(transactions);
  }
  await accountRepository.save(savedAccounts);

  // Create friendships
  const friendshipsCreated = new Set<string>();
  let friendshipCount = 0;
  while (friendshipCount < friendships) {
    const person1 =
      savedPersons[Math.floor(Math.random() * savedPersons.length)];
    const person2 =
      savedPersons[Math.floor(Math.random() * savedPersons.length)];
    if (person1.id !== person2.id) {
      const friendshipKey = [person1.id, person2.id].sort().join('-');
      if (!friendshipsCreated.has(friendshipKey)) {
        const p1 = await personRepository.findOne({
          where: { id: person1.id },
          relations: ['friends'],
        });
        const p2 = await personRepository.findOne({
          where: { id: person2.id },
          relations: ['friends'],
        });
        if (p1 && p2) {
          if (!p1.friends) p1.friends = [];
          if (!p2.friends) p2.friends = [];
          if (!p1.friends.find((f) => f.id === p2.id)) {
            p1.friends.push(p2);
          }
          if (!p2.friends.find((f) => f.id === p1.id)) {
            p2.friends.push(p1);
          }
          await personRepository.save([p1, p2]);
          friendshipsCreated.add(friendshipKey);
          friendshipCount++;
        }
      }
    }
  }

  return { persons: savedPersons, accounts: savedAccounts };
}

export async function addTestTransactions(
  accountRepository: Repository<BankAccount>,
  transactionRepository: Repository<Transaction>,
  size: 'small' | 'medium' | 'large' = 'small',
) {
  const config = {
    small: { transactionsPerAccount: 25 },
    medium: { transactionsPerAccount: 50 },
    large: { transactionsPerAccount: 100 },
  };

  const { transactionsPerAccount } = config[size];
  const accounts = await accountRepository.find();

  const transactions: Transaction[] = [];
  const BATCH_SIZE = 1000;

  for (const account of accounts) {
    let balance = parseFloat(account.balance.toString());
    for (let i = 0; i < transactionsPerAccount; i++) {
      const amount = Math.random() * 2000 - 1000;
      balance += amount;
      const transaction = transactionRepository.create({
        accountId: account.id,
        iban: account.iban,
        otherIban: generateIBAN(),
        amount,
        createdAt: new Date(
          Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
        ),
      });
      transactions.push(transaction);

      if (transactions.length >= BATCH_SIZE) {
        await transactionRepository.save(transactions);
        transactions.length = 0;
      }
    }
    // Update balance after all transactions are created
    account.balance = balance;
  }

  if (transactions.length > 0) {
    await transactionRepository.save(transactions);
  }
  await accountRepository.save(accounts);
}
