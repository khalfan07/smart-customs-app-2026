
export enum MessageRole {
  USER = 'user',
  MODEL = 'model',
  SYSTEM = 'system'
}

export type MessageCategory = 'information' | 'procedure' | 'draft' | 'clarification' | 'general';

export type PersonaType = 'saud' | 'sara';

export type SupportedLanguage = 'ar' | 'en' | 'ru' | 'fa' | 'bn';

export type ResponseMode = 'text' | 'voice' | 'phone';

export type JobRole = 'all' | 'evaluation' | 'inspection' | 'procedures' | 'anti-fraud';

export interface Persona {
  id: PersonaType;
  name: string;
  title: string;
  dialect: string;
  avatar: string;
  color: string;
  voice: string;
  gender: 'male' | 'female';
}

export interface Message {
  role: MessageRole;
  text: string;
  timestamp: Date;
  summary?: string;
  isSummarizing?: boolean;
  isReadingAloud?: boolean;
  summaryError?: string;
  personaId?: PersonaType;
  details?: string;
  isDismissed?: boolean;
  category?: MessageCategory;
  audioData?: string; // Base64 audio if generated via TTS
}

export interface VoiceState {
  isActive: boolean;
  isConnecting: boolean;
  error: string | null;
}
