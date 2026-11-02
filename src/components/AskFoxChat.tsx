import React, { useState, useRef, useEffect } from 'react';
import {
  Send, Mic, MicOff, Volume2, Square, Sparkles, Brain, Search, MapPin,
  RefreshCw, Trash2, Download, Bot, User as UserIcon, AlertCircle, ExternalLink
} from 'lucide-react';
import { apiFetch } from '../utils/api';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  model?: string;
  isLocalFallback?: boolean;
  sources?: { title: string; uri: string }[];
  audioUrl?: string;
}

interface AskFoxChatProps {
  onMochiCommand?: (cmd: string) => void;
}

export const AskFoxChat: React.FC<AskFoxChatProps> = ({ onMochiCommand }) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('fox_ai_chat_history');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'msg-welcome',
        role: 'assistant',
        content: "Hello! I am FOX AI, powered by Gemini and equipped with Mochi-Puff 3D, Google Search grounding, Science skills, and full Resume & Job co-pilot intelligence. How can I assist you today?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: 'gemini-3.8-flash'
      }
    ];
  });

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<'gemini-3.8-flash' | 'gemini-4-argon' | 'gemini-3.1-flash-lite'>('gemini-3.8-flash');
  const [enableHighThinking, setEnableHighThinking] = useState(false);
  const [enableSearch, setEnableSearch] = useState(false);
  const [enableMaps, setEnableMaps] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<'Kore' | 'Puck' | 'Zephyr'>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [rolePreset, setRolePreset] = useState<'assistant' | 'coder' | 'scientist' | 'career'>('assistant');

  // Audio / Speech State
  const [isListening, setIsListening] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    try {
      localStorage.setItem('fox_ai_chat_history', JSON.stringify(messages));
    } catch {}
  }, [messages]);

  // Handle Speech Recognition setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(transcript);
        setIsListening(false);
      };

      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setIsListening(true);
      recognitionRef.current.start();
    }
  };

  const stopAudio = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setIsPlayingAudio(false);
  };

  const playTTS = async (text: string) => {
    stopAudio();
    setIsPlayingAudio(true);

    try {
      // Call server Gemini 3.8 Flash TTS endpoint
      const res = await apiFetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: selectedVoice })
      });

      const data = await res.json();
      if (data.audio) {
        const audio = new Audio(`data:audio/wav;base64,${data.audio}`);
        activeAudioRef.current = audio;
        audio.onended = () => setIsPlayingAudio(false);
        audio.onerror = () => fallbackBrowserTTS(text);
        await audio.play();
        return;
      }
      fallbackBrowserTTS(text);
    } catch {
      fallbackBrowserTTS(text);
    }
  };

  const fallbackBrowserTTS = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setIsPlayingAudio(false);
      return;
    }
    const cleanText = text.replace(/[*#_`]/g, '').slice(0, 400);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.05;
    utterance.onend = () => setIsPlayingAudio(false);
    utterance.onerror = () => setIsPlayingAudio(false);
    window.speechSynthesis.speak(utterance);
  };

  const getSystemInstruction = () => {
    switch (rolePreset) {
      case 'coder':
        return 'You are FOX AI Lead Systems Architect. Provide verified TypeScript, Three.js, WebGL, security, and full-stack solutions with production-grade rigor.';
      case 'scientist':
        return 'You are FOX AI Bioscience Co-Pilot. Provide accurate bioinformatics analysis spanning UniProt, AlphaFold, RCSB PDB, PubChem, and PubMed literature citations.';
      case 'career':
        return 'You are FOX AI Career Strategist. Analyze job descriptions, suggest targeted ATS resume adjustments, and craft truthful, high-impact qualifications without fabrication.';
      default:
        return 'You are FOX AI, a helpful, brilliant, friendly, truthful autonomous assistant powered by Gemini. You also control Mochi-Puff the 3D companion.';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    // Check for Mochi-Puff command trigger
    const lower = trimmed.toLowerCase();
    if (lower.includes('boop') || lower.includes('fluff') || lower.includes('velvet') || lower.includes('mochi')) {
      onMochiCommand?.(trimmed);
    }

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await apiFetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          model: enableHighThinking ? 'gemini-4-argon' : selectedModel,
          enableHighThinking,
          enableSearch,
          enableMaps,
          systemInstruction: getSystemInstruction(),
          history: messages.slice(-8)
        })
      });

      const data = await response.json();
      const assistantMessage: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: data.text || 'I processed your request.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model,
        isLocalFallback: data.isLocalFallback,
        sources: data.sources
      };

      setMessages((prev) => [...prev, assistantMessage]);

      if (autoSpeak && data.text) {
        playTTS(data.text);
      }
    } catch (err: any) {
      const errMessage: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: `Error contacting intelligence engine: ${err.message}. Please try again or switch to local engine.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isLocalFallback: true
      };
      setMessages((prev) => [...prev, errMessage]);
    } finally {
      setLoading(false);
    }
  };

  const exportHistory = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(messages, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `fox_ai_chat_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const clearHistory = () => {
    if (confirm('Clear all conversation messages?')) {
      setMessages([]);
      localStorage.removeItem('fox_ai_chat_history');
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden">
      {/* Top Controls Header */}
      <div className="p-3 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        {/* Model & Thinking Selectors */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs">
            <Bot className="w-3.5 h-3.5 text-pink-400" />
            <select
              value={selectedModel}
              onChange={(e: any) => setSelectedModel(e.target.value)}
              className="bg-transparent text-slate-200 outline-none cursor-pointer font-medium"
              aria-label="Select Gemini Model"
            >
              <option value="gemini-3.8-flash" className="bg-slate-900">Gemini 3.8 Flash (Balanced)</option>
              <option value="gemini-4-argon" className="bg-slate-900">Gemini 4 Argon (Complex/STEM)</option>
              <option value="gemini-3.1-flash-lite" className="bg-slate-900">Gemini 3.1 Flash-Lite (Fast)</option>
            </select>
          </div>

          {/* High Thinking Mode Toggle */}
          <button
            onClick={() => {
              const next = !enableHighThinking;
              setEnableHighThinking(next);
              if (next) setSelectedModel('gemini-4-argon');
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              enableHighThinking
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-sm shadow-purple-500/20'
                : 'bg-slate-800/50 text-slate-400 border-slate-700/50 hover:bg-slate-800'
            }`}
            title="High Thinking Mode (ThinkingLevel.HIGH with Gemini 4 Argon)"
            aria-label="Toggle High Thinking Mode"
          >
            <Brain className="w-3.5 h-3.5 text-purple-400" />
            <span>High Thinking {enableHighThinking ? 'ON' : 'OFF'}</span>
          </button>

          {/* Google Search Grounding Toggle */}
          <button
            onClick={() => {
              setEnableSearch(!enableSearch);
              if (!enableSearch) setEnableMaps(false);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              enableSearch
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-sm shadow-blue-500/20'
                : 'bg-slate-800/50 text-slate-400 border-slate-700/50 hover:bg-slate-800'
            }`}
            title="Google Search Grounding via gemini-3.8-flash"
            aria-label="Toggle Google Search Grounding"
          >
            <Search className="w-3.5 h-3.5 text-blue-400" />
            <span>Search Grounding</span>
          </button>

          {/* Google Maps Grounding Toggle */}
          <button
            onClick={() => {
              setEnableMaps(!enableMaps);
              if (!enableMaps) setEnableSearch(false);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              enableMaps
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm shadow-emerald-500/20'
                : 'bg-slate-800/50 text-slate-400 border-slate-700/50 hover:bg-slate-800'
            }`}
            title="Google Maps Grounding via gemini-3.8-flash"
            aria-label="Toggle Google Maps Grounding"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            <span>Maps Grounding</span>
          </button>
        </div>

        {/* Role Preset & Utility Actions */}
        <div className="flex items-center gap-2">
          <select
            value={rolePreset}
            onChange={(e: any) => setRolePreset(e.target.value)}
            className="px-2 py-1 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-300 outline-none cursor-pointer"
            aria-label="Select AI Persona Role"
          >
            <option value="assistant" className="bg-slate-900">Role: AI Assistant</option>
            <option value="coder" className="bg-slate-900">Role: Senior Architect</option>
            <option value="scientist" className="bg-slate-900">Role: Bioscientist</option>
            <option value="career" className="bg-slate-900">Role: Career Strategist</option>
          </select>

          <button
            onClick={exportHistory}
            className="p-1.5 rounded-lg bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Export Conversation JSON"
            aria-label="Export Conversation History"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={clearHistory}
            className="p-1.5 rounded-lg bg-slate-800/50 hover:bg-red-500/20 text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
            title="Clear Chat History"
            aria-label="Clear Conversation History"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 max-w-3xl ${
              msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'bg-gradient-to-tr from-pink-500 to-rose-400 text-white shadow-md shadow-pink-500/30'
              }`}
            >
              {msg.role === 'user' ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            <div
              className={`flex flex-col gap-1 rounded-2xl p-3.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-blue-600/90 text-white rounded-tr-none'
                  : 'bg-slate-900/90 border border-slate-800 text-slate-200 rounded-tl-none'
              }`}
            >
              <div className="whitespace-pre-wrap font-sans">{msg.content}</div>

              {/* Source Grounding Links */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5 text-xs text-blue-300">
                  <span className="font-semibold text-slate-400 text-[11px]">Sources:</span>
                  {msg.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-[11px] transition-colors"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      <span className="truncate max-w-[150px]">{src.title}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Meta details footer */}
              <div className="flex items-center justify-between gap-3 mt-1 text-[10px] text-slate-400">
                <span className="font-mono">{msg.timestamp}</span>
                <div className="flex items-center gap-2">
                  {msg.model && (
                    <span className="px-1.5 py-0.2 rounded bg-slate-800/80 text-pink-300 font-mono">
                      {msg.model}
                    </span>
                  )}
                  {msg.role === 'assistant' && (
                    <button
                      onClick={() => playTTS(msg.content)}
                      className="p-1 hover:text-pink-300 transition-colors cursor-pointer"
                      title="Play with Gemini 3.8 Flash TTS"
                      aria-label="Play response with Text-to-Speech"
                    >
                      <Volume2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3 max-w-xl mr-auto">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-400 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 animate-spin" />
            </div>
            <div className="rounded-2xl rounded-tl-none p-3.5 bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-pink-400" />
              <span>FOX AI reasoning with {enableHighThinking ? 'Gemini 4 Argon (High Thinking)' : selectedModel}...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Audio Playback Floating Bar */}
      {isPlayingAudio && (
        <div className="px-4 py-2 bg-pink-950/60 border-t border-pink-500/30 flex items-center justify-between text-xs text-pink-200">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-pink-400 animate-pulse" />
            <span>Speaking via Gemini 3.8 Flash TTS ({selectedVoice})</span>
          </div>
          <button
            onClick={stopAudio}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-pink-500/30 hover:bg-pink-500/50 text-white font-medium cursor-pointer"
            aria-label="Stop audio playback"
          >
            <Square className="w-3 h-3 fill-white" />
            <span>Stop</span>
          </button>
        </div>
      )}

      {/* Input Form Bar */}
      <form onSubmit={handleSend} className="p-3 bg-slate-900/90 border-t border-slate-800 flex items-center gap-2">
        {/* Voice Input Button */}
        <button
          type="button"
          onClick={toggleListening}
          className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
            isListening
              ? 'bg-red-500/20 text-red-400 border-red-500/50 animate-pulse'
              : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700'
          }`}
          title={isListening ? 'Listening... click to stop' : 'Speak message (Voice Recognition)'}
          aria-label={isListening ? 'Stop listening' : 'Start voice input'}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        {/* Text Input */}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isListening
              ? 'Listening to speech...'
              : 'Ask FOX AI anything, paste a question, or test "Boop Mochi"...'
          }
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-pink-500 transition-colors"
          aria-label="Message prompt input"
        />

        {/* TTS Toggle */}
        <button
          type="button"
          onClick={() => setAutoSpeak(!autoSpeak)}
          className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
            autoSpeak
              ? 'bg-pink-500/20 text-pink-300 border-pink-500/50'
              : 'bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-700'
          }`}
          title={autoSpeak ? 'Auto-speak enabled' : 'Auto-speak disabled'}
          aria-label="Toggle Auto-Speak"
        >
          <Volume2 className="w-4 h-4" />
        </button>

        {/* Send Button */}
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold text-xs tracking-wide shadow-md shadow-pink-500/30 disabled:opacity-50 disabled:pointer-events-none transition-all cursor-pointer"
          aria-label="Send message"
        >
          <span>Send</span>
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
