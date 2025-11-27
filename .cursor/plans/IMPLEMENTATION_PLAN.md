# Implementation Plan - Bank Backend

## Projektübersicht

Backend-Anwendung für die Verarbeitung von Bankdaten mit drei sequenziellen Prozessen:
1. Kontostand-Update basierend auf neuen Transaktionen
2. Nettovermögen-Berechnung pro Person
3. Maximaler Leihbetrag von Freunden

## Tech-Stack

- **Framework**: NestJS
- **ORM**: TypeORM
- **Datenbank**: PostgreSQL 16
- **API-Dokumentation**: Swagger/OpenAPI
- **Container**: Docker Compose
- **Paketmanager**: Yarn

## Architektur-Entscheidungen

### Datenbank-Architektur
- **Entscheidung**: Alles in PostgreSQL (relational)
- **Begründung**: Freundschaften sind nur direkte Beziehungen (keine Multi-Level-Graphen), daher reicht eine einfache ManyToMany-Beziehung
- **Freundschaften**: ManyToMany-Beziehung zwischen Person-Entities (bidirektional)

### Performance-Optimierungen
- **Batch-Verarbeitung**: 1000 Einträge pro Batch
- **Indizes**: 
  - `(iban, id)` auf Transactions für effiziente Range-Queries in Prozess 1
  - `iban` unique Index auf BankAccount
  - `ownerId` Index auf BankAccount
- **Query-Optimierungen**: JOINs statt N+1 Queries, Aggregationen in DB
- **Caching**: Erstmal kein Caching (Daten ändern sich nur nachts)

### Datenmodell-Entscheidungen

#### BankAccount Entity
- **Primary Key**: UUID (`id`)
- **IBAN**: Separate Spalte mit unique Index (nicht als Primary Key)
- **Begründung**: UUID als FK ist performanter als VARCHAR(34), Standard-Pattern

#### Transaction Entity
- **accountId**: UUID Foreign Key zu BankAccount
- **iban**: Redundante Spalte für Performance-Index `(iban, id)`
- **Begründung**: Prozess 1 benötigt `WHERE iban = ? AND id > ?` - ohne IBAN-Spalte wären JOINs nötig (weniger performant)
- **otherIban**: IBAN der fremden Person/Bank (nicht in unserer DB)
- **Transaktions-Modell**: Transaktionen betreffen immer ein "unseres" Konto und ein "fremdes" Konto. Interne Transaktionen zwischen "unseren" Konten werden als zwei separate Transaktionen modelliert (A→B und B→A mit negativem Betrag)

#### Person Entity
- **netWorth**: Berechnet von Prozess 2, gespeichert für Performance
- **maxLoan**: Berechnet von Prozess 3, gespeichert für Performance
- **friends**: ManyToMany-Beziehung zu anderen Personen

### Webhook-Verhalten
- **Entscheidung**: Synchron (Option A)
- **Begründung**: Einfacher für den Start, später auf asynchron erweiterbar
- **Application-Level Lock**: Verhindert parallele Ausführung von Prozessen

### Identifikation neuer Transaktionen
- **Methode**: `lastProcessedTransactionId` pro Konto
- **Begründung**: Effizienter als Timestamp-Vergleiche, besonders bei vielen Transaktionen

### Datenkonsistenz
- Sequenzielle Ausführung der Prozesse (1 → 2 → 3) wird sichergestellt
- TypeORM Transactions für atomare Updates in Prozess 1 (balance + lastProcessedTransactionId)
- Application-Level Lock für Webhook-Endpunkt (verhindert parallele Ausführung)
- Lock-Mechanismus: Flag in DB oder In-Memory-Lock mit DB-Check

### Datenbank-Setup
- **Aktuell**: `synchronize: true` für Entwicklung
- **Später**: Migrations hinzufügen, wenn Datenmodell stabil ist

## Projektstruktur

```
bank-backend/
├── src/
│   ├── main.ts                    # Application entry point mit Swagger
│   ├── app.module.ts              # Root module
│   ├── config/
│   │   └── database.config.ts     # TypeORM Konfiguration
│   ├── persons/                   # Personen-Feature ✅
│   │   ├── person.entity.ts       # Person Entity
│   │   ├── persons.module.ts
│   │   ├── persons.controller.ts
│   │   ├── persons.service.ts
│   │   └── dto/
│   ├── accounts/                   # Bankkonten-Feature ✅
│   │   ├── bank-account.entity.ts # BankAccount Entity
│   │   ├── transaction.entity.ts # Transaction Entity
│   │   ├── accounts.module.ts
│   │   ├── accounts.controller.ts
│   │   ├── accounts.service.ts
│   │   └── dto/
│   ├── processing/                # Prozess-Ausführung ✅
│   │   ├── processing.module.ts
│   │   ├── processing.controller.ts (Webhook)
│   │   ├── processing.service.ts
│   │   ├── process1/             # Kontostand-Update
│   │   ├── process2/             # Nettovermögen
│   │   └── process3/             # Maximaler Leihbetrag
│   └── database/
│       └── seeds/                 # Mock-Daten Seeder
│           └── seed.ts
├── docker-compose.yml             # PostgreSQL Container
├── typeorm.config.ts              # TypeORM CLI Config
└── README.md
```

## API-Endpunkte

### Personen-Endpunkte (✅ Implementiert)
- `GET /persons` - Liste aller Personen
- `GET /persons/:id` - Person mit Konten, Nettovermögen und maxLoan
- `GET /persons/:id/friends` - Freunde einer Person
- `GET /persons/:id/max-loan` - Maximaler Leihbetrag von Freunden
- ~~`POST /persons` - Person erstellen~~ (Entfernt - nicht benötigt laut Aufgabenstellung)
- ~~`PATCH /persons/:id` - Person aktualisieren~~ (Entfernt - nicht benötigt laut Aufgabenstellung)
- ~~`DELETE /persons/:id` - Person löschen~~ (Entfernt - nicht benötigt laut Aufgabenstellung)

### Bankkonten-Endpunkte (✅ Implementiert)
- `GET /accounts` - Liste aller Konten
- `GET /accounts/:iban` - Konto-Details mit Transaktionen

### Webhook-Endpunkt (✅ Implementiert)
- `POST /webhook/process`
  - Body: `{ processId: number }` (1-3)
  - Führt Prozesse 1..processId sequenziell aus
  - Synchron
  - Application-Level Lock verhindert parallele Ausführung
- `GET /webhook/status` - Status der Verarbeitung

## Prozess-Implementierung

### Prozess 1: Kontostand-Update (✅ Implementiert)
1. Hole alle Bankkonten mit `lastProcessedTransactionId`
2. Für jedes Konto:
   - Query: `SELECT SUM(amount), MAX(id) FROM transactions WHERE iban = ? AND id > lastProcessedTransactionId`
   - Update in Transaction: `balance = balance + SUM(amount)`, `lastProcessedTransactionId = MAX(id)`
   - TypeORM Transaction für atomare Updates
3. Batch-Verarbeitung: 1000 Konten pro Batch

### Prozess 2: Nettovermögen-Berechnung (✅ Implementiert)
1. Aggregation in DB: `SELECT ownerId, SUM(balance) as netWorth FROM accounts GROUP BY ownerId`
2. Update Person-Entity: `netWorth = SUM(balance)` für jede Person
3. Batch-Verarbeitung: 1000 Personen pro Batch
4. Speichert Ergebnis in `Person.netWorth` für Performance

### Prozess 3: Maximaler Leihbetrag (✅ Implementiert)
1. Für jede Person:
   - Nutzt `netWorth` aus Prozess 2 (optimiert)
   - Berechne: `SUM(GREATEST(0, friend.netWorth - person.netWorth))`
   - Query-Optimierung: Single Query statt N+1
   - Update: `person.maxLoan = berechneter Wert`
2. Batch-Verarbeitung: 1000 Personen pro Batch
3. Speichert Ergebnis in `Person.maxLoan` für schnelle Abfrage via API

## Mock-Daten Seeder

### Drei Größenstufen: Small, Medium, Large (siehe README)

### Verwendung:
```bash
yarn seed:small   # Für schnelles Testen
yarn seed:medium  # Standard-Datensatz
yarn seed:large   # Für Performance-Tests
```

## Implementierungsstatus

### ✅ Abgeschlossen
- [x] NestJS-Projekt initialisiert mit TypeORM, PostgreSQL, Swagger, Docker
- [x] TypeORM Entities erstellt (Person, BankAccount, Transaction)
- [x] Datenbank-Schema mit synchronize:true (Migrations später)
- [x] Personen-Modul mit Controller, Service und DTOs
- [x] Personen-API-Endpunkte (GET-Endpunkte: findAll, findOne, getFriends, getMaxLoan)
- [x] Mock-Daten Seeder mit drei Größenstufen (small, medium, large)
- [x] Mock-Daten Seeder: addTransactionsOnly Funktion für nächtliche Verarbeitung
- [x] Swagger/OpenAPI Dokumentation eingerichtet
- [x] Application-Level Lock für Webhook-Endpunkt
- [x] Prozess 1: Kontostand-Update implementieren (mit processedTransactions count)
- [x] Prozess 2: Nettovermögen-Berechnung implementieren
- [x] Prozess 3: Maximaler Leihbetrag implementieren (korrigierte Logik: nur Freunde mit positivem netWorth)
- [x] Webhook-Endpunkt mit sequenzieller Prozess-Ausführung
- [x] Bankkonten-API-Endpunkte
- [x] README.md mit vollständiger Dokumentation
- [x] Umfassende Test-Suite: Unit Tests (61 Tests), Integration/E2E Tests (34 Tests)
- [x] Idempotenz-Fixes für alle drei Prozesse (Epsilon-Vergleiche)
- [x] ESLint-Konfiguration für Test-Dateien angepasst

### ⏳ In Arbeit / Geplant
- [ ] Migrations hinzufügen (wenn Datenmodell stabil)

### 🔮 Später / Optimierungen
- [ ] Redis-Caching für API-Endpunkte (falls nötig)
- [ ] Worker-Pools für parallele Verarbeitung
- [ ] Job-Queue (Bull/BullMQ) für asynchrone Webhooks
- [ ] Partitionierung der Transaktionen-Tabelle
- [ ] Read Replicas für Skalierung
- [ ] Materialisierte Views für Nettovermögen

## Wichtige Entscheidungen & Diskussionen

### 1. BankAccount: IBAN als Primary Key vs. separate ID
- **Entscheidung**: Separate UUID-ID als Primary Key, IBAN als unique Index
- **Begründung**: UUID als FK ist performanter, Standard-Pattern, flexibler

### 2. Transaction: IBAN-Spalte redundant?
- **Entscheidung**: IBAN-Spalte behalten (redundant, aber für Performance notwendig)
- **Begründung**: Index `(iban, id)` ist kritisch für Prozess 1, ohne IBAN-Spalte wären JOINs nötig

### 3. Webhook: Synchron vs. Asynchron
- **Entscheidung**: Synchron (Option A)
- **Begründung**: Einfacher für den Start, später erweiterbar

### 4. Datenbank: synchronize vs. Migrations
- **Entscheidung**: Erstmal synchronize:true
- **Begründung**: Datenmodell noch nicht stabil, Migrations später hinzufügen

### 5. Caching-Strategie
- **Entscheidung**: Erstmal kein Caching
- **Begründung**: Daten ändern sich nur nachts, API-Endpunkte werden tagsüber nicht sehr häufig aufgerufen

## Testing

### Manuelles Testen
1. Seeder ausführen: `yarn seed:small`
2. Anwendung starten: `yarn start:dev`
3. Swagger UI öffnen: `http://localhost:3000/api`
4. Endpunkte testen

### Setup-Schritte
1. `yarn install`
2. `docker-compose up -d` (PostgreSQL starten)
3. `yarn seed:small|medium|large` (Mock-Daten einfügen)
4. `yarn start:dev` (Anwendung starten)
5. Swagger UI: `http://localhost:3000/api`

