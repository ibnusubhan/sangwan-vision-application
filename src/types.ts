export type AppView = 'home' | 'teaching' | 'camera' | 'history';

export type InspectionStatus = 'OK' | 'NG';

export type VoiceLanguage = 'en' | 'ko';

export interface MasterSample {
  id: string;
  partNumber: string;
  partName: string;
  customer: string;
  imageDataUrl: string;
  threshold: number; // 40 - 98
  revision?: string;
  notes?: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  createdBy: string;
}

export interface MatchMetrics {
  overallScore: number; // 0 - 100
  structureScore: number; // NCC luminance structural similarity (0 - 100)
  edgeScore: number; // Sobel edge gradient similarity (0 - 100)
  colorScore: number; // Histogram color distribution similarity (0 - 100)
  heatmapDataUrl: string;
  capturedDataUrl: string;
}

export interface InspectionRecord {
  id: string;
  timestamp: string; // ISO string
  dateStr: string; // YYYY-MM-DD (local time)
  timeStr: string; // HH:mm:ss (local time)
  masterId: string;
  partNumber: string;
  partName: string;
  customer: string;
  status: InspectionStatus;
  matchScore: number;
  threshold: number;
  structureScore: number;
  edgeScore: number;
  colorScore: number;
  operator: string;
  source: 'camera' | 'upload';
  capturedDataUrl: string;
  masterSnapshotUrl?: string;
  heatmapDataUrl?: string;
  notes?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  employeeId?: string;
  email?: string;
  department?: string;
  passwordHash: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  name: string;
  employeeId?: string;
  email?: string;
  department?: string;
}

export interface VoiceSettings {
  enabled: boolean;
  chimeEnabled: boolean;
  volume: number; // 0 - 1
  language: VoiceLanguage;
}
