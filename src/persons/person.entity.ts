import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { BankAccount } from '../accounts/bank-account.entity';

@Entity('persons')
export class Person {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  netWorth: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  maxLoan: number;

  @OneToMany(() => BankAccount, (account) => account.owner)
  accounts: BankAccount[];

  @ManyToMany(() => Person, (person) => person.friends)
  @JoinTable({
    name: 'person_friends',
    joinColumn: { name: 'person_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'friend_id', referencedColumnName: 'id' },
  })
  friends: Person[];
}

