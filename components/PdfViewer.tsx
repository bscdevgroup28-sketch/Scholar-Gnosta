import React, { useState, useRef, useEffect } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ZoomIn, ZoomOut, Loader2, Highlighter } from 'lucide-react';

// Set worker to CDN for zero-config
const pdfjsVersion = pdfjs.version || '4.4.168';
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsVersion}/build/pdf.worker.min.mjs`;

interface PdfViewerProps {
  file: File | null;
  onTextSelected: (text: string, rect: DOMRect) => void;
  onDocumentLoaded: (fullText: string) => void;
  screenshotRef: React.MutableRefObject<() => Promise<string | null>>;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({ file, onTextSelected, onDocumentLoaded, screenshotRef }) => {
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.2);
  const containerRef = useRef<HTMLDivElement>(null);

  const onDocumentLoadSuccess = async (pdf: pdfjs.PDFDocumentProxy) => {
    setNumPages(pdf.numPages);
    
    // Extract full text from all pages for AI context
    try {
      const textPromises = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        textPromises.push(
          pdf.getPage(i).then(page => 
            page.getTextContent().then(content => 
              content.items.map((item: any) => item.str).join(' ')
            )
          )
        );
      }
      
      const pageTexts = await Promise.all(textPromises);
      const fullDocumentText = pageTexts.join('\n\n');
      onDocumentLoaded(fullDocumentText);
    } catch (e) {
      console.error("Error extracting full document text:", e);
    }
  };

  // Text Selection Handler
  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      onTextSelected(selection.toString(), rect);
    }
  };

  // Expose screenshot capability (Finds the first visible page)
  useEffect(() => {
    screenshotRef.current = async () => {
        if (!containerRef.current) return null;
        
        // Find the first visible canvas
        const canvases = containerRef.current.querySelectorAll('canvas');
        for (const canvas of canvases) {
            const rect = canvas.getBoundingClientRect();
            // Check if any part of the page is in the viewport
            if (rect.bottom > 0 && rect.top < window.innerHeight) {
                return canvas.toDataURL('image/jpeg', 0.6).split(',')[1];
            }
        }
        return null;
    };
  }, [numPages, scale]);

  if (!file) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 bg-slate-50 border-r border-slate-200">
        <div className="p-8 border-2 border-dashed border-slate-300 rounded-lg text-center">
            <Highlighter className="w-12 h-12 mx-auto mb-4 text-slate-300" />
            <p className="text-lg font-medium">No document loaded</p>
            <p className="text-sm">Upload a PDF to begin your review</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-200" onMouseUp={handleMouseUp}>
      {/* Toolbar */}
      <div className="bg-white border-b border-slate-200 p-2 flex items-center justify-between shadow-sm z-10 sticky top-0">
        <div className="flex items-center space-x-2 px-2">
            <span className="text-sm font-medium text-slate-600">
                {numPages} Pages
            </span>
        </div>
        
        <div className="flex items-center space-x-2">
            <button onClick={() => setScale(s => Math.max(0.5, s - 0.1))} className="p-1 hover:bg-slate-100 rounded">
                <ZoomOut size={18} />
            </button>
            <span className="text-xs w-12 text-center">{Math.round(scale * 100)}%</span>
            <button onClick={() => setScale(s => Math.min(3, s + 0.1))} className="p-1 hover:bg-slate-100 rounded">
                <ZoomIn size={18} />
            </button>
        </div>
      </div>

      {/* PDF Canvas Container */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-8 flex flex-col items-center space-y-4"
      >
        <Document
          file={file}
          onLoadSuccess={onDocumentLoadSuccess}
          loading={
            <div className="flex items-center space-x-2 text-brand-600 mt-20">
                <Loader2 className="animate-spin" />
                <span>Processing Document...</span>
            </div>
          }
          className="flex flex-col items-center"
        >
          {Array.from(new Array(numPages), (el, index) => (
            <div 
              key={`page_${index + 1}`} 
              className="mb-6 shadow-lg border border-slate-300 bg-white"
            >
              <Page 
                pageNumber={index + 1} 
                scale={scale} 
                renderTextLayer={true} 
                renderAnnotationLayer={true}
                className="pdf-page"
              />
            </div>
          ))}
        </Document>
      </div>
    </div>
  );
};
