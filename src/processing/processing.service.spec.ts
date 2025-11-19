import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, Logger } from '@nestjs/common';
import { ProcessingService } from './processing.service';
import { Process1Service } from './process1/process1.service';
import { Process2Service } from './process2/process2.service';
import { Process3Service } from './process3/process3.service';

describe('ProcessingService', () => {
  let service: ProcessingService;
  let process1Service: Process1Service;
  let process2Service: Process2Service;
  let process3Service: Process3Service;

  const mockProcess1Service = {
    execute: jest.fn(),
  };

  const mockProcess2Service = {
    execute: jest.fn(),
  };

  const mockProcess3Service = {
    execute: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcessingService,
        {
          provide: Process1Service,
          useValue: mockProcess1Service,
        },
        {
          provide: Process2Service,
          useValue: mockProcess2Service,
        },
        {
          provide: Process3Service,
          useValue: mockProcess3Service,
        },
      ],
    }).compile();

    service = module.get<ProcessingService>(ProcessingService);
    process1Service = module.get<Process1Service>(Process1Service);
    process2Service = module.get<Process2Service>(Process2Service);
    process3Service = module.get<Process3Service>(Process3Service);

    // Suppress logger output during tests
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
    // Reset lock state
    (service as any).isProcessing = false;
  });

  describe('executeProcesses', () => {
    it('should execute only process 1 when processId = 1', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });

      const result = await service.executeProcesses(1);

      expect(result.success).toBe(true);
      expect(result.executedProcesses).toEqual([1]);
      expect(result.results.process1).toBeDefined();
      expect(result.results.process2).toBeUndefined();
      expect(result.results.process3).toBeUndefined();
      expect(process1Service.execute).toHaveBeenCalledTimes(1);
      expect(process2Service.execute).not.toHaveBeenCalled();
      expect(process3Service.execute).not.toHaveBeenCalled();
    });

    it('should execute processes 1 and 2 when processId = 2', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });
      mockProcess2Service.execute.mockResolvedValue({
        processedPersons: 20,
        updatedNetWorth: 10,
      });

      const result = await service.executeProcesses(2);

      expect(result.success).toBe(true);
      expect(result.executedProcesses).toEqual([1, 2]);
      expect(result.results.process1).toBeDefined();
      expect(result.results.process2).toBeDefined();
      expect(result.results.process3).toBeUndefined();
      expect(process1Service.execute).toHaveBeenCalledTimes(1);
      expect(process2Service.execute).toHaveBeenCalledTimes(1);
      expect(process3Service.execute).not.toHaveBeenCalled();
    });

    it('should execute all processes sequentially when processId = 3', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });
      mockProcess2Service.execute.mockResolvedValue({
        processedPersons: 20,
        updatedNetWorth: 10,
      });
      mockProcess3Service.execute.mockResolvedValue({
        processedPersons: 20,
        updatedMaxLoan: 8,
      });

      const result = await service.executeProcesses(3);

      expect(result.success).toBe(true);
      expect(result.executedProcesses).toEqual([1, 2, 3]);
      expect(result.results.process1).toBeDefined();
      expect(result.results.process2).toBeDefined();
      expect(result.results.process3).toBeDefined();
      expect(process1Service.execute).toHaveBeenCalledTimes(1);
      expect(process2Service.execute).toHaveBeenCalledTimes(1);
      expect(process3Service.execute).toHaveBeenCalledTimes(1);
    });

    it('should execute processes in correct order (1 → 2 → 3)', async () => {
      const callOrder: number[] = [];

      mockProcess1Service.execute.mockImplementation(async () => {
        callOrder.push(1);
        return {
          processedAccounts: 10,
          updatedBalances: 5,
          processedTransactions: 20,
        };
      });
      mockProcess2Service.execute.mockImplementation(async () => {
        callOrder.push(2);
        return {
          processedPersons: 20,
          updatedNetWorth: 10,
        };
      });
      mockProcess3Service.execute.mockImplementation(async () => {
        callOrder.push(3);
        return {
          processedPersons: 20,
          updatedMaxLoan: 8,
        };
      });

      await service.executeProcesses(3);

      expect(callOrder).toEqual([1, 2, 3]);
    });

    it('should prevent parallel execution with lock', async () => {
      mockProcess1Service.execute.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  processedAccounts: 10,
                  updatedBalances: 5,
                  processedTransactions: 20,
                }),
              100,
            ),
          ),
      );

      const promise1 = service.executeProcesses(1);
      await new Promise((resolve) => setTimeout(resolve, 10)); // Wait a bit

      await expect(service.executeProcesses(1)).rejects.toThrow(
        ConflictException,
      );

      await promise1;
    });

    it('should release lock after successful execution', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });

      await service.executeProcesses(1);

      expect((service as any).isProcessing).toBe(false);
    });

    it('should release lock after error', async () => {
      const error = new Error('Test error');
      mockProcess1Service.execute.mockRejectedValue(error);

      await expect(service.executeProcesses(1)).rejects.toThrow(error);

      expect((service as any).isProcessing).toBe(false);
    });

    it('should stop further processes if process 1 fails', async () => {
      const error = new Error('Process 1 failed');
      mockProcess1Service.execute.mockRejectedValue(error);

      await expect(service.executeProcesses(3)).rejects.toThrow(error);

      expect(process1Service.execute).toHaveBeenCalledTimes(1);
      expect(process2Service.execute).not.toHaveBeenCalled();
      expect(process3Service.execute).not.toHaveBeenCalled();
    });

    it('should stop process 3 if process 2 fails', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });
      const error = new Error('Process 2 failed');
      mockProcess2Service.execute.mockRejectedValue(error);

      await expect(service.executeProcesses(3)).rejects.toThrow(error);

      expect(process1Service.execute).toHaveBeenCalledTimes(1);
      expect(process2Service.execute).toHaveBeenCalledTimes(1);
      expect(process3Service.execute).not.toHaveBeenCalled();
    });

    it('should log errors correctly', async () => {
      const error = new Error('Test error');
      mockProcess1Service.execute.mockRejectedValue(error);

      await expect(service.executeProcesses(1)).rejects.toThrow(error);

      expect(Logger.prototype.error).toHaveBeenCalled();
    });
  });

  describe('getProcessingStatus', () => {
    it('should return isProcessing = false initially', () => {
      const status = service.getProcessingStatus();
      expect(status.isProcessing).toBe(false);
    });

    it('should return isProcessing = true during execution', async () => {
      mockProcess1Service.execute.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  processedAccounts: 10,
                  updatedBalances: 5,
                  processedTransactions: 20,
                }),
              100,
            ),
          ),
      );

      const promise = service.executeProcesses(1);
      await new Promise((resolve) => setTimeout(resolve, 10));

      const status = service.getProcessingStatus();
      expect(status.isProcessing).toBe(true);

      await promise;
    });

    it('should return isProcessing = false after execution', async () => {
      mockProcess1Service.execute.mockResolvedValue({
        processedAccounts: 10,
        updatedBalances: 5,
        processedTransactions: 20,
      });

      await service.executeProcesses(1);

      const status = service.getProcessingStatus();
      expect(status.isProcessing).toBe(false);
    });
  });
});

