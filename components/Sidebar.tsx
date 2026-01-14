import React, { useRef, useEffect } from 'react';
import { MessageSquare, BookOpen, Trash2, Volume2, Mic, MicOff } from 'lucide-react';
import { TabView, Note, ChatMessage } from '../types';
import ReactMarkdown from 'react-markdown';
import clsx from 'clsx';

interface SidebarProps {
  activeTab: TabView;
  setActiveTab: (tab: TabView) => void;
  notes: Note[];
  messages: ChatMessage[];
  isLiveActive: boolean;
  onDeleteNote: (id: string) => void;
  toggleLive: () => void;
  audioVolume: number; // 0-1 for visualizer
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  activeTab, 
  setActiveTab, 
  notes, 
  messages, 
  isLiveActive,
  onDeleteNote,
  toggleLive,
  audioVolume
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto scroll chat
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="flex flex-col h-full bg-white border-l border-slate-200 w-96 shadow-xl z-20">
      
      {/* Header Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab(TabView.CHAT)}
          className={clsx(
            "flex-1 py-4 text-sm font-semibold flex items-center justify-center space-x-2 transition-colors",
            activeTab === TabView.CHAT 
              ? "border-b-2 border-brand-600 text-brand-700 bg-brand-50" 
              : "text-slate-500 hover:text-slate-700"
          )}
        >
          <MessageSquare size={16} />
          <span>Assistant</span>
        </button>
        <button
          onClick={() => setActiveTab(TabView.NOTES)}
          className={clsx(
            "flex-1 py-4 text-sm font-semibold flex items-center justify-center space-x-2 transition-colors",
            activeTab === TabView.NOTES 
              ? "border-b-2 border-brand-600 text-brand-700 bg-brand-50" 
              : "text-slate-500 hover:text-slate-700"
          )}
        >
          <BookOpen size={16} />
          <span>Notes ({notes.length})</span>
        </button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50 relative" ref={scrollRef}>
        
        {/* Chat Tab */}
        {activeTab === TabView.CHAT && (
          <div className="p-4 space-y-4">
             {/* Live Control Banner */}
            <div className={clsx(
                "rounded-lg p-4 mb-4 transition-all duration-300",
                isLiveActive ? "bg-indigo-600 text-white shadow-md" : "bg-white border border-slate-200"
            )}>
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2">
                        {isLiveActive ? <Mic className="animate-pulse" size={18} /> : <MicOff size={18} className="text-slate-400"/>}
                        <span className={clsx("font-semibold text-sm", !isLiveActive && "text-slate-700")}>
                            {isLiveActive ? "Voice Session Active" : "Voice Assistant"}
                        </span>
                    </div>
                    <button 
                        onClick={toggleLive}
                        className={clsx(
                            "text-xs px-3 py-1 rounded-full font-medium transition-colors",
                            isLiveActive 
                                ? "bg-indigo-500 hover:bg-indigo-400 text-white" 
                                : "bg-brand-600 hover:bg-brand-700 text-white"
                        )}
                    >
                        {isLiveActive ? "End Session" : "Start Live"}
                    </button>
                </div>
                
                {/* Simple Audio Visualizer */}
                {isLiveActive && (
                    <div className="h-8 flex items-center justify-center space-x-1">
                        {[...Array(5)].map((_, i) => (
                            <div 
                                key={i}
                                className="w-1 bg-white/80 rounded-full transition-all duration-75"
                                style={{ 
                                    height: `${Math.max(20, Math.random() * audioVolume * 100)}%` 
                                }}
                            />
                        ))}
                    </div>
                )}
                <p className={clsx("text-xs mt-2", isLiveActive ? "text-indigo-200" : "text-slate-400")}>
                    {isLiveActive 
                        ? "Listening... Speak to discuss the document." 
                        : "Enable voice to discuss the document in real-time."}
                </p>
            </div>

            {/* Message Stream (Only shows text summary/transcripts for now) */}
            {messages.length === 0 && !isLiveActive && (
                <div className="text-center text-slate-400 mt-10">
                    <p>Select text in the document and click "Explain" to generate notes, or start a voice session.</p>
                </div>
            )}

            {messages.map((msg) => (
              <div 
                key={msg.id} 
                className={clsx(
                    "p-3 rounded-lg text-sm max-w-[90%]",
                    msg.role === 'user' ? "ml-auto bg-brand-600 text-white" : "mr-auto bg-white border border-slate-200 text-slate-800"
                )}
              >
                <div className="prose prose-sm max-w-none">
                     <ReactMarkdown>{msg.text}</ReactMarkdown>
                </div>
                <span className="text-[10px] opacity-70 block mt-1 text-right">
                    {new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                </span>
              </div>
            ))}
            
            {/* Visual spacer for bottom */}
            <div className="h-4"></div>
          </div>
        )}

        {/* Notes Tab */}
        {activeTab === TabView.NOTES && (
          <div className="p-4 space-y-4">
            {notes.length === 0 && (
                <div className="text-center text-slate-400 mt-10 p-6">
                    <BookOpen size={48} className="mx-auto mb-2 opacity-20" />
                    <p>No notes yet.</p>
                    <p className="text-xs mt-2">Highlight text in the PDF to add an explanation.</p>
                </div>
            )}
            {notes.map((note) => (
              <div key={note.id} className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 group relative">
                <button 
                    onClick={() => onDeleteNote(note.id)}
                    className="absolute top-2 right-2 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                    <Trash2 size={16} />
                </button>
                
                <div className="mb-3">
                    <div className="text-xs font-bold text-brand-600 uppercase tracking-wider mb-1">
                        Page {note.pageNumber} Selection
                    </div>
                    <blockquote className="text-slate-600 italic border-l-2 border-brand-200 pl-3 text-sm mb-3 font-serif">
                        "{note.selectedText}"
                    </blockquote>
                </div>

                <div className="mb-3">
                     <div className="text-xs font-bold text-indigo-600 uppercase tracking-wider mb-1">
                        Explanation
                    </div>
                    <p className="text-slate-800 text-sm leading-relaxed">
                        {note.explanation}
                    </p>
                </div>

                <div className="bg-slate-50 p-2 rounded border border-slate-100 mt-2">
                    <span className="text-[10px] text-slate-500 font-mono block">CITATION</span>
                    <p className="text-xs text-slate-700 font-medium select-all">
                        {note.citation}
                    </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
