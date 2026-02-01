
import React, { useState, useEffect, useRef } from 'react';
import Layout from './components/Layout';
import { createChat, connectLive, decode, encode, decodeAudioData, summarizeText, generateComplexContent, createPcmBlob, textToSpeech } from './services/geminiService';
import { Message, MessageRole, VoiceState, Persona, PersonaType, MessageCategory, SupportedLanguage, ResponseMode } from './types';
import VoiceIndicator from './components/VoiceIndicator';
import EmployeeAssistant from './components/EmployeeAssistant';
import QuickReplies from './components/QuickReplies';
// @ts-ignore
import html2pdf from 'html2pdf.js';

const personas: Record<PersonaType, Persona> = {
  saud: {
    id: 'saud',
    name: 'سعود',
    title: 'مساعدك الجمركي الميداني',
    dialect: 'اللهجة الإماراتية المحلية الأصيلة',
    avatar: '🧔',
    color: 'amber',
    voice: 'Fenrir',
    gender: 'male'
  },
  sara: {
    id: 'sara',
    name: 'سارة',
    title: 'خبيرة الإجراءات والسياسات',
    dialect: 'اللغة العربية المهنية والواضحة',
    avatar: '👩‍💼',
    color: 'indigo',
    voice: 'Puck',
    gender: 'female'
  }
};

const colorThemeMap: Record<string, { accent: string, text: string, cardBg: string }> = {
  indigo: { accent: 'bg-indigo-600', text: 'text-indigo-600', cardBg: 'from-indigo-900 to-indigo-800' },
  amber: { accent: 'bg-amber-600', text: 'text-amber-600', cardBg: 'from-amber-900 to-amber-800' }
};

const greetings: Record<PersonaType, Record<string, string>> = {
  saud: {
    ar: `مرحبا ملايين بزميلي، أنا سعود! 🧔✨\n\nيا حيّك في الميدان. أبشر بالسعد، أنا هنا عشان أوقف وياك وأساعدك في أي شي جمركي شاغل بالك. خبرني، وش اليديد عندك اليوم؟ فالك طيب!`,
    en: `Welcome millions, I'm Saud! 🧔✨\n\nGreetings in the field. I'm here to support you in any customs matter on your mind. Tell me, what's new today? Consider it done!`
  },
  sara: {
    ar: `أهلاً بك زميلي العزيز، أنا سارة. 👩‍💼\n\nيسعدني أن أكون مستشارتك في الإجراءات والسياسات الجمركية لضمان أعلى مستويات الدقة والامتثال. كيف يمكنني دعم عملياتك اليوم؟`,
    en: `Welcome dear colleague, I'm Sara. 👩‍💼\n\nI'm delighted to be your consultant on customs procedures and policies to ensure the highest levels of accuracy and compliance. How can I support your operations today?`
  }
};

const categoryConfigs: Record<MessageCategory, { label: string, icon: string, bg: string, text: string, border: string, glow: string, bubbleBg: string }> = {
  information: { label: 'معلومة', icon: 'fa-info-circle', bg: 'bg-blue-600', text: 'text-white', border: 'border-blue-500', glow: 'shadow-[0_0_20px_rgba(59,130,246,0.2)]', bubbleBg: 'bg-slate-900' },
  procedure: { label: 'إجراء', icon: 'fa-list-check', bg: 'bg-emerald-600', text: 'text-white', border: 'border-emerald-500', glow: 'shadow-[0_0_20px_rgba(16,185,129,0.2)]', bubbleBg: 'bg-slate-900' },
  draft: { label: 'مسودة', icon: 'fa-file-pen', bg: 'bg-purple-600', text: 'text-white', border: 'border-purple-500', glow: 'shadow-[0_0_20px_rgba(168,85,247,0.2)]', bubbleBg: 'bg-slate-900' },
  clarification: { label: 'توضيح', icon: 'fa-building-columns', bg: 'bg-amber-600', text: 'text-white', border: 'border-amber-500', glow: 'shadow-[0_0_20_rgba(245,158,11,0.2)]', bubbleBg: 'bg-slate-900' },
  general: { label: 'رد', icon: 'fa-comment-dots', bg: 'bg-slate-600', text: 'text-white', border: 'border-slate-500', glow: '', bubbleBg: 'bg-slate-900' }
};

const App: React.FC = () => {
  const [selectedPersonaId, setSelectedPersonaId] = useState<PersonaType | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>('ar');
  const [responseMode, setResponseMode] = useState<ResponseMode>('text'); 
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [activeTooltipIdx, setActiveTooltipIdx] = useState<number | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceState>({ isActive: false, isConnecting: false, error: null });
  const [callDuration, setCallDuration] = useState(0);
  const [currentlyPlayingIdx, setCurrentlyPlayingIdx] = useState<number | null>(null);

  const activePersona = selectedPersonaId ? personas[selectedPersonaId] : personas['saud'];
  const theme = colorThemeMap[activePersona.color];

  const chatRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const liveSessionRef = useRef<any>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const callTimerRef = useRef<any>(null);

  useEffect(() => {
    if (selectedPersonaId) {
      chatRef.current = createChat(activePersona, selectedLanguage);
    }
  }, [selectedPersonaId, selectedLanguage]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  const handleStartConversation = (pId: PersonaType) => {
    setSelectedPersonaId(pId);
    setMessages([{
      role: MessageRole.MODEL,
      text: greetings[pId][selectedLanguage] || greetings[pId]['ar'],
      timestamp: new Date(),
      personaId: pId,
      category: 'general'
    }]);
  };

  const stopAllAudio = () => {
    activeAudioSourcesRef.current.forEach(source => {
      try { source.stop(); } catch(e) {}
    });
    activeAudioSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setCurrentlyPlayingIdx(null);
  };

  const playBase64Audio = async (base64: string, idx?: number) => {
    if (!outputAudioContextRef.current) {
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = outputAudioContextRef.current;
    nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
    const audioBuffer = await decodeAudioData(decode(base64), ctx, 24000, 1);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.addEventListener('ended', () => {
      activeAudioSourcesRef.current.delete(source);
      if (idx !== undefined && activeAudioSourcesRef.current.size === 0) {
        setCurrentlyPlayingIdx(null);
      }
    });
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += audioBuffer.duration;
    activeAudioSourcesRef.current.add(source);
    if (idx !== undefined) setCurrentlyPlayingIdx(idx);
  };

  const handleSendMessage = async (e?: React.FormEvent, customText?: string, isComplex: boolean = false, fileData?: { data: string, mimeType: string }, category?: MessageCategory) => {
    if (e) e.preventDefault();
    const msg = (customText || inputText).trim();
    if (!msg || isLoading) return;
    
    setInputText('');
    setMessages(prev => [...prev, { role: MessageRole.USER, text: msg, timestamp: new Date() }]);
    setIsLoading(true);

    try {
      let responseText = "";
      if (isComplex || fileData) {
        responseText = await generateComplexContent(activePersona, selectedLanguage, msg, fileData);
      } else {
        const result = await chatRef.current.sendMessage({ message: msg });
        responseText = result.text;
      }
      
      let details: string | undefined = undefined;
      const warningKeywords = ['غرامة', 'مخالفة', 'تحذير', 'تنبيه', 'قانون', 'رسوم', 'تأخير', 'ممنوع', 'تلاعب'];
      if (warningKeywords.some(key => responseText.includes(key))) {
        details = "تنبيه جمركي: الرد يتضمن معلومات هامة تتطلب الانتباه الفوري أو مراجعة قانونية.";
        if (!isAssistantOpen) setUnreadAlerts(prev => prev + 1);
      }

      setMessages(prev => [
        ...prev, { 
          role: MessageRole.MODEL, 
          text: responseText, 
          timestamp: new Date(), 
          personaId: selectedPersonaId!,
          category: category || 'general',
          details: details,
          isDismissed: false
        }
      ]);
      setIsLoading(false);
    } catch (err) {
      console.error(err);
      setIsLoading(false);
    }
  };

  const toggleVoiceMode = async (forceStop = false) => {
    if (voiceState.isActive || forceStop) {
      if (liveSessionRef.current) {
        try { liveSessionRef.current.close(); } catch(e) {}
      }
      if (inputAudioContextRef.current) {
        try { inputAudioContextRef.current.close(); } catch(e) {}
      }
      stopAllAudio();
      setVoiceState({ isActive: false, isConnecting: false, error: null });
      return;
    }

    setVoiceState(prev => ({ ...prev, isConnecting: true }));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputAudioContextRef.current = inputCtx;
      nextStartTimeRef.current = 0;

      const sessionPromise = connectLive(activePersona, selectedLanguage, {
        onopen: () => {
          setVoiceState({ isActive: true, isConnecting: false, error: null });
          const source = inputCtx.createMediaStreamSource(stream);
          const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
          scriptProcessor.onaudioprocess = (e) => {
            const inputData = e.inputBuffer.getChannelData(0);
            sessionPromise.then(activeSession => {
              activeSession.sendRealtimeInput({ media: createPcmBlob(inputData) });
            });
          };
          source.connect(scriptProcessor);
          scriptProcessor.connect(inputCtx.destination);
        },
        onmessage: async (m: any) => {
          const base64Audio = m.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (base64Audio) playBase64Audio(base64Audio);
          if (m.serverContent?.interrupted) stopAllAudio();
        },
        onerror: (e: any) => {
          console.error('Voice Error:', e);
          setVoiceState({ isActive: false, isConnecting: false, error: "فشل الاتصال الصوتي" });
        },
        onclose: () => {
          setVoiceState({ isActive: false, isConnecting: false, error: null });
          stopAllAudio();
        }
      });
      sessionPromise.then(session => { liveSessionRef.current = session; });
    } catch (err) {
      setVoiceState({ isActive: false, isConnecting: false, error: "يجب السماح بالوصول للميكروفون" });
    }
  };

  const handleModeChange = (mode: ResponseMode) => {
    stopAllAudio();
    if (mode === 'text' && (voiceState.isActive || voiceState.isConnecting)) toggleVoiceMode(true);
    setResponseMode(mode);
  };

  // Splash Screen for Persona Selection
  if (!selectedPersonaId) {
    return (
      <Layout>
        <div className="h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-white text-center">
          <div className="mb-12 animate-in fade-in zoom-in duration-700">
             <div className="w-24 h-24 bg-yellow-500 rounded-3xl flex items-center justify-center text-slate-900 text-5xl shadow-[0_0_50px_rgba(234,179,8,0.3)] mb-6 mx-auto">
               <i className="fas fa-shield-halved"></i>
             </div>
             <h2 className="text-3xl font-black mb-4">أهلاً بك في المستشار الجمركي</h2>
             <p className="text-slate-400 font-bold uppercase tracking-widest text-sm">اختر مساعدك الجمركي المفضل لبدء العمل</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-2xl">
            {(Object.values(personas) as Persona[]).map(p => (
              <button key={p.id} onClick={() => handleStartConversation(p.id)} className={`group relative bg-white/5 border border-white/10 p-8 rounded-[2.5rem] text-right hover:bg-white/10 hover:border-white/30 transition-all duration-300 animate-in slide-in-from-bottom-4`}>
                <div className={`w-16 h-16 ${colorThemeMap[p.color].accent} rounded-2xl flex items-center justify-center text-4xl mb-6 shadow-xl group-hover:scale-110 transition-transform`}>{p.avatar}</div>
                <h3 className="text-2xl font-black mb-1">المستشار {p.name}</h3>
                <p className="text-slate-400 text-sm font-bold leading-relaxed mb-4">{p.title}</p>
                <div className="flex items-center gap-2 text-[10px] font-black uppercase text-yellow-500/60">
                   <i className="fas fa-microphone"></i> {p.dialect}
                </div>
              </button>
            ))}
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="h-full flex flex-col max-w-5xl mx-auto w-full bg-white shadow-2xl relative overflow-hidden text-right">
        
        {/* Manual Modal */}
        {isManualOpen && (
          <div className="absolute inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl max-h-[90%] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
              <div className="bg-slate-900 p-6 flex items-center justify-between text-white">
                <h3 className="font-black text-lg">الدليل الإجرائي الموحد 2025</h3>
                <button onClick={() => setIsManualOpen(false)} className="text-white/60 hover:text-white"><i className="fas fa-times text-xl"></i></button>
              </div>
              <div className="flex-1 overflow-y-auto p-8 space-y-6">
                 {/* ... manual content ... */}
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="bg-slate-900 border-b border-slate-800 p-4 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-3 text-right">
            <div className={`w-10 h-10 ${theme.accent} rounded-xl flex items-center justify-center text-white text-xl shadow-lg ring-2 ring-slate-700`}>{activePersona.avatar}</div>
            <div className="hidden sm:block">
              <h2 className="font-bold text-white text-base leading-none">{activePersona.name}</h2>
              <p className="text-[9px] text-slate-400 font-bold uppercase mt-1 tracking-widest">{activePersona.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setIsManualOpen(true)} className="px-4 py-2 rounded-xl text-[10px] font-black uppercase bg-slate-800 text-yellow-500 border border-slate-700 hover:bg-slate-700 transition-all flex items-center gap-2 shadow-md">
              <i className="fas fa-book"></i>
              <span className="hidden sm:inline">الدليل الإجرائي</span>
            </button>
            <button onClick={() => setIsAssistantOpen(true)} className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md active:scale-95 border flex items-center gap-2 ${isAssistantOpen ? `${theme.accent} text-white border-white/20` : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>
              <i className="fas fa-clipboard-list"></i>
              <span className="hidden md:inline">مساعد الموظف</span>
              {unreadAlerts > 0 && !isAssistantOpen && <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white border-2 border-slate-900 animate-bounce">{unreadAlerts}</span>}
            </button>
            <div className="flex bg-slate-800 p-1 rounded-xl gap-1">
              {(Object.values(personas) as Persona[]).map(p => (
                <button key={p.id} onClick={() => handleStartConversation(p.id)} className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${selectedPersonaId === p.id ? `${colorThemeMap[p.color].accent} text-white` : 'text-slate-500 hover:bg-slate-700'}`}>{p.avatar}</button>
              ))}
            </div>
          </div>
        </div>

        <EmployeeAssistant 
          isOpen={isAssistantOpen} 
          onClose={() => setIsAssistantOpen(false)} 
          onAction={(t, complex, fileData, cat) => handleSendMessage(undefined, t, complex, fileData, cat)} 
          color={activePersona.color}
          activePersona={activePersona}
          selectedLanguage={selectedLanguage}
        />

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-8 bg-slate-50/30 pb-48 scrollbar-hide">
          {messages.map((msg, idx) => {
            const isModel = msg.role === MessageRole.MODEL || msg.role === MessageRole.SYSTEM;
            const category = isModel && msg.category ? categoryConfigs[msg.category] : null;
            return (
              <div key={idx} className={`flex flex-col ${msg.role === MessageRole.USER ? 'items-start' : 'items-end'} animate-in fade-in slide-in-from-top-2`}>
                <div className={`flex items-start gap-1 w-full max-w-[95%] md:max-w-[85%] ${msg.role === MessageRole.USER ? 'flex-row' : 'flex-row-reverse'}`}>
                  <div className={`p-5 rounded-3xl shadow-lg text-sm leading-relaxed text-right relative transition-all w-full ${msg.role === MessageRole.USER ? 'bg-white border border-slate-200 text-slate-800 rounded-tr-none' : `${category?.bubbleBg || 'bg-slate-900'} text-slate-100 rounded-tl-none ring-1 ring-white/10 ${category ? `border-r-[8px] ${category.border} ${category.glow}` : ''}`}`}>
                    {isModel && category && <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase mb-4 shadow-md ${category.bg} ${category.text}`}><i className={`fas ${category.icon} text-xs`}></i>{category.label}</div>}
                    <div className="whitespace-pre-wrap font-medium">{msg.text}</div>
                    <div className="text-[9px] mt-4 font-black opacity-30 uppercase tracking-widest pt-2 border-t border-white/5">{msg.timestamp.toLocaleTimeString('ar-SA')}</div>
                  </div>
                </div>
              </div>
            );
          })}
          {isLoading && <div className="flex justify-end p-2 animate-pulse"><div className="bg-slate-800 px-5 py-4 rounded-3xl flex gap-1.5"><div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"></div><div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div></div></div>}
        </div>

        {/* Action Area */}
        <div className="absolute bottom-0 left-0 right-0 bg-white/90 backdrop-blur-xl border-t border-slate-100 z-50 p-6">
          <QuickReplies onReply={(text) => handleSendMessage(undefined, text)} color={activePersona.color} />
          <div className="flex items-center justify-between mb-3 px-2">
            <div className="flex bg-slate-100 p-1 rounded-2xl gap-1 border border-slate-200">
               <button onClick={() => handleModeChange('text')} className={`px-4 py-2 rounded-xl text-[10px] font-black flex items-center gap-2 transition-all ${responseMode === 'text' ? `${theme.accent} text-white shadow-md` : 'text-slate-500 hover:bg-slate-200'}`}><i className="fas fa-comment-dots"></i> مسج</button>
               <button onClick={() => handleModeChange('voice')} className={`px-4 py-2 rounded-xl text-[10px] font-black flex items-center gap-2 transition-all ${responseMode === 'voice' ? `${theme.accent} text-white shadow-md` : 'text-slate-500 hover:bg-slate-200'}`}><i className="fas fa-volume-high"></i> صوت</button>
            </div>
            <VoiceIndicator isActive={voiceState.isActive} isThinking={voiceState.isConnecting} personaName={activePersona.name} />
          </div>
          <form onSubmit={handleSendMessage} className="flex gap-4 items-center">
            <button type="button" onClick={() => toggleVoiceMode()} className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all shadow-xl active:scale-95 ${voiceState.isActive ? 'bg-red-600 text-white animate-pulse' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}><i className={`fas ${voiceState.isActive ? 'fa-stop' : 'fa-microphone'} text-xl`}></i></button>
            <div className="flex-1 relative"><input type="text" value={inputText} onChange={e => setInputText(e.target.value)} placeholder={`اسأل ${activePersona.name}...`} className={`w-full bg-white border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold focus:ring-4 focus:ring-indigo-500/10 outline-none text-right shadow-sm transition-all`} /></div>
            <button type="submit" disabled={!inputText.trim() || isLoading} className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all shadow-xl active:scale-95 disabled:opacity-40 ${inputText.trim() ? `${theme.accent} text-white` : 'bg-slate-100 text-slate-300'}`}><i className="fas fa-paper-plane -rotate-45 ml-1 text-xl"></i></button>
          </form>
        </div>
      </div>
    </Layout>
  );
};

export default App;
