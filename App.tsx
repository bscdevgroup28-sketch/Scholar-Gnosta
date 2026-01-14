import React, { useState, useRef, useEffect, useCallback } from 'react';
import { PdfViewer } from './components/PdfViewer';
import { Sidebar } from './components/Sidebar';
import { TabView, Note, ChatMessage, SelectionData } from './types';
import { explainSelection, LiveSession } from './services/gemini';
import { Upload, Sparkles, X, AlertCircle } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

export default function App() {
  // --- State ---
  const [file, setFile] = useState<File | null>(null);
  const [activeTab, setActiveTab] = useState<TabView>(TabView.CHAT);
  const [notes, setNotes] = useState<Note[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  // PDF Context
  const [fullDocumentText, setFullDocumentText] = useState<string>("");
  
  // Selection UI
  const [selection, setSelection] = useState<SelectionData | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live API
  const [isLiveActive, setIsLiveActive] = useState(false);
  const liveSessionRef = useRef<LiveSession | null>(null);
  const [audioVolume, setAudioVolume] = useState(0); // Fake volume metric for visualizer
  const screenshotFnRef = useRef<(() => Promise<string | null>)>(async () => null);
  const videoIntervalRef = useRef<number | null>(null);

  // --- Handlers ---

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setNotes([]); // Reset notes for new file
      setMessages([]);
      setSelection(null);
      setFullDocumentText("");
    }
  };

  const handleTextSelected = useCallback((text: string, rect: DOMRect) => {
    setSelection({ text, rect });
  }, []);

  const clearSelection = () => {
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleExplain = async () => {
    if (!selection) return;
    
    setIsExplaining(true);
    setError(null);

    try {
      const result = await explainSelection(
        selection.text, 
        fullDocumentText, // Pass full context
        file?.name || "Document"
      );

      const newNote: Note = {
        id: uuidv4(),
        timestamp: Date.now(),
        // We set pageNumber to 0 or derive it if we tracked it per selection, 
        // but for now we simplify since we have full context.
        pageNumber: 0, 
        ...result
      };

      setNotes(prev => [newNote, ...prev]);
      setActiveTab(TabView.NOTES);
      clearSelection();
    } catch (err) {
      setError("Failed to generate explanation. Please try again.");
      console.error(err);
    } finally {
      setIsExplaining(false);
    }
  };

  const handleDocumentLoaded = useCallback((fullText: string) => {
    setFullDocumentText(fullText);
    console.log("Full document text extracted:", fullText.length, "characters");
  }, []);

  const deleteNote = (id: string) => {
    setNotes(prev => prev.filter(n => n.id !== id));
  };

  // --- Live API Logic ---

  const toggleLive = async () => {
    if (isLiveActive) {
      // Disconnect
      if (liveSessionRef.current) {
        await liveSessionRef.current.disconnect();
        liveSessionRef.current = null;
      }
      if (videoIntervalRef.current) {
        clearInterval(videoIntervalRef.current);
        videoIntervalRef.current = null;
      }
      setIsLiveActive(false);
      setAudioVolume(0);
    } else {
      // Connect
      const session = new LiveSession({
        onOpen: () => {
            console.log("Live Session Open");
            setIsLiveActive(true);
            
            // Start video streaming (1 FPS)
            videoIntervalRef.current = window.setInterval(async () => {
                const b64 = await screenshotFnRef.current();
                if (b64 && liveSessionRef.current) {
                    liveSessionRef.current.sendVideoFrame(b64);
                }
            }, 2000); // Every 2 seconds to be safe on bandwidth
        },
        onAudioData: (b64) => {
            // Visualize audio simply by setting volume high randomly when data arrives
            setAudioVolume(Math.random());
            setTimeout(() => setAudioVolume(0), 200);
        },
        onTextData: (text, isUser) => {
            if (!isUser && text.length > 5) {
               // Optional: Add live captions to chat
            }
        },
        onClose: () => {
            console.log("Live Session Closed");
            setIsLiveActive(false);
        },
        onError: (e) => {
            console.error("Live Session Error", e);
            setError("Live session connection failed.");
            setIsLiveActive(false);
        }
      });
      
      liveSessionRef.current = session;
      await session.connect();
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      liveSessionRef.current?.disconnect();
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
    };
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden">
      
      {/* Left: Document Viewer */}
      <div className="flex-1 relative min-w-0">
        <div className="absolute top-4 left-4 z-20">
             <label className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-md border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                <Upload size={16} className="text-brand-600" />
                <span className="text-sm font-medium text-slate-700">Open PDF</span>
                <input 
                    type="file" 
                    accept=".pdf" 
                    onChange={handleFileUpload} 
                    className="hidden" 
                />
            </label>
        </div>
        
        <PdfViewer 
          file={file} 
          onTextSelected={handleTextSelected} 
          onDocumentLoaded={handleDocumentLoaded}
          screenshotRef={screenshotFnRef}
        />

        {/* Floating Explain Button */}
        {selection && (
           <div 
             className="absolute z-50 bg-white rounded-lg shadow-xl border border-indigo-100 p-2 animate-in fade-in zoom-in duration-200"
             style={{ 
               bottom: '40px',
               left: '50%',
               transform: 'translateX(-50%)'
             }}
           >
             <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 font-medium px-2 border-r border-slate-200">
                    {selection.text.length > 30 ? selection.text.substring(0, 30) + "..." : selection.text}
                </span>
                <button 
                    onClick={handleExplain}
                    disabled={isExplaining}
                    className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-md hover:bg-brand-700 transition-colors shadow-sm disabled:opacity-70"
                >
                    {isExplaining ? <Sparkles className="animate-spin" size={16} /> : <Sparkles size={16} />}
                    <span className="text-sm font-semibold">Explain This</span>
                </button>
                <button onClick={clearSelection} className="text-slate-400 hover:text-slate-600 p-1">
                    <X size={18} />
                </button>
             </div>
           </div>
        )}

        {/* Error Toast */}
        {error && (
            <div className="absolute top-20 left-1/2 transform -translate-x-1/2 bg-red-50 text-red-600 px-4 py-3 rounded-lg shadow-lg border border-red-200 flex items-center gap-2 z-50">
                <AlertCircle size={20} />
                <span className="text-sm font-medium">{error}</span>
                <button onClick={() => setError(null)} className="ml-2"><X size={16}/></button>
            </div>
        )}
      </div>

      {/* Right: Sidebar */}
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab}
        notes={notes}
        messages={messages}
        isLiveActive={isLiveActive}
        toggleLive={toggleLive}
        onDeleteNote={deleteNote}
        audioVolume={audioVolume}
      />
    </div>
  );
}
