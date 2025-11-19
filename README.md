# Bank Backend

## Überblick

Diese Backend-Anwendung dient der automatisierten Verarbeitung von Bankdaten für eine große Anzahl von Nutzern. Sie bietet drei sequenzielle Prozesse, um aktuelle Finanzinformationen zu berechnen und zu aktualisieren.

**Hauptzweck**: Die Anwendung verarbeitet neue Banktransaktionen, berechnet das Nettogesamtvermögen jeder Person und ermittelt, wie viel Geld eine Person maximal von ihren Freunden leihen kann.

**Die drei Prozesse**:
1. **Kontostand-Update**: Aktualisiert die Kontostände aller Bankkonten basierend auf neuen Transaktionen, die seit dem letzten Verarbeitungslauf hinzugefügt wurden.
2. **Nettovermögen-Berechnung**: Berechnet für jede Person das Gesamtvermögen (Summe aller ihrer Kontostände) und speichert es für schnelle Abfragen.
3. **Maximaler Leihbetrag**: Ermittelt für jede Person den maximalen Betrag, den sie von ihren Freunden leihen kann, basierend auf deren verfügbarem Vermögen.

Die drei Prozesse werden über einen Webhook-Endpunkt ausgelöst und müssen sequenziell ausgeführt werden, da jeder Prozess die Ergebnisse des vorherigen benötigt. Die Anwendung bietet außerdem REST-API-Endpunkte zur Abfrage von Personen- und Bankdaten sowie zur Ermittlung von Leihbeträgen.

## Tech-Stack

- **Framework**: NestJS
- **ORM**: TypeORM
- **Datenbank**: PostgreSQL 16
- **API-Dokumentation**: Swagger/OpenAPI
- **Container**: Docker Compose
- **Paketmanager**: Yarn

## Features

- **Personen-Verwaltung**: Abfrage von Personen mit Freundschaftsbeziehungen, Nettovermögen und maximalen Leihbeträgen
- **Bankkonten-Verwaltung**: Abfrage von Konten und Transaktionen
- **Automatische Prozesse**: 
  - Prozess 1: Kontostand-Update basierend auf neuen Transaktionen
  - Prozess 2: Nettovermögen-Berechnung pro Person
  - Prozess 3: Maximaler Leihbetrag von Freunden
- **Webhook-Endpunkt**: Ausführung der Prozesse über HTTP-Webhook mit sequenzieller Ausführung
- **Mock-Daten**: Seeder mit drei Größenstufen für Tests
- **Umfassende Tests**: Unit Tests, Integration Tests und E2E Tests

## Voraussetzungen

- Node.js (v18 oder höher)
- Yarn
- Docker und Docker Compose

## Installation

1. **Repository klonen**
   ```bash
   git clone <repository-url>
   cd bank-backend
   ```

2. **Dependencies installieren**
   ```bash
   yarn install
   ```

3. **Umgebungsvariablen konfigurieren**
   ```bash
   cp .env.example .env
   ```
   
   Die Standard-Konfiguration in `.env` sollte für lokale Entwicklung ausreichen.

4. **PostgreSQL starten**
   ```bash
   docker-compose up -d
   ```

5. **Datenbankmodell synchronisieren**
   ```bash
   yarn start
   ```
   
   Die Anwendung startet und TypeORM synchronisiert automatisch das Datenbankmodell. Sobald die Meldung "Application is running on: http://localhost:3000" erscheint, können Sie die Anwendung mit `Ctrl+C` beenden. Das Datenbankmodell ist nun erstellt und bereit für das Seeding.

6. **Mock-Daten einfügen (optional)**
   ```bash
   # Small: 10 Personen, 20 Konten, 500 Transaktionen, 15 Freundschaften
   yarn seed:small
   
   # Medium: 100 Personen, 200 Konten, 10.000 Transaktionen, 500 Freundschaften
   yarn seed:medium
   
   # Large: 5.000 Personen, 15.000 Konten, 1.500.000 Transaktionen, 7.500 Freundschaften
   yarn seed:large
   
   # Nur neue Transaktionen hinzufügen (für Testing der nächtlichen Verarbeitung)
   yarn seed:add-transactions:small   # 25 Transaktionen pro Konto
   yarn seed:add-transactions:medium   # 50 Transaktionen pro Konto
   yarn seed:add-transactions:large    # 100 Transaktionen pro Konto
   ```

7. **Anwendung starten**
   ```bash
   # Development Mode
   yarn start:dev
   
   # Production Build
   yarn build
   yarn start:prod
   ```

Die Anwendung läuft standardmäßig auf `http://localhost:3000`.

## API-Dokumentation

Nach dem Start der Anwendung ist die Swagger-UI unter folgender URL verfügbar:

**http://localhost:3000/api**

Hier können alle Endpunkte interaktiv getestet werden.

## API-Endpunkte

### Personen

- `GET /persons` - Liste aller Personen
- `GET /persons/:id` - Person mit Konten, Nettovermögen und maxLoan
- `GET /persons/:id/friends` - Freunde einer Person
- `GET /persons/:id/max-loan` - Maximaler Leihbetrag von Freunden

### Bankkonten

- `GET /accounts` - Liste aller Konten
- `GET /accounts/:iban` - Konto-Details mit Transaktionen

### Webhook / Prozess-Ausführung

- `POST /webhook/process` - Führt Prozesse aus
  - Body: `{ "processId": 1-3 }`
  - Führt Prozesse 1 bis `processId` sequenziell aus
  - Beispiel: `processId: 3` führt Prozess 1, 2 und 3 aus
- `GET /webhook/status` - Status der Verarbeitung

## Prozesse

### Prozess 1: Kontostand-Update

Aktualisiert die Kontostände aller Bankkonten basierend auf neuen Transaktionen.

- Verwendet `lastProcessedTransactionId` pro Konto für effiziente Identifikation neuer Transaktionen
- Batch-Verarbeitung: 1000 Konten pro Batch
- Atomare Updates mit TypeORM Transactions
- Nutzt Index `(iban, id)` auf Transactions für Performance
- **Transaktionen ohne zugeordnetes Konto**: Transaktionen mit IBANs, die keinem existierenden Konto zugeordnet werden können, werden ignoriert (nicht verarbeitet)

### Prozess 2: Nettovermögen-Berechnung

Berechnet das Nettovermögen jeder Person (Summe aller Kontostände).

- Aggregation in der Datenbank: `SUM(balance) GROUP BY ownerId`
- Batch-Verarbeitung: 1000 Personen pro Batch
- Speichert Ergebnis in `Person.netWorth` für Performance

### Prozess 3: Maximaler Leihbetrag

Berechnet den maximalen Betrag, den eine Person von ihren Freunden leihen kann.

- **Leihen-Definition**: 
  - Ein Freund kann nur Geld verleihen, wenn er selbst einen **positiven netWorth** hat
  - Der Freund muss einen **höheren Kontostand** haben als die Person
  - Der maximal leihbare Betrag ist das **Minimum** aus:
    - Der Differenz zwischen Freund und Person (`friendBalance - personBalance`)
    - Dem, was der Freund tatsächlich hat (`friendBalance`)
- Nutzt `netWorth` aus Prozess 2 (optimiert)
- Batch-Verarbeitung: 1000 Personen pro Batch
- Speichert Ergebnis in `Person.maxLoan` für schnelle API-Abfrage

**Beispiel**: 
- Person A hat netWorth = -5000
- Freund B hat netWorth = 1000
- Differenz = 1000 - (-5000) = 6000
- Aber Freund B hat nur 1000 → leihbar: `min(6000, 1000) = 1000`

**Wichtig**: Die Prozesse müssen sequenziell ausgeführt werden (1 → 2 → 3), da jeder Prozess die Ergebnisse des vorherigen benötigt.

## Datenmodell

### Transaktions-Modell

Transaktionen betreffen immer **ein "unseres" Bankkonto** und **ein "fremdes" Bankkonto** (nicht in unserer Datenbank).

**Interne Transaktionen** zwischen "unseren" Konten werden als **zwei separate Transaktionen** modelliert:
- Transaktion A→B: Betrag von Konto A zu Konto B
- Transaktion B→A: Negativer Betrag von Konto B zu Konto A

Diese Modellierung ermöglicht eine universelle Lösung für alle Transaktionstypen.

### Entitäten

- **Person**: UUID, Name, E-Mail, Nettovermögen, Maximaler Leihbetrag, Freundschaften (ManyToMany)
- **BankAccount**: UUID (Primary Key), IBAN (unique), Kontostand, `lastProcessedTransactionId`, Owner (Person)
- **Transaction**: ID (auto-increment), `accountId` (FK), IBAN (redundant für Performance-Index), `otherIban`, Betrag, Zeitstempel

### Freundschaften

Freundschaften sind **bidirektional** und werden als ManyToMany-Beziehung zwischen Personen modelliert. Es gibt keine Multi-Level-Graphen - nur direkte Freundschaftsbeziehungen.

## Datenbank-Setup

Die Anwendung verwendet aktuell `synchronize: true` für die automatische Schema-Erstellung. Dies ist für die Entwicklung praktisch, kann aber später durch Migrations ersetzt werden, sobald das Datenmodell stabil ist.

### Indizes

- `(iban, id)` auf Transactions - kritisch für Prozess 1
- `iban` unique Index auf BankAccount
- `ownerId` Index auf BankAccount

## Performance-Optimierungen

- **Batch-Verarbeitung**: Alle Prozesse verwenden Batch-Größen von 1000 Einträgen
- **Query-Optimierungen**: JOINs statt N+1 Queries, Aggregationen in der Datenbank
- **Indizes**: Strategisch platzierte Indizes für kritische Queries
- **Materialisierte Felder**: `netWorth` und `maxLoan` werden vorberechnet und gespeichert

### Zukünftige Optimierungen

Für größere Datensätze können folgende Optimierungen implementiert werden:

- **Redis-Caching**: Für häufig abgefragte API-Endpunkte
- **Worker-Pools**: Für parallele Verarbeitung innerhalb der Prozesse
- **Job-Queue**: Bull/BullMQ für asynchrone Webhook-Verarbeitung
- **Partitionierung**: Transaktionen-Tabelle nach IBAN oder Datum partitionieren
- **Read Replicas**: Für Skalierung der Lese-Operationen
- **Materialisierte Views**: Für komplexe Aggregationen
- **Monitoring**: Logging/Warnungen für Transaktionen ohne zugeordnetes Konto (zur Überwachung der Datenintegrität)

## Application-Level Lock

Der Webhook-Endpunkt verwendet einen Application-Level Lock, um parallele Ausführung der Prozesse zu verhindern. Wenn ein Prozess bereits läuft, wird ein `409 Conflict` Fehler zurückgegeben.

## Testing

### Automatische Tests

Das Projekt enthält eine umfassende Test-Suite:

```bash
# Unit Tests ausführen
yarn test

# Integration/E2E Tests ausführen (benötigt laufende Datenbank)
yarn test:e2e

# Tests mit Coverage-Report
yarn test:cov
```

**Test-Statistiken:**
- **Unit Tests**: 61 Tests (alle Services)
- **Integration/E2E Tests**: 34 Tests (API-Endpunkte, Workflows, Edge Cases)

### Manuelles Testen

1. Seeder ausführen: `yarn seed:small`
2. Anwendung starten: `yarn start:dev`
3. Swagger UI öffnen: `http://localhost:3000/api`
4. Endpunkte testen

### Beispiel-Workflow

1. **Mock-Daten erstellen**
   ```bash
   yarn seed:small
   ```

2. **Prozesse ausführen**
   ```bash
   # Via Swagger UI oder curl:
   curl -X POST http://localhost:3000/webhook/process \
     -H "Content-Type: application/json" \
     -d '{"processId": 3}'
   ```

3. **Daten abfragen**
   ```bash
   # Alle Personen
   curl http://localhost:3000/persons
   
   # Person mit ID
   curl http://localhost:3000/persons/{person-id}
   
   # Maximaler Leihbetrag
   curl http://localhost:3000/persons/{person-id}/max-loan
   ```

## Scripts

### Entwicklung
- `yarn start` - Startet die Anwendung
- `yarn start:dev` - Startet die Anwendung im Watch-Mode
- `yarn start:debug` - Startet die Anwendung im Debug-Mode
- `yarn build` - Erstellt Production-Build
- `yarn start:prod` - Startet die Production-Version

### Testing
- `yarn test` - Führt alle Unit Tests aus
- `yarn test:watch` - Führt Tests im Watch-Mode aus
- `yarn test:cov` - Führt Tests mit Coverage-Report aus
- `yarn test:e2e` - Führt alle Integration/E2E Tests aus

### Code-Qualität
- `yarn lint` - Führt ESLint aus und behebt automatisch behebbare Probleme
- `yarn format` - Formatiert Code mit Prettier

### Datenbank-Seeding
- `yarn seed:small` - Erstellt kleine Test-Datenmenge (löscht alle vorhandenen Daten)
  - 10 Personen, 20 Konten, 500 Transaktionen, 15 Freundschaften
- `yarn seed:medium` - Erstellt mittlere Test-Datenmenge (löscht alle vorhandenen Daten)
  - 100 Personen, 200 Konten, 10.000 Transaktionen, 500 Freundschaften
- `yarn seed:large` - Erstellt große Test-Datenmenge für Performance-Tests (löscht alle vorhandenen Daten)
  - 5.000 Personen, 15.000 Konten, 1.500.000 Transaktionen, 7.500 Freundschaften
- `yarn seed:add-transactions:small` - Fügt nur neue Transaktionen hinzu (25 pro Konto, ohne Daten zu löschen)
- `yarn seed:add-transactions:medium` - Fügt nur neue Transaktionen hinzu (50 pro Konto, ohne Daten zu löschen)
- `yarn seed:add-transactions:large` - Fügt nur neue Transaktionen hinzu (100 pro Konto, ohne Daten zu löschen)

## Projektstruktur

```
bank-backend/
├── src/
│   ├── main.ts                    # Application entry point mit Swagger Setup
│   ├── app.module.ts              # Root module
│   ├── config/                    # Konfiguration
│   │   └── database.config.ts     # TypeORM Konfiguration
│   ├── persons/                   # Personen-Feature
│   │   ├── person.entity.ts       # Person Entity
│   │   ├── persons.module.ts      # NestJS Modul
│   │   ├── persons.controller.ts  # REST API Controller
│   │   ├── persons.service.ts     # Business Logic
│   │   ├── persons.service.spec.ts # Unit Tests
│   │   └── dto/                   # Data Transfer Objects
│   │       └── person-response.dto.ts
│   ├── accounts/                  # Bankkonten-Feature
│   │   ├── bank-account.entity.ts # BankAccount Entity
│   │   ├── transaction.entity.ts  # Transaction Entity
│   │   ├── accounts.module.ts     # NestJS Modul
│   │   ├── accounts.controller.ts # REST API Controller
│   │   ├── accounts.service.ts    # Business Logic
│   │   ├── accounts.service.spec.ts # Unit Tests
│   │   └── dto/                   # Data Transfer Objects
│   │       └── account-response.dto.ts
│   ├── processing/                # Prozess-Ausführung
│   │   ├── processing.module.ts  # NestJS Modul
│   │   ├── processing.controller.ts # Webhook Controller
│   │   ├── processing.service.ts  # Orchestrierung
│   │   ├── processing.service.spec.ts # Unit Tests
│   │   ├── process1/              # Kontostand-Update
│   │   │   ├── process1.service.ts
│   │   │   └── process1.service.spec.ts
│   │   ├── process2/               # Nettovermögen
│   │   │   ├── process2.service.ts
│   │   │   └── process2.service.spec.ts
│   │   ├── process3/               # Maximaler Leihbetrag
│   │   │   ├── process3.service.ts
│   │   │   └── process3.service.spec.ts
│   │   └── dto/                   # Data Transfer Objects
│   │       └── process-request.dto.ts
│   └── database/
│       └── seeds/                 # Mock-Daten Seeder
│           └── seed.ts
├── test/                          # Tests
│   ├── integration/               # Integration Tests
│   │   ├── webhook.e2e-spec.ts
│   │   ├── persons.e2e-spec.ts
│   │   └── accounts.e2e-spec.ts
│   ├── e2e/                       # E2E Tests
│   │   ├── workflow.e2e-spec.ts
│   │   ├── edge-cases.e2e-spec.ts
│   │   └── test-helpers.ts        # Test-Hilfsfunktionen
│   └── jest-e2e.json              # Jest Konfiguration für E2E Tests
├── docker-compose.yml             # PostgreSQL Container
├── eslint.config.mjs              # ESLint Konfiguration
├── typeorm.config.ts              # TypeORM CLI Konfiguration
├── package.json                   # Dependencies und Scripts
└── README.md                      # Diese Datei
```

## Lizenz

UNLICENSED
