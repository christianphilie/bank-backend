import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Person } from '../persons/person.entity';
import { Transaction } from './transaction.entity';

@Entity('bank_accounts')
@Index(['ownerId'])
@Index(['iban'], { unique: true })
export class BankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 34, unique: true })
  iban: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  balance: number;

  @Column({ type: 'bigint', nullable: true })
  lastProcessedTransactionId: number | null;

  @Column({ type: 'uuid', name: 'owner_id' })
  ownerId: string;

  @ManyToOne(() => Person, (person) => person.accounts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: Person;

  @OneToMany(() => Transaction, (transaction) => transaction.account)
  transactions: Transaction[];
}

