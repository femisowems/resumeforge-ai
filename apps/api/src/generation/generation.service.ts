import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { DocumentsService } from '../documents/documents.service';

@Injectable()
export class GenerationService {
  private readonly logger = new Logger(GenerationService.name);

  constructor(
    @InjectQueue('generation') private generationQueue: Queue,
    private readonly documentsService: DocumentsService
  ) {}

  async queueGeneration(resumeText: string, jobDescription: string, aiProvider?: string, providerApiKey?: string) {
    const jobId = randomUUID();

    this.documentsService.saveDocument(jobId, {
      id: jobId,
      resumeId: jobId,
      jobDescription,
      status: 'processing',
      resultText: '',
      matchScore: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    
    // In a real app we'd fetch the resume text from DB using a resumeId.
    // For this example, we'll pass the text directly.
    // BYOK: a visitor-supplied providerApiKey rides in the job payload only.
    // removeOnComplete/removeOnFail ensure the payload (and the key) is deleted
    // from Redis as soon as the job finishes, one way or the other. The key is
    // never written to the document store and never logged.
    await this.generationQueue.add('forge', {
      resumeText,
      jobDescription,
      jobId,
      aiProvider,
      ...(providerApiKey ? { providerApiKey } : {})
    }, {
      jobId, // Unique BullMQ job ID
      removeOnComplete: true,
      removeOnFail: true,
    });

    this.logger.log(`Queued generation job ${jobId}`);

    return { jobId, status: 'queued' };
  }
}
