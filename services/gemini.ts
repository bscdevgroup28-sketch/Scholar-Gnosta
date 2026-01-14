import { GoogleGenAI, LiveServerMessage, Modality, Type, Schema } from "@google/genai";
import { Note } from "../types";

// Initialize Gemini Client
const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// --- Text Generation Service (for Explanations) ---

const EXPLAIN_MODEL = 'gemini-3-pro-preview'; // Using Pro for deep reasoning capabilities
const SYSTEM_INSTRUCTION_EXPLAIN = `
You are a doctoral-level research assistant. Your goal is to translate complex academic concepts into understandable explanations without losing nuance. 
Always provide credible, verifiable information. 
When explaining a selected text, you must provide:
1. A simplified explanation of the concept, considering the FULL context of the document.
2. A proper in-text citation format (APA 7th edition preferred) based on the provided metadata if available.
`;

export const explainSelection = async (
  selectedText: string,
  fullContext: string,
  documentTitle: string = "Unknown Document"
): Promise<Omit<Note, 'id' | 'timestamp' | 'pageNumber'>> => {
  
  const prompt = `
    Document Title: ${documentTitle}
    
    FULL DOCUMENT TEXT:
    """${fullContext}"""
    
    SELECTED TEXT TO EXPLAIN:
    """${selectedText}"""
    
    Please explain the selected text in the context of the FULL document provided above. 
    Simplify the language for a doctoral student reviewing literature.
    Provide an APA style in-text citation for this excerpt.
  `;

  // Define schema for structured output
  const responseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      explanation: {
        type: Type.STRING,
        description: "The simplified explanation of the concept."
      },
      citation: {
        type: Type.STRING,
        description: "The APA formatted in-text citation (e.g., (Smith, 2023))."
      }
    },
    required: ["explanation", "citation"]
  };

  try {
    const response = await ai.models.generateContent({
      model: EXPLAIN_MODEL,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION_EXPLAIN,
        responseMimeType: "application/json",
        responseSchema: responseSchema
      }
    });

    const jsonText = response.text || "{}";
    const result = JSON.parse(jsonText);

    return {
      selectedText,
      explanation: result.explanation,
      citation: result.citation
    };
  } catch (error) {
    console.error("Error explaining text:", error);
    throw error;
  }
};

// --- Live API Service (for Voice/Video Context) ---

const LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';

interface LiveSessionCallbacks {
  onOpen: () => void;
  onAudioData: (base64Audio: string) => void;
  onTextData: (text: string, isUser: boolean) => void;
  onClose: () => void;
  onError: (error: any) => void;
}

export class LiveSession {
  private sessionPromise: Promise<any> | null = null;
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private audioStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private nextStartTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private active = false;

  constructor(private callbacks: LiveSessionCallbacks) {}

  async connect() {
    this.active = true;
    
    // Setup Audio Contexts
    this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    // Get Mic Stream
    try {
      this.audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      console.error("Microphone access denied", e);
      this.callbacks.onError(e);
      return;
    }

    this.sessionPromise = ai.live.connect({
      model: LIVE_MODEL,
      callbacks: {
        onopen: () => {
          this.callbacks.onOpen();
          this.startAudioStreaming();
        },
        onmessage: async (message: LiveServerMessage) => {
          this.handleServerMessage(message);
        },
        onclose: () => {
          this.callbacks.onClose();
          this.cleanup();
        },
        onerror: (e) => {
          this.callbacks.onError(e);
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: "You are a helpful, academic research partner. You are discussing a document with a doctoral student. Keep your answers concise, scholarly, yet easy to understand. When the user shows you a document page, read it and help them understand.",
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      }
    });
  }

  private startAudioStreaming() {
    if (!this.inputAudioContext || !this.audioStream || !this.sessionPromise) return;

    const source = this.inputAudioContext.createMediaStreamSource(this.audioStream);
    this.processor = this.inputAudioContext.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (!this.active) return;
      
      const inputData = e.inputBuffer.getChannelData(0);
      const pcmBlob = this.createPcmBlob(inputData);
      
      this.sessionPromise?.then(session => {
        session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    source.connect(this.processor);
    this.processor.connect(this.inputAudioContext.destination);
  }

  // Send a video frame (screenshot of the PDF) to the model
  public sendVideoFrame(base64Image: string) {
    if (!this.active || !this.sessionPromise) return;
    
    this.sessionPromise.then(session => {
        session.sendRealtimeInput({
            media: {
                mimeType: 'image/jpeg',
                data: base64Image
            }
        });
    });
  }

  private async handleServerMessage(message: LiveServerMessage) {
    // Handle Text Transcription
    if (message.serverContent?.outputTranscription) {
      this.callbacks.onTextData(message.serverContent.outputTranscription.text, false);
    }
    if (message.serverContent?.inputTranscription) {
       // We can surface user text if needed, but usually we just want model output
    }

    // Handle Audio Output
    const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
    if (base64Audio && this.outputAudioContext) {
      // Pass raw base64 to visualizer if needed
      this.callbacks.onAudioData(base64Audio);
      
      this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
      
      const audioBuffer = await this.decodeAudioData(
        this.base64ToBytes(base64Audio),
        this.outputAudioContext
      );

      const source = this.outputAudioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.outputAudioContext.destination);
      
      source.addEventListener('ended', () => {
        this.sources.delete(source);
      });

      source.start(this.nextStartTime);
      this.nextStartTime += audioBuffer.duration;
      this.sources.add(source);
    }

    if (message.serverContent?.interrupted) {
        this.sources.forEach(s => s.stop());
        this.sources.clear();
        this.nextStartTime = 0;
    }
  }

  async disconnect() {
    this.active = false;
    this.sessionPromise?.then(session => session.close());
    this.cleanup();
  }

  private cleanup() {
    this.audioStream?.getTracks().forEach(track => track.stop());
    this.processor?.disconnect();
    this.inputAudioContext?.close();
    this.outputAudioContext?.close();
    this.sources.forEach(s => s.stop());
    this.sources.clear();
  }

  // Helpers
  private createPcmBlob(data: Float32Array) {
    const l = data.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      int16[i] = data[i] * 32768;
    }
    const uint8 = new Uint8Array(int16.buffer);
    let binary = '';
    const len = uint8.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(uint8[i]);
    }
    const b64 = btoa(binary);

    return {
      data: b64,
      mimeType: 'audio/pcm;rate=16000'
    };
  }

  private base64ToBytes(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  private async decodeAudioData(data: Uint8Array, ctx: AudioContext): Promise<AudioBuffer> {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length; 
    const buffer = ctx.createBuffer(1, frameCount, 24000); // Live API returns 24kHz mono
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i] / 32768.0;
    }
    return buffer;
  }
}
