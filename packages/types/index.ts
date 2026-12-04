export interface Resume {
  id: string;
  filename: string;
  size: number;
  uploadDate: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

export interface GenerationJob {
  id: string;
  resumeId: string;
  jobDescription: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  resultText?: string;
  matchScore?: number;
  insights?: string;
  aiModel?: string;
  error?: string;
  currentWarning?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MatchScore {
  score: number;
  insights: string;
}
