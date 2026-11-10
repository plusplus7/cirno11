export interface GuestMessage {
  id: string;
  threadId: string;
  nickname: string;
  body: string;
  createdAt: number;
  owner: boolean;
  deleted: boolean;
  replyTo?: { id: string; nickname: string; deleted: boolean };
}
export interface GuestThread {
  id: string;
  articleKey: string | null;
  source: { title: string; href: string } | null;
  root: GuestMessage;
  replies: GuestMessage[];
  replyCount: number;
  hidden?: boolean;
}
export interface GuestPage<T> {
  items: T[];
  nextCursor?: string;
}
export interface GuestConfig {
  sitekey: string;
  enabled: boolean;
}
