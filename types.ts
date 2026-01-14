export interface Note {
  id: string;
  selectedText: string;
  explanation: string;
  citation: string;
  pageNumber: number;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp: number;
}

export interface PdfContext {
  pageNumber: number;
  totalPages: number;
  textRaw?: string;
}

export enum TabView {
  CHAT = 'CHAT',
  NOTES = 'NOTES'
}

export interface SelectionData {
  text: string;
  rect: DOMRect | null;
}
