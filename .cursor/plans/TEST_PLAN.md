# Testplan für Bank Backend

## Übersicht

Dieser Testplan deckt alle wichtigen Funktionalitäten, Edge Cases und Fehlerbehandlungen der Bank Backend Anwendung ab.

## Test-Kategorien

### 1. Unit Tests

#### 1.1 Process 1 Service (Kontostand-Update)

**Happy Path:**
- ✅ Verarbeitet neue Transaktionen korrekt
- ✅ Aktualisiert Kontostand basierend auf Summe der neuen Transaktionen
- ✅ Aktualisiert `lastProcessedTransactionId` auf die höchste verarbeitete ID
- ✅ Verarbeitet mehrere Konten in Batches

**Edge Cases:**
- ✅ Konto ohne Transaktionen (lastProcessedTransactionId bleibt unverändert)
- ✅ Konto mit nur bereits verarbeiteten Transaktionen (keine neuen)
- ✅ Transaktionen mit Summe = 0 (Balance ändert sich nicht, aber lastProcessedTransactionId wird aktualisiert)
- ✅ Transaktionen mit sehr großen Beträgen
- ✅ Transaktionen mit negativen Beträgen
- ✅ Rundungsfehler bei Decimal-Werten (Epsilon-Vergleich)
- ✅ Batch-Verarbeitung mit genau BATCH_SIZE Konten
- ✅ Batch-Verarbeitung mit weniger als BATCH_SIZE Konten

**Fehlerbehandlung:**
- ✅ Transaktionen mit IBAN, die keinem existierenden Konto zugeordnet werden können
  - **Entscheidung**: Diese werden ignoriert (nicht in unserer Datenbank)
  - **Test**: Transaktionen mit fremden IBANs sollten nicht verarbeitet werden

**Idempotenz:**
- ✅ Mehrfache Ausführung ohne neue Transaktionen → `updatedBalances = 0`
- ✅ Mehrfache Ausführung ohne neue Transaktionen → `processedTransactions = 0`
- ✅ `processedTransactions` entspricht tatsächlich verarbeiteten Transaktionen

#### 1.2 Process 2 Service (Nettovermögen)

**Happy Path:**
- ✅ Berechnet Nettovermögen korrekt als Summe aller Kontostände
- ✅ Aktualisiert `netWorth` für Personen mit Konten
- ✅ Verarbeitet mehrere Personen in Batches

**Edge Cases:**
- ✅ Person ohne Konten → `netWorth = 0`
- ✅ Person mit einem Konto
- ✅ Person mit mehreren Konten
- ✅ Person mit Konten, die alle Balance = 0 haben
- ✅ Person mit Konten mit negativen Balances
- ✅ Rundungsfehler bei Decimal-Werten (Epsilon-Vergleich)
- ✅ Batch-Verarbeitung mit genau BATCH_SIZE Personen
- ✅ Batch-Verarbeitung mit weniger als BATCH_SIZE Personen

**Idempotenz:**
- ✅ Mehrfache Ausführung ohne Änderungen → `updatedNetWorth = 0`

#### 1.3 Process 3 Service (Maximaler Leihbetrag)

**Happy Path:**
- ✅ Berechnet maximalen Leihbetrag korrekt
- ✅ Summiert leihbare Beträge von allen Freunden
- ✅ Verarbeitet mehrere Personen in Batches

**Edge Cases:**
- ✅ Person ohne Freunde → `maxLoan = 0`
- ✅ Person mit Freunden, aber alle haben negativen netWorth → `maxLoan = 0`
- ✅ Person mit Freunden, aber alle haben niedrigeren netWorth → `maxLoan = 0`
- ✅ Person mit einem Freund, der mehr hat → korrekte Differenz
- ✅ Person mit mehreren Freunden, die mehr haben → Summe der Differenzen
- ✅ Freund hat positiven netWorth, aber weniger als Person → kein Leihbetrag
- ✅ Person mit negativem netWorth, Freund mit positivem → korrekte Berechnung
- ✅ Leihbarer Betrag darf nicht höher sein als Freund's netWorth
- ✅ Rundungsfehler bei Decimal-Werten (Epsilon-Vergleich)
- ✅ Batch-Verarbeitung mit genau BATCH_SIZE Personen
- ✅ Batch-Verarbeitung mit weniger als BATCH_SIZE Personen

**Idempotenz:**
- ✅ Mehrfache Ausführung ohne Änderungen → `updatedMaxLoan = 0`

#### 1.4 Processing Service (Orchestrierung)

**Happy Path:**
- ✅ Führt Prozesse sequenziell aus (1 → 2 → 3)
- ✅ Bei processId = 1: nur Prozess 1
- ✅ Bei processId = 2: Prozesse 1 und 2
- ✅ Bei processId = 3: Prozesse 1, 2 und 3
- ✅ Lock-Mechanismus verhindert parallele Ausführung
- ✅ Lock wird nach erfolgreicher Ausführung freigegeben
- ✅ Lock wird nach Fehler freigegeben (finally-Block)

**Fehlerbehandlung:**
- ✅ Fehler in Prozess 1 stoppt weitere Prozesse
- ✅ Fehler in Prozess 2 stoppt Prozess 3
- ✅ Fehler wird korrekt geloggt
- ✅ Lock wird auch bei Fehler freigegeben

**Concurrency:**
- ✅ Parallele Webhook-Aufrufe → zweiter Aufruf erhält 409 Conflict
- ✅ Status-Endpunkt zeigt korrekten Status während Verarbeitung

#### 1.5 Persons Service

**Happy Path:**
- ✅ `findAll()` gibt alle Personen zurück
- ✅ `findOne()` gibt Person mit ID zurück
- ✅ `findOne()` lädt Relations (accounts, friends)
- ✅ `getFriends()` gibt Freunde einer Person zurück
- ✅ `getMaxLoan()` gibt gespeicherten maxLoan-Wert zurück

**Edge Cases:**
- ✅ Person ohne Konten → leeres accounts-Array
- ✅ Person ohne Freunde → leeres friends-Array
- ✅ Nicht existierende Person-ID → NotFoundException

#### 1.6 Accounts Service

**Happy Path:**
- ✅ `findAll()` gibt alle Konten zurück
- ✅ `findOne()` gibt Konto mit ID zurück
- ✅ `findOne()` lädt Relations (owner, transactions)

**Edge Cases:**
- ✅ Konto ohne Transaktionen → leeres transactions-Array
- ✅ Nicht existierende Konto-ID → NotFoundException

### 2. Integration Tests

#### 2.1 Webhook-Endpunkt

**Happy Path:**
- ✅ POST /webhook/process mit processId = 1
- ✅ POST /webhook/process mit processId = 2
- ✅ POST /webhook/process mit processId = 3
- ✅ Response enthält korrekte Ergebnisse aller Prozesse
- ✅ GET /webhook/status zeigt korrekten Status

**Validierung:**
- ✅ processId < 1 → 400 Bad Request
- ✅ processId > 3 → 400 Bad Request
- ✅ Fehlender processId → 400 Bad Request
- ✅ Ungültiger Datentyp → 400 Bad Request

**Concurrency:**
- ✅ Parallele Requests → zweiter Request erhält 409 Conflict
- ✅ Status während Verarbeitung → isProcessing = true
- ✅ Status nach Verarbeitung → isProcessing = false

#### 2.2 Personen-Endpunkte

**Happy Path:**
- ✅ GET /persons → Liste aller Personen
- ✅ GET /persons/:id → Person mit Details
- ✅ GET /persons/:id/friends → Freunde einer Person
- ✅ GET /persons/:id/max-loan → Maximaler Leihbetrag

**Edge Cases:**
- ✅ GET /persons/:id mit nicht existierender ID → 404 Not Found
- ✅ GET /persons/:id/friends mit Person ohne Freunde → leeres Array
- ✅ GET /persons/:id/max-loan mit Person ohne Freunde → maxLoan = 0

**Validierung:**
- ✅ Ungültige UUID-Format → 400 Bad Request

#### 2.3 Konten-Endpunkte

**Happy Path:**
- ✅ GET /accounts → Liste aller Konten
- ✅ GET /accounts/:id → Konto mit Details

**Edge Cases:**
- ✅ GET /accounts/:id mit nicht existierender ID → 404 Not Found
- ✅ GET /accounts/:id mit Konto ohne Transaktionen → leeres transactions-Array

**Validierung:**
- ✅ Ungültige UUID-Format → 400 Bad Request

### 3. End-to-End Tests

#### 3.1 Vollständiger Workflow

**Szenario 1: Neue Transaktionen verarbeiten**
1. ✅ Seed-Daten erstellen (small)
2. ✅ Process 1 ausführen → Kontostände aktualisieren
3. ✅ Process 2 ausführen → Nettovermögen berechnen
4. ✅ Process 3 ausführen → Maximaler Leihbetrag berechnen
5. ✅ Neue Transaktionen hinzufügen (seed:add-transactions)
6. ✅ Process 1 erneut ausführen → nur neue Transaktionen verarbeiten
7. ✅ Process 2 erneut ausführen → Nettovermögen aktualisieren
8. ✅ Process 3 erneut ausführen → Maximaler Leihbetrag aktualisieren

**Szenario 2: Sequenzielle Ausführung**
1. ✅ Seed-Daten erstellen
2. ✅ Process 3 direkt ausführen → führt automatisch 1 und 2 aus
3. ✅ Verifizieren, dass alle drei Prozesse ausgeführt wurden
4. ✅ Verifizieren, dass Ergebnisse korrekt sind

**Szenario 3: Idempotenz**
1. ✅ Seed-Daten erstellen
2. ✅ Process 1 ausführen → `updatedBalances > 0`
3. ✅ Process 1 erneut ausführen → `updatedBalances = 0`
4. ✅ Process 2 ausführen → `updatedNetWorth > 0`
5. ✅ Process 2 erneut ausführen → `updatedNetWorth = 0`
6. ✅ Process 3 ausführen → `updatedMaxLoan > 0`
7. ✅ Process 3 erneut ausführen → `updatedMaxLoan = 0`

#### 3.2 Edge Case Szenarien

**Szenario 4: Person ohne Konten**
1. ✅ Person erstellen (ohne Konten)
2. ✅ Process 2 ausführen → `netWorth = 0`
3. ✅ Process 3 ausführen → `maxLoan` basierend auf Freunden

**Szenario 5: Person ohne Freunde**
1. ✅ Person mit Konten erstellen (ohne Freunde)
2. ✅ Process 2 ausführen → `netWorth` berechnet
3. ✅ Process 3 ausführen → `maxLoan = 0`

**Szenario 6: Person mit negativem Nettovermögen**
1. ✅ Person mit Konten mit negativen Balances erstellen
2. ✅ Process 2 ausführen → `netWorth < 0`
3. ✅ Process 3 ausführen → `maxLoan` basierend auf Freunden mit positivem netWorth

**Szenario 7: Freundschafts-Beziehungen**
1. ✅ Zwei Personen als Freunde erstellen
2. ✅ Process 3 ausführen → beide können voneinander leihen (wenn Bedingungen erfüllt)
3. ✅ Verifizieren, dass Freundschaften bidirektional sind

**Szenario 8: Transaktionen mit Summe = 0**
1. ✅ Konto mit Balance = 1000 erstellen
2. ✅ Transaktionen hinzufügen: +500, -500 (Summe = 0)
3. ✅ Process 1 ausführen → Balance bleibt 1000, aber lastProcessedTransactionId wird aktualisiert
4. ✅ `updatedBalances = 0` (weil Balance sich nicht geändert hat)
5. ✅ `processedTransactions = 2` (weil 2 Transaktionen verarbeitet wurden)

**Szenario 9: Große Datensätze**
1. ✅ Seed-Daten erstellen (large: 5000 Personen)
2. ✅ Alle drei Prozesse ausführen
3. ✅ Verifizieren, dass Batch-Verarbeitung funktioniert
4. ✅ Verifizieren, dass alle Daten korrekt verarbeitet wurden

### 4. Performance Tests

#### 4.1 Batch-Verarbeitung
- ✅ Process 1 mit vielen Konten (1000+)
- ✅ Process 2 mit vielen Personen (1000+)
- ✅ Process 3 mit vielen Personen und Freunden (1000+)

#### 4.2 Datenbank-Performance
- ✅ Query-Performance mit Indizes
- ✅ Transaction-Performance bei großen Batches

### 5. Fehlerbehandlung Tests

#### 5.1 Datenbank-Fehler
- ✅ Datenbank-Verbindungsfehler → korrekte Fehlerbehandlung
- ✅ Transaction-Rollback bei Fehlern

#### 5.2 Validierungsfehler
- ✅ Ungültige UUID-Formate
- ✅ Ungültige processId-Werte
- ✅ Fehlende erforderliche Felder

#### 5.3 Edge Cases für Transaktionen

**Frage: Transaktionen mit IBAN, die keinem existierenden Konto zugeordnet werden können**

**Aktuelle Implementierung:**
- Process 1 sucht Transaktionen nach `iban` und `lastProcessedTransactionId`
- Wenn eine Transaktion eine IBAN hat, die keinem Konto zugeordnet ist, wird sie nicht gefunden (weil WHERE-Clause nach `account.iban` filtert)
- **Entscheidung**: Diese Transaktionen werden ignoriert, da sie nicht zu "unseren" Konten gehören

**Test-Cases:**
- ✅ Transaktion mit IBAN, die keinem Konto zugeordnet ist → wird ignoriert
- ✅ Transaktion mit IBAN, die einem Konto zugeordnet ist → wird verarbeitet
- ✅ Transaktion mit `otherIban` (fremde IBAN) → wird nicht verarbeitet (korrekt)

**Mögliche Verbesserung:**
- Warnung/Logging wenn Transaktionen mit unbekannten IBANs gefunden werden?
- Oder: Diese sind erwartet (fremde IBANs) und sollten ignoriert werden

### 6. Datenkonsistenz Tests

#### 6.1 Atomarität
- ✅ Process 1: Balance-Update und lastProcessedTransactionId-Update sind atomar
- ✅ Process 2: NetWorth-Update ist konsistent
- ✅ Process 3: MaxLoan-Update ist konsistent

#### 6.2 Sequenzielle Ausführung
- ✅ Process 2 verwendet Ergebnisse von Process 1
- ✅ Process 3 verwendet Ergebnisse von Process 2
- ✅ Reihenfolge wird durch ProcessingService sichergestellt

### 7. API-Dokumentation Tests

#### 7.1 Swagger/OpenAPI
- ✅ Alle Endpunkte sind dokumentiert
- ✅ Request/Response-Schemas sind korrekt
- ✅ Beispielwerte sind vorhanden

## Test-Implementierungs-Strategie

### Test-Framework
- **Unit Tests**: Jest (bereits konfiguriert)
- **Integration Tests**: Jest + Supertest
- **E2E Tests**: Jest + Supertest + Test-Datenbank

### Test-Datenbank
- Separate Test-Datenbank für Integration/E2E Tests
- Setup/Teardown vor/nach jedem Test
- Seed-Daten für konsistente Tests

### Test-Struktur
```
test/
├── unit/
│   ├── process1.service.spec.ts
│   ├── process2.service.spec.ts
│   ├── process3.service.spec.ts
│   ├── processing.service.spec.ts
│   ├── persons.service.spec.ts
│   └── accounts.service.spec.ts
├── integration/
│   ├── webhook.e2e-spec.ts
│   ├── persons.e2e-spec.ts
│   └── accounts.e2e-spec.ts
└── e2e/
    ├── workflow.e2e-spec.ts
    └── edge-cases.e2e-spec.ts
```

### Mocking-Strategie
- **Unit Tests**: Mock TypeORM Repositories
- **Integration Tests**: Echte Datenbank, aber isolierte Tests
- **E2E Tests**: Vollständige Datenbank-Setup

## Priorisierung

### Phase 1: Kritische Tests (Must-Have)
1. ✅ Process 1-3: Happy Path
2. ✅ Webhook: Sequenzielle Ausführung
3. ✅ Idempotenz aller Prozesse
4. ✅ Edge Cases: Person ohne Konten/Freunde

### Phase 2: Wichtige Tests (Should-Have)
1. ✅ Validierung aller Endpunkte
2. ✅ Concurrency/Lock-Mechanismus
3. ✅ Fehlerbehandlung
4. ✅ Edge Cases: Negative Werte, Rundungsfehler

### Phase 3: Erweiterte Tests (Nice-to-Have)
1. ✅ Performance-Tests
2. ✅ Große Datensätze
3. ✅ API-Dokumentation

## Offene Fragen / Entscheidungen

### 1. Transaktionen mit unbekannten IBANs
- **Aktuell**: Werden ignoriert (nicht zu "unseren" Konten)
- **Frage**: Sollen wir warnen/loggen?
- **Empfehlung**: Ignorieren ist korrekt, da `otherIban` fremde IBANs sind

### 2. Transaktionen ohne zugeordnetes Konto
- **Aktuell**: Werden nicht gefunden (WHERE-Clause filtert nach account.iban)
- **Frage**: Was wenn eine Transaktion eine IBAN hat, die keinem Konto zugeordnet ist?
- **Empfehlung**: Diese sollten nicht existieren (Datenintegrität), aber falls doch: ignorieren und loggen

### 3. Test-Datenbank-Setup
- **Option A**: Separate Test-Datenbank pro Test-Suite
- **Option B**: Gemeinsame Test-Datenbank mit Cleanup
- **Empfehlung**: Option A für bessere Isolation

### 4. Test-Coverage-Ziel
- **Ziel**: > 80% Code-Coverage
- **Kritische Pfade**: 100% Coverage

## Notizen

- Alle Decimal-Vergleiche verwenden Epsilon (0.01) für Rundungsfehler
- Batch-Größe ist 1000 für alle Prozesse
- Lock-Mechanismus verhindert parallele Ausführung
- Prozesse müssen sequenziell ausgeführt werden (1 → 2 → 3)

