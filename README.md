# Bank Backend

Backend-Anwendung für die Verarbeitung von Bankdaten mit drei sequenziellen Prozessen zur Berechnung von Kontoständen, Nettovermögen und maximalen Leihbeträgen.

## Tech-Stack

- **Framework**: NestJS
- **ORM**: TypeORM
- **Datenbank**: PostgreSQL 16
- **API-Dokumentation**: Swagger/OpenAPI
- **Container**: Docker Compose
- **Paketmanager**: Yarn

## Features

- **Personen-Verwaltung**: CRUD-Operationen für Personen mit Freundschaftsbeziehungen
- **Bankkonten-Verwaltung**: Abfrage von Konten und Transaktionen
- **Automatische Prozesse**: 
  - Prozess 1: Kontostand-Update basierend auf neuen Transaktionen
  - Prozess 2: Nettovermögen-Berechnung pro Person
  - Prozess 3: Maximaler Leihbetrag von Freunden
- **Webhook-Endpunkt**: Ausführung der Prozesse über HTTP-Webhook
- **Mock-Daten**: Seeder mit drei Größenstufen für Tests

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

5. **Mock-Daten einfügen (optional)**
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

6. **Anwendung starten**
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

Die Anwendung verwendet aktuell `synchronize: true` für die automatische Schema-Erstellung. Dies ist für die Entwicklung praktisch, wird aber später durch Migrations ersetzt, sobald das Datenmodell stabil ist.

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

- `yarn start` - Startet die Anwendung
- `yarn start:dev` - Startet die Anwendung im Watch-Mode
- `yarn build` - Erstellt Production-Build
- `yarn seed:small` - Erstellt kleine Test-Datenmenge (löscht alle vorhandenen Daten)
- `yarn seed:medium` - Erstellt mittlere Test-Datenmenge (löscht alle vorhandenen Daten)
- `yarn seed:large` - Erstellt große Test-Datenmenge für Performance-Tests (löscht alle vorhandenen Daten)
- `yarn seed:add-transactions:small` - Fügt nur neue Transaktionen hinzu (25 pro Konto, ohne Daten zu löschen)
- `yarn seed:add-transactions:medium` - Fügt nur neue Transaktionen hinzu (50 pro Konto, ohne Daten zu löschen)
- `yarn seed:add-transactions:large` - Fügt nur neue Transaktionen hinzu (100 pro Konto, ohne Daten zu löschen)

## Projektstruktur

```
bank-backend/
├── src/
│   ├── main.ts                    # Application entry point
│   ├── app.module.ts              # Root module
│   ├── config/                     # Konfiguration
│   │   └── database.config.ts
│   ├── persons/                    # Personen-Feature
│   │   ├── person.entity.ts       # Person Entity
│   │   ├── persons.module.ts
│   │   ├── persons.controller.ts
│   │   ├── persons.service.ts
│   │   └── dto/
│   ├── accounts/                   # Bankkonten-Feature
│   │   ├── bank-account.entity.ts  # BankAccount Entity
│   │   ├── transaction.entity.ts   # Transaction Entity
│   │   ├── accounts.module.ts
│   │   ├── accounts.controller.ts
│   │   ├── accounts.service.ts
│   │   └── dto/
│   ├── processing/                 # Prozess-Ausführung
│   │   ├── processing.module.ts
│   │   ├── processing.controller.ts
│   │   ├── processing.service.ts
│   │   ├── process1/              # Kontostand-Update
│   │   ├── process2/              # Nettovermögen
│   │   └── process3/             # Maximaler Leihbetrag
│   └── database/
│       └── seeds/                 # Mock-Daten Seeder
├── docker-compose.yml             # PostgreSQL Container
└── README.md
```

## Lizenz

UNLICENSED
