import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Person } from '../../persons/person.entity';
import { BankAccount } from '../../accounts/bank-account.entity';

/**
 * Service for Process 2: Calculate net worth for each person.
 * Aggregates account balances per person in the database and updates
 * the Person.netWorth field. Handles persons with no accounts (sets netWorth to 0).
 */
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

  /**
   * Executes Process 2: Calculates net worth for each person.
   * Uses database aggregation (SUM(balance) GROUP BY ownerId) for performance.
   * Processes results in batches of 1000. Uses epsilon comparison to avoid
   * unnecessary updates due to floating-point precision issues.
   * @returns Object containing counts of processed persons and updated net worth values
   */
  async execute(): Promise<{
    processedPersons: number;
    updatedNetWorth: number;
  }> {
    // Aggregate net worth in database
    interface NetWorthResult {
      ownerId: string;
      netWorth: string;
    }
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
      const ownerIds: string[] = batch.map((r: NetWorthResult) => r.ownerId);

      // Fetch persons for this batch
      const persons = await this.personRepository.find({
        where: ownerIds.map((id: string) => ({ id })),
      });

      // Update net worth for each person
      for (const result of batch) {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        const ownerId = String(result.ownerId as string);
        const person = persons.find((p) => p.id === ownerId);
        if (person) {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
          const newNetWorth = parseFloat(String(result.netWorth as string));
          const currentNetWorth = parseFloat(person.netWorth.toString());

          // Compare with small epsilon to handle floating point precision issues
          // Decimal values from database might have slight rounding differences
          const epsilon = 0.01;
          if (Math.abs(currentNetWorth - newNetWorth) > epsilon) {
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
    const personsWithAccounts = new Set<string>(
      netWorthResults.map((r: NetWorthResult) => r.ownerId),
    );
    const allPersons = await this.personRepository.find();
    const personsWithoutAccounts = allPersons.filter(
      (p) => !personsWithAccounts.has(p.id),
    );

    for (const person of personsWithoutAccounts) {
      const currentNetWorth = parseFloat(person.netWorth.toString());
      const epsilon = 0.01;
      if (Math.abs(currentNetWorth) > epsilon) {
        person.netWorth = 0;
        await this.personRepository.save(person);
        updatedNetWorth++;
      }
      processedPersons++;
    }

    return { processedPersons, updatedNetWorth };
  }
}
