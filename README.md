# Bank Backend

## Overview

This backend application serves the automated processing of banking data for a large number of users. It provides three sequential processes to calculate and update current financial information.

**Main Purpose**: The application processes new bank transactions, calculates the net total assets of each person, and determines the maximum amount of money a person can borrow from their friends.

**The Three Processes**:
1. **Balance Update**: Updates the balances of all bank accounts based on new transactions that have been added since the last processing run.
2. **Net Worth Calculation**: Calculates the total assets for each person (sum of all their account balances) and stores it for fast queries.
3. **Maximum Loan Amount**: Determines for each person the maximum amount they can borrow from their friends, based on their available assets.

The three processes are triggered via a webhook endpoint and must be executed sequentially, as each process requires the results of the previous one. The application also provides REST API endpoints for querying person and banking data as well as determining loan amounts.

## Tech-Stack

- **Framework**: NestJS
- **ORM**: TypeORM
- **Datenbank**: PostgreSQL 16
- **API-Dokumentation**: Swagger/OpenAPI
- **Container**: Docker Compose
- **Paketmanager**: Yarn

## Features

- **Person Management**: Query persons with friendship relationships, net worth, and maximum loan amounts
- **Bank Account Management**: Query accounts and transactions
- **Automatic Processes**: 
  - Process 1: Balance update based on new transactions
  - Process 2: Net worth calculation per person
  - Process 3: Maximum loan amount from friends
- **Webhook Endpoint**: Execution of processes via HTTP webhook with sequential execution
- **Mock Data**: Seeder with three size levels for testing
- **Comprehensive Tests**: Unit tests, integration tests, and E2E tests

## Prerequisites

- Node.js (v18 or higher)
- Yarn
- Docker and Docker Compose

## Installation

1. **Clone repository**
   ```bash
   git clone <repository-url>
   cd bank-backend
   ```

2. **Install dependencies**
   ```bash
   yarn install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   
   The default configuration in `.env` should be sufficient for local development.

4. **Start PostgreSQL**
   ```bash
   docker-compose up -d
   ```

5. **Synchronize database model**
   ```bash
   yarn start
   ```
   
   The application starts and TypeORM automatically synchronizes the database model. Once the message "Application is running on: http://localhost:3000" appears, you can stop the application with `Ctrl+C`. The database model is now created and ready for seeding.

6. **Insert mock data (optional)**
   ```bash
   # Small: 10 persons, 20 accounts, 500 transactions, 15 friendships
   yarn seed:small
   
   # Medium: 100 persons, 200 accounts, 10,000 transactions, 500 friendships
   yarn seed:medium
   
   # Large: 5,000 persons, 15,000 accounts, 1,500,000 transactions, 7,500 friendships
   yarn seed:large
   
   # Add only new transactions (for testing nightly processing)
   yarn seed:add-transactions:small   # 25 transactions per account
   yarn seed:add-transactions:medium   # 50 transactions per account
   yarn seed:add-transactions:large    # 100 transactions per account
   ```

7. **Start application**
   ```bash
   # Development Mode
   yarn start:dev
   
   # Production Build
   yarn build
   yarn start:prod
   ```

The application runs by default on `http://localhost:3000`.

## API Documentation

After starting the application, the Swagger UI is available at the following URL:

**http://localhost:3000/api**

Here you can interactively test all endpoints.

## API Endpoints

### Persons

- `GET /persons` - List all persons
- `GET /persons/:id` - Person with accounts, net worth, and maxLoan
- `GET /persons/:id/friends` - Friends of a person
- `GET /persons/:id/max-loan` - Maximum loan amount from friends

### Bank Accounts

- `GET /accounts` - List all accounts
- `GET /accounts/:iban` - Account details with transactions

### Webhook / Process Execution

- `POST /webhook/process` - Executes processes
  - Body: `{ "processId": 1-3 }`
  - Executes processes 1 through `processId` sequentially
  - Example: `processId: 3` executes process 1, 2, and 3
- `GET /webhook/status` - Processing status

## Processes

### Process 1: Balance Update

Updates the balances of all bank accounts based on new transactions.

- Uses `lastProcessedTransactionId` per account for efficient identification of new transactions
- Batch processing: 1000 accounts per batch
- Atomic updates with TypeORM Transactions
- Uses index `(iban, id)` on Transactions for performance
- **Transactions without assigned account**: Transactions with IBANs that cannot be assigned to an existing account are ignored (not processed)

### Process 2: Net Worth Calculation

Calculates the net worth of each person (sum of all account balances).

- Database aggregation: `SUM(balance) GROUP BY ownerId`
- Batch processing: 1000 persons per batch
- Stores result in `Person.netWorth` for performance

### Process 3: Maximum Loan Amount

Calculates the maximum amount a person can borrow from their friends.

- **Loan Definition**: 
  - A friend can only lend money if they themselves have a **positive netWorth**
  - The friend must have a **higher account balance** than the person
  - The maximum loanable amount is the **minimum** of:
    - The difference between friend and person (`friendBalance - personBalance`)
    - What the friend actually has (`friendBalance`)
- Uses `netWorth` from Process 2 (optimized)
- Batch processing: 1000 persons per batch
- Stores result in `Person.maxLoan` for fast API queries

**Example**: 
- Person A has netWorth = -5000
- Friend B has netWorth = 1000
- Difference = 1000 - (-5000) = 6000
- But Friend B only has 1000 → loanable: `min(6000, 1000) = 1000`

**Important**: The processes must be executed sequentially (1 → 2 → 3), as each process requires the results of the previous one.

## Data Model

### Transaction Model

Transactions always involve **one "our" bank account** and **one "external" bank account** (not in our database).

**Internal transactions** between "our" accounts are modeled as **two separate transactions**:
- Transaction A→B: Amount from account A to account B
- Transaction B→A: Negative amount from account B to account A

This modeling enables a universal solution for all transaction types.

### Entities

- **Person**: UUID, Name, Email, Net Worth, Maximum Loan Amount, Friendships (ManyToMany)
- **BankAccount**: UUID (Primary Key), IBAN (unique), Balance, `lastProcessedTransactionId`, Owner (Person)
- **Transaction**: ID (auto-increment), `accountId` (FK), IBAN (redundant for performance index), `otherIban`, Amount, Timestamp

### Friendships

Friendships are **bidirectional** and modeled as a ManyToMany relationship between persons. There are no multi-level graphs - only direct friendship relationships.

## Database Setup

The application currently uses `synchronize: true` for automatic schema creation. This is practical for development, but can later be replaced by migrations once the data model is stable.

### Indexes

- `(iban, id)` on Transactions - critical for Process 1
- `iban` unique index on BankAccount
- `ownerId` index on BankAccount

## Performance Optimizations

- **Batch Processing**: All processes use batch sizes of 1000 entries
- **Query Optimizations**: JOINs instead of N+1 queries, aggregations in the database
- **Indexes**: Strategically placed indexes for critical queries
- **Materialized Fields**: `netWorth` and `maxLoan` are pre-calculated and stored

### Future Optimizations

For larger datasets, the following optimizations can be implemented:

- **Redis Caching**: For frequently queried API endpoints
- **Worker Pools**: For parallel processing within the processes
- **Job Queue**: Bull/BullMQ for asynchronous webhook processing
- **Partitioning**: Partition transactions table by IBAN or date
- **Read Replicas**: For scaling read operations
- **Materialized Views**: For complex aggregations
- **Monitoring**: Logging/warnings for transactions without assigned account (for monitoring data integrity)

## Application-Level Lock

The webhook endpoint uses an application-level lock to prevent parallel execution of processes. If a process is already running, a `409 Conflict` error is returned.

## Testing

### Automated Tests

The project contains a comprehensive test suite:

```bash
# Run unit tests
yarn test

# Run integration/E2E tests (requires running database)
yarn test:e2e

# Tests with coverage report
yarn test:cov
```

**Test Statistics:**
- **Unit Tests**: 61 tests (all services)
- **Integration/E2E Tests**: 34 tests (API endpoints, workflows, edge cases)

### Manual Testing

1. Run seeder: `yarn seed:small`
2. Start application: `yarn start:dev`
3. Open Swagger UI: `http://localhost:3000/api`
4. Test endpoints

### Example Workflow

1. **Create mock data**
   ```bash
   yarn seed:small
   ```

2. **Execute processes**
   ```bash
   # Via Swagger UI or curl:
   curl -X POST http://localhost:3000/webhook/process \
     -H "Content-Type: application/json" \
     -d '{"processId": 3}'
   ```

3. **Query data**
   ```bash
   # All persons
   curl http://localhost:3000/persons
   
   # Person with ID
   curl http://localhost:3000/persons/{person-id}
   
   # Maximum loan amount
   curl http://localhost:3000/persons/{person-id}/max-loan
   ```

## Scripts

### Development
- `yarn start` - Starts the application
- `yarn start:dev` - Starts the application in watch mode
- `yarn start:debug` - Starts the application in debug mode
- `yarn build` - Creates production build
- `yarn start:prod` - Starts the production version

### Testing
- `yarn test` - Runs all unit tests
- `yarn test:watch` - Runs tests in watch mode
- `yarn test:cov` - Runs tests with coverage report
- `yarn test:e2e` - Runs all integration/E2E tests

### Code Quality
- `yarn lint` - Runs ESLint and automatically fixes fixable issues
- `yarn format` - Formats code with Prettier

### Database Seeding
- `yarn seed:small` - Creates small test dataset (deletes all existing data)
  - 10 persons, 20 accounts, 500 transactions, 15 friendships
- `yarn seed:medium` - Creates medium test dataset (deletes all existing data)
  - 100 persons, 200 accounts, 10,000 transactions, 500 friendships
- `yarn seed:large` - Creates large test dataset for performance tests (deletes all existing data)
  - 5,000 persons, 15,000 accounts, 1,500,000 transactions, 7,500 friendships
- `yarn seed:add-transactions:small` - Adds only new transactions (25 per account, without deleting data)
- `yarn seed:add-transactions:medium` - Adds only new transactions (50 per account, without deleting data)
- `yarn seed:add-transactions:large` - Adds only new transactions (100 per account, without deleting data)

## Project Structure

```
bank-backend/
├── src/
│   ├── main.ts                    # Application entry point with Swagger setup
│   ├── app.module.ts              # Root module
│   ├── config/                    # Configuration
│   │   └── database.config.ts     # TypeORM configuration
│   ├── persons/                   # Persons feature
│   │   ├── person.entity.ts       # Person Entity
│   │   ├── persons.module.ts      # NestJS module
│   │   ├── persons.controller.ts  # REST API Controller
│   │   ├── persons.service.ts     # Business Logic
│   │   ├── persons.service.spec.ts # Unit Tests
│   │   └── dto/                   # Data Transfer Objects
│   │       └── person-response.dto.ts
│   ├── accounts/                  # Bank accounts feature
│   │   ├── bank-account.entity.ts # BankAccount Entity
│   │   ├── transaction.entity.ts  # Transaction Entity
│   │   ├── accounts.module.ts     # NestJS module
│   │   ├── accounts.controller.ts # REST API Controller
│   │   ├── accounts.service.ts    # Business Logic
│   │   ├── accounts.service.spec.ts # Unit Tests
│   │   └── dto/                   # Data Transfer Objects
│   │       └── account-response.dto.ts
│   ├── processing/                # Process execution
│   │   ├── processing.module.ts  # NestJS module
│   │   ├── processing.controller.ts # Webhook Controller
│   │   ├── processing.service.ts  # Orchestration
│   │   ├── processing.service.spec.ts # Unit Tests
│   │   ├── process1/              # Balance update
│   │   │   ├── process1.service.ts
│   │   │   └── process1.service.spec.ts
│   │   ├── process2/               # Net worth
│   │   │   ├── process2.service.ts
│   │   │   └── process2.service.spec.ts
│   │   ├── process3/               # Maximum loan amount
│   │   │   ├── process3.service.ts
│   │   │   └── process3.service.spec.ts
│   │   └── dto/                   # Data Transfer Objects
│   │       └── process-request.dto.ts
│   └── database/
│       └── seeds/                 # Mock data seeder
│           └── seed.ts
├── test/                          # Tests
│   ├── integration/               # Integration Tests
│   │   ├── webhook.e2e-spec.ts
│   │   ├── persons.e2e-spec.ts
│   │   └── accounts.e2e-spec.ts
│   ├── e2e/                       # E2E Tests
│   │   ├── workflow.e2e-spec.ts
│   │   ├── edge-cases.e2e-spec.ts
│   │   └── test-helpers.ts        # Test helper functions
│   └── jest-e2e.json              # Jest configuration for E2E tests
├── docker-compose.yml             # PostgreSQL container
├── eslint.config.mjs              # ESLint configuration
├── typeorm.config.ts              # TypeORM CLI configuration
├── package.json                   # Dependencies and scripts
└── README.md                      # This file
```

## License

UNLICENSED
