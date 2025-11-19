import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Person } from '../../../entities/person.entity';
import { BankAccount } from '../../../entities/bank-account.entity';

@Injectable()
export class Process2Service {
  private readonly BATCH_SIZE = 1000;

  constructor(
    @InjectRepository(Person)
    private personRepository: Repository<Person>,
    @InjectRepository(BankAccount)
    private accountRepository: Repository<BankAccount>,
    private dataSource: DataSource,
  ) {}

  async execute(): Promise<{ processedPersons: number; updatedNetWorth: number }> {
    // Aggregate net worth in database
    const netWorthResults = await this.accountRepository
      .createQueryBuilder('account')
      .select('account.ownerId', 'ownerId')
      .addSelect('COALESCE(SUM(account.balance), 0)', 'netWorth')
      .groupBy('account.ownerId')
      .getRawMany();

    let processedPersons = 0;
    let updatedNetWorth = 0;

    // Process in batches
    for (let i = 0; i < netWorthResults.length; i += this.BATCH_SIZE) {
      const batch = netWorthResults.slice(i, i + this.BATCH_SIZE);
      const ownerIds = batch.map((r) => r.ownerId);

      // Fetch persons for this batch
      const persons = await this.personRepository.find({
        where: ownerIds.map((id) => ({ id })),
      });

      // Update net worth for each person
      for (const result of batch) {
        const person = persons.find((p) => p.id === result.ownerId);
        if (person) {
          const newNetWorth = parseFloat(result.netWorth);
          if (parseFloat(person.netWorth.toString()) !== newNetWorth) {
            person.netWorth = newNetWorth;
            updatedNetWorth++;
          }
          processedPersons++;
        }
      }

      // Save batch
      await this.personRepository.save(persons);
    }

    // Handle persons with no accounts (set netWorth to 0)
    const personsWithAccounts = new Set(netWorthResults.map((r) => r.ownerId));
    const allPersons = await this.personRepository.find();
    const personsWithoutAccounts = allPersons.filter(
      (p) => !personsWithAccounts.has(p.id),
    );

    for (const person of personsWithoutAccounts) {
      if (parseFloat(person.netWorth.toString()) !== 0) {
        person.netWorth = 0;
        await this.personRepository.save(person);
        updatedNetWorth++;
      }
      processedPersons++;
    }

    return { processedPersons, updatedNetWorth };
  }
}
