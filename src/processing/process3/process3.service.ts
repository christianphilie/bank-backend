import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Person } from '../../persons/person.entity';
import { BankAccount } from '../../accounts/bank-account.entity';

/**
 * Service for Process 3: Calculate maximum loan amount for each person.
 * Calculates the maximum amount a person can borrow from their friends.
 * Only friends with positive netWorth can lend money, and only if they have
 * more than the person. Uses netWorth values calculated by Process 2.
 */
@Injectable()
export class Process3Service {
  private readonly BATCH_SIZE = 1000;

  constructor(
    @InjectRepository(Person)
    private personRepository: Repository<Person>,
    @InjectRepository(BankAccount)
    private accountRepository: Repository<BankAccount>,
    private dataSource: DataSource,
  ) {}

  /**
   * Executes Process 3: Calculates maximum loan amount for each person.
   * Processes persons in batches of 1000. For each person, calculates the sum
   * of loanable amounts from friends. Uses epsilon comparison to avoid unnecessary
   * updates due to floating-point precision issues.
   * @returns Object containing counts of processed persons and updated max loan values
   */
  async execute(): Promise<{
    processedPersons: number;
    updatedMaxLoan: number;
  }> {
    let processedPersons = 0;
    let updatedMaxLoan = 0;
    let offset = 0;

    while (true) {
      // Fetch batch of persons with friends
      const persons = await this.personRepository.find({
        take: this.BATCH_SIZE,
        skip: offset,
        order: { id: 'ASC' },
        relations: ['friends'],
      });

      if (persons.length === 0) {
        break;
      }

      // Process each person in the batch
      for (const person of persons) {
        const maxLoan = await this.calculateMaxLoan(person);
        const currentMaxLoan = parseFloat(person.maxLoan.toString());

        // Compare with small epsilon to handle floating point precision issues
        // Decimal values from database might have slight rounding differences
        const epsilon = 0.01;
        if (Math.abs(currentMaxLoan - maxLoan) > epsilon) {
          person.maxLoan = maxLoan;
          updatedMaxLoan++;
        }
        processedPersons++;
      }

      // Save batch
      await this.personRepository.save(persons);

      offset += this.BATCH_SIZE;

      // If we got less than batch size, we're done
      if (persons.length < this.BATCH_SIZE) {
        break;
      }
    }

    return { processedPersons, updatedMaxLoan };
  }

  private async calculateMaxLoan(person: Person): Promise<number> {
    if (!person.friends || person.friends.length === 0) {
      return 0;
    }

    // Get person's total balance (netWorth)
    const personBalance = parseFloat(person.netWorth.toString());

    // Get friends in a single optimized query (netWorth already calculated by Process 2)
    const friendIds = person.friends.map((f) => f.id);
    const friends = await this.personRepository.find({
      where: friendIds.map((id) => ({ id })),
    });

    let maxLoan = 0;

    for (const friend of friends) {
      // Use netWorth (already calculated by Process 2)
      const friendBalance = parseFloat(friend.netWorth.toString());

      // Friend must have positive netWorth to be able to lend money
      // And friend must have more than person
      if (friendBalance > 0 && friendBalance > personBalance) {
        // Can borrow the difference, but not more than what the friend actually has
        const loanableAmount = Math.min(
          friendBalance - personBalance,
          friendBalance,
        );
        maxLoan += loanableAmount;
      }
    }

    return maxLoan;
  }
}
