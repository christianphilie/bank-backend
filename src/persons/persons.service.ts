import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Person } from './person.entity';

@Injectable()
export class PersonsService {
  constructor(
    @InjectRepository(Person)
    private personsRepository: Repository<Person>,
  ) {}

  async findAll(): Promise<Person[]> {
    return await this.personsRepository.find({
      relations: ['accounts', 'friends'],
    });
  }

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

  async getMaxLoan(id: string): Promise<{ maxLoan: number }> {
    const person = await this.findOne(id);
    return { maxLoan: person.maxLoan };
  }
}
