export interface DataSchemaResponse {
  period: {
    startDate: string;
    endDate: string;
  };
  filters: {
    agentName: string;
    activationName: string;
  };
  types: string[];
}

export interface DataRecord {
  id: string;
  key: string;
  participantId: string;
  content: Record<string, unknown>;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt?: string | null;
  expiresAt?: string | null;
  type?: string | null;
  agentName?: string | null;
  activationName?: string | null;
}

export interface CreateDataRecordInput {
  dataType: string;
  key: string;
  content: Record<string, unknown>;
  participantId?: string;
  metadata?: Record<string, unknown> | null;
  expiresAt?: string | null;
}

export interface UpdateDataRecordInput {
  key: string;
  content: Record<string, unknown>;
  participantId?: string | null;
  metadata?: Record<string, unknown> | null;
  expiresAt?: string | null;
}

export interface DataResponse {
  data: DataRecord[];
  total: number;
  skip: number;
  limit: number;
}

export interface DateRange {
  label: string;
  value: string;
  startDate: string;
  endDate: string;
}

export const DATE_RANGE_PRESETS = [
  { label: 'Last 7 days', value: '7d', days: 7 },
  { label: 'Last 30 days', value: '30d', days: 30 },
  { label: 'Last 3 months', value: '3m', days: 90 },
  { label: 'Last 6 months', value: '6m', days: 180 },
  { label: 'Last 12 months', value: '12m', days: 365 },
] as const;