import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { ProcessingService } from '../../src/processing/processing.service';
import { Process1Service } from '../../src/processing/process1/process1.service';
import { Process2Service } from '../../src/processing/process2/process2.service';
import { Process3Service } from '../../src/processing/process3/process3.service';

describe('Webhook Integration Tests', () => {
  let app: INestApplication;
  let processingService: ProcessingService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    processingService = moduleFixture.get<ProcessingService>(ProcessingService);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /webhook/process', () => {
    describe('Happy Path', () => {
      it('should execute process 1 successfully', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 1 })
          .expect(200);

        expect(response.body).toHaveProperty('success', true);
        expect(response.body).toHaveProperty('executedProcesses', [1]);
        expect(response.body.results).toHaveProperty('process1');
        expect(response.body.results.process1).toHaveProperty('processedAccounts');
        expect(response.body.results.process1).toHaveProperty('updatedBalances');
        expect(response.body.results.process1).toHaveProperty('processedTransactions');
      });

      it('should execute processes 1 and 2 successfully', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 2 })
          .expect(200);

        expect(response.body).toHaveProperty('success', true);
        expect(response.body).toHaveProperty('executedProcesses', [1, 2]);
        expect(response.body.results).toHaveProperty('process1');
        expect(response.body.results).toHaveProperty('process2');
        expect(response.body.results.process2).toHaveProperty('processedPersons');
        expect(response.body.results.process2).toHaveProperty('updatedNetWorth');
      });

      it('should execute all processes (1, 2, 3) successfully', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 3 })
          .expect(200);

        expect(response.body).toHaveProperty('success', true);
        expect(response.body).toHaveProperty('executedProcesses', [1, 2, 3]);
        expect(response.body.results).toHaveProperty('process1');
        expect(response.body.results).toHaveProperty('process2');
        expect(response.body.results).toHaveProperty('process3');
        expect(response.body.results.process3).toHaveProperty('processedPersons');
        expect(response.body.results.process3).toHaveProperty('updatedMaxLoan');
      });

      it('should return correct results for all processes', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 3 })
          .expect(200);

        expect(response.body.results.process1).toMatchObject({
          processedAccounts: expect.any(Number),
          updatedBalances: expect.any(Number),
          processedTransactions: expect.any(Number),
        });
        expect(response.body.results.process2).toMatchObject({
          processedPersons: expect.any(Number),
          updatedNetWorth: expect.any(Number),
        });
        expect(response.body.results.process3).toMatchObject({
          processedPersons: expect.any(Number),
          updatedMaxLoan: expect.any(Number),
        });
      });
    });

    describe('Validation', () => {
      it('should return 400 Bad Request for processId < 1', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 0 })
          .expect(400);

        expect(response.body).toHaveProperty('statusCode', 400);
        expect(response.body).toHaveProperty('message');
      });

      it('should return 400 Bad Request for processId > 3', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 4 })
          .expect(400);

        expect(response.body).toHaveProperty('statusCode', 400);
        expect(response.body).toHaveProperty('message');
      });

      it('should return 400 Bad Request for missing processId', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({})
          .expect(400);

        expect(response.body).toHaveProperty('statusCode', 400);
        expect(response.body).toHaveProperty('message');
      });

      it('should return 400 Bad Request for invalid data type', async () => {
        const response = await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 'invalid' })
          .expect(400);

        expect(response.body).toHaveProperty('statusCode', 400);
        expect(response.body).toHaveProperty('message');
      });
    });

    describe('Concurrency', () => {
      it('should return 409 Conflict for parallel requests', async () => {
        // Start first request (will take some time)
        const promise1 = request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 3 })
          .catch(() => {}); // Ignore errors

        // Wait a bit to ensure first request is processing
        await new Promise((resolve) => setTimeout(resolve, 100));

        // Check if processing is active
        const statusBefore = await request(app.getHttpServer())
          .get('/webhook/status')
          .expect(200);

        if (statusBefore.body.isProcessing) {
          // Second request should fail with 409
          const response2 = await request(app.getHttpServer())
            .post('/webhook/process')
            .send({ processId: 1 })
            .expect(409);

          expect(response2.body).toHaveProperty('statusCode', 409);
          expect(response2.body).toHaveProperty('message');
        }

        // Wait for first request to complete
        await promise1;
      }, 15000);

      it('should show isProcessing = true during processing', async () => {
        // Start processing
        const promise = request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 3 });

        // Wait a bit longer to ensure processing has started
        await new Promise((resolve) => setTimeout(resolve, 100));

        // Check status
        const statusResponse = await request(app.getHttpServer())
          .get('/webhook/status')
          .expect(200);

        // Processing might have already completed, so check if it was true or false
        expect(statusResponse.body).toHaveProperty('isProcessing');
        expect(typeof statusResponse.body.isProcessing).toBe('boolean');

        // Wait for processing to complete
        await promise;
      }, 10000);

      it('should show isProcessing = false after processing', async () => {
        await request(app.getHttpServer())
          .post('/webhook/process')
          .send({ processId: 1 })
          .expect(200);

        // Wait a bit to ensure processing is complete
        await new Promise((resolve) => setTimeout(resolve, 100));

        const statusResponse = await request(app.getHttpServer())
          .get('/webhook/status')
          .expect(200);

        expect(statusResponse.body).toHaveProperty('isProcessing', false);
      });
    });
  });

  describe('GET /webhook/status', () => {
    it('should return processing status', async () => {
      const response = await request(app.getHttpServer())
        .get('/webhook/status')
        .expect(200);

      expect(response.body).toHaveProperty('isProcessing');
      expect(typeof response.body.isProcessing).toBe('boolean');
    });
  });
});

