import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Person } from './person.entity';

/**
 * Service for managing person-related operations.
 * Provides methods to query persons, their friends, and max loan amounts.
 */
@Injectable()
export class PersonsService {
  constructor(
    @InjectRepository(Person)
    private personsRepository: Repository<Person>,
  ) {}

  /**
   * Retrieves all persons with their accounts and friends.
   * @returns Array of all persons
   */
  async findAll(): Promise<Person[]> {
    return await this.personsRepository.find({
      relations: ['accounts', 'friends'],
    });
  }

  /**
   * Retrieves a person by ID with their accounts and friends.
   * @param id - UUID of the person
   * @returns Person entity with accounts and friends
   * @throws NotFoundException if person is not found
   */
  async findOne(id: string): Promise<Person> {
    const person = await this.personsRepository.findOne({
      where: { id },
      relations: ['accounts', 'friends'],
    });

    if (!person) {
      throw new NotFoundException(`Person with ID ${id} not found`);
    }

    return person;
  }

  /**
   * Retrieves all friends of a person.
   * Friendships are bidirectional - if A is friend of B, then B is also friend of A.
   * @param id - UUID of the person
   * @returns Array of friend persons
   * @throws NotFoundException if person is not found
   */
  async getFriends(id: string): Promise<Person[]> {
    const person = await this.personsRepository.findOne({
      where: { id },
      relations: ['friends'],
    });

    if (!person) {
      throw new NotFoundException(`Person with ID ${id} not found`);
    }

    return person.friends || [];
  }

  /**
   * Retrieves the maximum loan amount for a person.
   * This value is calculated by Process 3 and stored in the person entity.
   * @param id - UUID of the person
   * @returns Object containing the maxLoan amount
   * @throws NotFoundException if person is not found
   */
  async getMaxLoan(id: string): Promise<{ maxLoan: number }> {
    const person = await this.findOne(id);
    return { maxLoan: person.maxLoan };
  }
}
