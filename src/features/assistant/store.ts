import { useEffect, useState } from 'react';
import type { AssistantMessage } from './stream';

export interface Conversation {
  id: string;
  title: string;
  subject?: string;
  updatedAt: number;
  messages: AssistantMessage[];
}

const MAX_CONVERSATIONS = 30;
const key = (userId: string) => `studysphere.assistant.${userId}`;

function load(userId: string): Conversation[] {
  try {
    const raw = localStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as Conversation[]) : [];
  } catch {
    return [];
  }
}

/** Assistant conversations, kept on this device per signed-in user. */
export function useConversations(userId: string) {
  const [conversations, setConversations] = useState<Conversation[]>(() => load(userId));

  useEffect(() => {
    const trimmed = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CONVERSATIONS);
    try {
      localStorage.setItem(key(userId), JSON.stringify(trimmed));
    } catch {
      /* storage full: keep working in memory */
    }
  }, [conversations, userId]);

  return [conversations, setConversations] as const;
}
