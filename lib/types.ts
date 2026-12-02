export interface Assistant {
  id: string;
  name: string;
  model?: string;
  insight_settings?: { insight_group_id?: string | null } | null;
}

export interface Insight {
  id: string;
  name: string;
  instructions?: string;
  json_schema?: unknown;
}

export interface InsightGroup {
  id: string;
  name: string;
  description?: string;
  insights?: Insight[];
}

export interface ConversationMeta {
  assistant_id?: string;
  from?: string;
  to?: string;
  call_leg_id?: string;
  called_tools?: string;
  telnyx_conversation_channel?: string;
  telnyx_end_user_target?: string;
  telnyx_agent_target?: string;
  [key: string]: unknown;
}

export interface Conversation {
  id: string;
  created_at: string;
  last_message_at?: string | null;
  metadata?: ConversationMeta;
}

export interface InsightRunResult {
  insight_id: string;
  result: string;
}

export interface InsightRun {
  id: string;
  status?: string;
  created_at?: string;
  conversation_insights?: InsightRunResult[];
}

/** One insight's latest parsed result for a conversation. */
export interface ParsedInsight {
  insightId: string;
  name: string;
  /** Name of the insight group this insight belongs to, if known. */
  groupName?: string;
  /** Parsed JSON value if the result was valid JSON, otherwise null. */
  parsed: unknown | null;
  /** Raw result string (JSON-encoded or plain text). */
  raw: string;
}

export type Sentiment = "positive" | "neutral" | "negative";

export interface Signals {
  sentiment?: Sentiment;
  satisfaction?: number;
  resolved?: boolean;
  breach?: boolean;
  severity?: string;
  flagged: boolean;
  flagReasons: string[];
}

export interface CallRow {
  id: string;
  createdAt: string;
  lastMessageAt: string | null;
  /** Approx call duration in ms (created_at → last_message_at), or null. */
  durationMs: number | null;
  /** Telephony call leg id from conversation metadata (for recordings). */
  callLegId: string | null;
  from: string;
  to: string;
  channel: string;
  calledTools: string[];
  insightStatus: string;
  insights: ParsedInsight[];
  signals: Signals;
}

export interface TranscriptMessage {
  role: string;
  text: string;
  created_at?: string;
}

export interface Selection {
  assistantId: string;
  assistantName: string;
  groupIds: string[];
}
