export type Person = { id: string; name: string; email: string; is_admin: boolean; role: string };

export type FactStatus = "verified" | "unreviewed" | "contradicts" | "rejected";

export type Fact = {
  id: string;
  statement: string;
  status: FactStatus;
  topic?: string;
  said_by?: "employee" | "claude";
  from?: string;
  date?: string;
  project?: string | null;
  chat_title?: string | null;
  flags: number;
  flagged_by_me?: boolean;
  wiki_check?: string | null;
  wiki_quote?: string | null;
  wiki_page?: string | null;
  wiki_url?: string | null;
  evidence?: string | null;
  flag_reason?: string | null;
  corrected_from?: string | null;
  reviewed_by?: string | null;
};

/** A fact as the search_memory tool returns it. */
export type ToolFact = {
  fact_id: string;
  statement: string;
  status: FactStatus;
  flags: number;
  said_by: "employee" | "claude";
  from: string;
  date: string;
  project: string | null;
  chat_title: string | null;
  wiki_check: string | null;
  wiki_quote: string | null;
  similarity: number;
};

export type Excerpt = { chunk_id: string; from: string; date: string; chat_title: string | null; turns: string; text: string };

export type ToolStep = {
  name: string;
  args: Record<string, unknown>;
  result?: Record<string, any>;
  status: "running" | "done" | "error";
};

export type Message =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; steps: ToolStep[]; pending: boolean; error?: string; seconds?: number };

export type Chat = {
  id: string;
  title: string;
  project: string | null;
  created_at: string;
  messages: number;
  shared: boolean;
  in_memory: boolean;
  facts: number;
};

export type Stats = {
  chats: number;
  chunks: number;
  facts: number;
  by_status: Partial<Record<FactStatus, number>>;
  wiki_sections: number;
  contributors: Record<string, number>;
  review_waiting: number | null;
};

export type ActivityEvent = { ts: string; user: string; user_name: string; action: string; [k: string]: unknown };
