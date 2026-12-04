import { create } from 'zustand';
import axios from 'axios';
import { api } from '../lib/api';
import { forgeLocally } from '../lib/localForge';
import { extractResumeText } from '../lib/extractResumeText';

interface AppState {
  resumeFile: File | null;
  pastedResumeText: string;
  jobDescription: string;
  isGenerating: boolean;
  generationStep: 'idle' | 'parsing' | 'analyzing' | 'optimizing' | 'generating' | 'completed' | 'failed';
  matchScore: number | null;
  generatedResumeText: string | null;
  generatedResumeId: string | null;
  insights: string | null;
  aiModel: string | null;
  error: string | null;
  currentWarning: string | null;
  preferredAiProvider: string;
  providerApiKey: string;

  setResumeFile: (file: File | null) => void;
  setPastedResumeText: (text: string) => void;
  setJobDescription: (jd: string) => void;
  startGeneration: () => Promise<void>;
  pollJobStatus: (jobId: string) => Promise<void>;
  setGeneratedResumeText: (text: string) => void;
  setGenerationStep: (step: AppState['generationStep']) => void;
  setPreferredAiProvider: (provider: string) => void;
  setProviderApiKey: (provider: string, key: string) => void;
  clearProviderApiKey: (provider: string) => void;
  reset: () => void;
}

// BYOK: visitor-supplied provider keys live only in this browser.
export const BYOK_PROVIDERS = ['openai', 'anthropic', 'deepseek', 'google'] as const;
const byokStorageKey = (provider: string) => `resumeforge.byok.${provider}`;

export function readStoredApiKey(provider: string): string {
  if (typeof window === 'undefined' || provider === 'auto') return '';
  try {
    return window.localStorage.getItem(byokStorageKey(provider)) || '';
  } catch {
    return '';
  }
}

export function findStoredByokSelection(): { provider: string; key: string } | null {
  for (const provider of BYOK_PROVIDERS) {
    const key = readStoredApiKey(provider);
    if (key) return { provider, key };
  }
  return null;
}

export const useAppStore = create<AppState>((set, get) => ({
  resumeFile: null,
  pastedResumeText: '',
  jobDescription: '',
  isGenerating: false,
  generationStep: 'idle',
  matchScore: null,
  generatedResumeText: null,
  generatedResumeId: null,
  insights: null,
  aiModel: null,
  error: null,
  currentWarning: null,
  preferredAiProvider: 'auto',
  providerApiKey: '',

  setResumeFile: (file) => set({ resumeFile: file }),
  setPastedResumeText: (text) => set({ pastedResumeText: text }),
  setJobDescription: (jd) => set({ jobDescription: jd }),
  setPreferredAiProvider: (provider) => set({
    preferredAiProvider: provider,
    providerApiKey: readStoredApiKey(provider),
  }),
  setProviderApiKey: (provider, key) => {
    try {
      if (key) {
        window.localStorage.setItem(byokStorageKey(provider), key);
      } else {
        window.localStorage.removeItem(byokStorageKey(provider));
      }
    } catch { /* storage unavailable — key simply won't persist */ }
    set({ providerApiKey: key });
  },
  clearProviderApiKey: (provider) => {
    try {
      window.localStorage.removeItem(byokStorageKey(provider));
    } catch { /* ignore */ }
    set({ providerApiKey: '' });
  },
  setGeneratedResumeText: (text) => set({ generatedResumeText: text }),
  startGeneration: async () => {
    const { resumeFile, pastedResumeText, jobDescription, preferredAiProvider, providerApiKey } = get();
    if (!resumeFile && !pastedResumeText.trim()) return;

    set({ isGenerating: true, generationStep: 'parsing', error: null, insights: null });

    // Local Analysis mode: everything runs in the browser — no upload, no
    // API call, no polling. The result is written straight into the same
    // store fields the results page already reads.
    if (preferredAiProvider === 'local') {
      try {
        const resumeText = resumeFile ? await extractResumeText(resumeFile) : pastedResumeText;
        if (!resumeText.trim()) {
          throw new Error('Could not read any text from your resume. Try pasting the text instead.');
        }
        set({ generationStep: 'analyzing' });
        // Brief pause so the "Analyzing locally…" state is perceptible.
        await new Promise((resolve) => setTimeout(resolve, 700));
        const result = forgeLocally(resumeText, jobDescription);
        set({
          generatedResumeText: result.optimizedText,
          matchScore: result.matchScore,
          insights: result.insights || null,
          aiModel: result.aiModel,
          generationStep: 'completed',
        });
      } catch (error) {
        console.error('Local analysis failed:', error);
        set({
          isGenerating: false,
          generationStep: 'failed',
          error: error instanceof Error ? error.message : 'Local analysis failed. Please try again.',
        });
      }
      return;
    }

    try {
      const formData = new FormData();
      if (resumeFile) {
        formData.append('resume', resumeFile);
      } else {
        formData.append('resumeText', pastedResumeText);
      }
      formData.append('jobDescription', jobDescription);

      // BYOK: if the visitor stored a key for a specific provider, that provider
      // is used with their key (even if the engine selector is still on 'auto').
      // With no stored key, the selector's provider is sent on its own and the
      // server falls back to its configured keys.
      const storedByok = preferredAiProvider === 'auto' ? findStoredByokSelection() : null;
      const effectiveProvider = storedByok ? storedByok.provider : preferredAiProvider;
      const effectiveKey = storedByok ? storedByok.key : providerApiKey;
      formData.append('aiProvider', effectiveProvider);
      if (effectiveProvider !== 'auto' && effectiveKey) {
        formData.append('providerApiKey', effectiveKey);
      }

      // Using the centralized backend API URL
      const response = await axios.post(api('resumes/upload'), formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const data = response.data;
      if (data.jobId) {
        set({ generatedResumeId: data.jobId, generationStep: 'analyzing' });
      } else {
        throw new Error('No jobId returned from backend');
      }

    } catch (error) {
      console.error('Upload failed:', error);
      set({ 
        isGenerating: false, 
        generationStep: 'failed',
      });
    }
  },
  
  pollJobStatus: async (jobId: string) => {
    try {
      const response = await axios.get(api(`documents/${jobId}`));
      
      const doc = response.data;
      console.log(`Polling status for ${jobId}:`, doc?.status);
      
      if (doc && doc.status === 'completed') {
        set({
          generationStep: 'completed',
          matchScore: doc.matchScore || 85,
          generatedResumeText: doc.resultText,
          insights: doc.insights || null,
          aiModel: doc.aiModel,
        });
      } else if (doc && doc.status === 'failed') {
        console.warn('Job failed on server:', jobId, doc.error);
        set({ 
          generationStep: 'failed',
          isGenerating: false,
          error: doc.error || 'Unknown error occurred'
        });
      }

      // Show toast if a new warning (fallback notification) arrived
      if (doc && doc.currentWarning && doc.currentWarning !== get().currentWarning) {
        // Use a dynamic import or assuming toast is globally available if injected, 
        // but here we can just update the state and let a component handle it, OR 
        // directly import toast at the top of useAppStore.ts if we haven't already!
        
        // Let's set it in state, then we can add a useEffect in upload/page.tsx 
        // or just import toast here since we're in the store.
        set({ currentWarning: doc.currentWarning });
      }
    } catch (error: any) {
      console.error('Polling failed:', {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data
      });
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return;
      }
      set({ generationStep: 'failed' });
    }
  },

  setGenerationStep: (step) => set({ generationStep: step }),
  reset: () => set({ 
    resumeFile: null, 
    pastedResumeText: '',
    jobDescription: '', 
    isGenerating: false, 
    generationStep: 'idle',
    matchScore: null,
    generatedResumeText: null,
    generatedResumeId: null,
    insights: null,
    aiModel: null,
    currentWarning: null,
    preferredAiProvider: 'auto',
    providerApiKey: ''
    // Note: BYOK keys in localStorage intentionally survive reset() — they are
    // the visitor's own keys, cleared only via the Clear button on the upload page.
  }),
}));
