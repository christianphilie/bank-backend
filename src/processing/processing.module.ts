import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcessingController } from './processing.controller';
import { ProcessingService } from './processing.service';
import { Process1Service } from './process1/process1.service';
import { Process2Service } from './process2/process2.service';
import { Process3Service } from './process3/process3.service';
import { Person } from '../persons/person.entity';
import { BankAccount } from '../accounts/bank-account.entity';
import { Transaction } from '../accounts/transaction.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Person, BankAccount, Transaction])],
  controllers: [ProcessingController],
  providers: [
    ProcessingService,
    Process1Service,
    Process2Service,
    Process3Service,
  ],
})
export class ProcessingModule {}
