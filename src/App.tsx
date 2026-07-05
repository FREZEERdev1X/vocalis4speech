import { useState, useRef, useEffect } from 'react';
import { Play, Square, Download, Settings, Loader2, Volume2, FastForward, CheckCircle2, FileAudio } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import lamejs from 'lamejs';

const VOICES = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];

const DICT = {
  en: {
    title: 'Vocalis.',
    subtitle: 'PRO',
    description: 'Unlimited Text-to-Speech',
    heading: 'Craft the text,',
    headingBold: 'we craft the voice.',
    words: 'Words',
    placeholder: 'Start typing your story here... No length limits.',
    languageText: 'Language:',
    generate: 'Generate Audio',
    stop: 'Stop Playback',
    settings: 'Voice Settings',
    voiceModel: 'Voice Model',
    emotion: 'Emotion',
    language: 'Language',
    speed: 'Speed',
    processing: 'Processing',
    streaming: 'Streaming audio...',
    export: 'Export',
    ready: 'Ready',
    downloadWav: 'Download WAV',
    downloadMp3: 'Download MP3',
    playAgain: 'Play Again',
    pause: 'Pause',
    switchLang: 'عربي',
    emotions: [
      { value: 'normal', label: 'Normal' },
      { value: 'cheerfully', label: 'Cheerful' },
      { value: 'seriously', label: 'Serious' },
      { value: 'calmly', label: 'Calm' },
      { value: 'energetically', label: 'Energetic' },
      { value: 'sadly', label: 'Sad' },
      { value: 'angrily', label: 'Angry' },
    ],
    languages: [
      { value: 'auto', label: 'Auto' },
      { value: 'Arabic', label: 'Arabic' },
      { value: 'English', label: 'English' },
      { value: 'French', label: 'French' },
      { value: 'Spanish', label: 'Spanish' },
    ]
  },
  ar: {
    title: 'فوكاليز.',
    subtitle: 'الجيل الرابع',
    description: 'تحويل النص إلى صوت بلا حدود',
    heading: 'صغ النص،',
    headingBold: 'لنصنع الروح.',
    words: 'الكلمات الحالية',
    placeholder: 'ابدأ بكتابة قصتك هنا... لا توجد حدود للنص.',
    languageText: 'اللغة:',
    generate: 'بدء التحويل الفوري',
    stop: 'إيقاف التشغيل',
    settings: 'إعدادات الصوت المحترف',
    voiceModel: 'نبرة الصوت',
    emotion: 'المشاعر',
    language: 'اللغة',
    speed: 'سرعة الإلقاء',
    processing: 'جاري المعالجة',
    streaming: 'يتم بث الصوت...',
    export: 'تصدير',
    ready: 'جاهز',
    downloadWav: 'تحميل بصيغة WAV',
    downloadMp3: 'تحميل بصيغة MP3',
    playAgain: 'إعادة الاستماع',
    pause: 'إيقاف',
    switchLang: 'English',
    emotions: [
      { value: 'normal', label: 'عادي' },
      { value: 'cheerfully', label: 'سعيد' },
      { value: 'seriously', label: 'جدي' },
      { value: 'calmly', label: 'هادئ' },
      { value: 'energetically', label: 'حيوي' },
      { value: 'sadly', label: 'حزين' },
      { value: 'angrily', label: 'غاضب' },
    ],
    languages: [
      { value: 'auto', label: 'تلقائي' },
      { value: 'Arabic', label: 'العربية' },
      { value: 'English', label: 'الإنجليزية' },
      { value: 'French', label: 'الفرنسية' },
      { value: 'Spanish', label: 'الإسبانية' },
    ]
  }
};

const SPEEDS = [
  { value: 0.75, label: '0.75x' },
  { value: 1, label: '1x' },
  { value: 1.25, label: '1.25x' },
  { value: 1.5, label: '1.5x' },
  { value: 2.0, label: '2.0x' },
];

export default function App() {
  const [uiLang, setUiLang] = useState<'ar' | 'en'>('ar');
  const t = DICT[uiLang];

  const [text, setText] = useState('');
  const [voice, setVoice] = useState('Kore');
  const [emotion, setEmotion] = useState('normal');
  const [language, setLanguage] = useState('auto');
  const [speed, setSpeed] = useState(1);
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [showWelcomeMessage, setShowWelcomeMessage] = useState(true);
  
  // Audio playback
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBuffersRef = useRef<Float32Array[]>([]);
  const nextStartTimeRef = useRef(0);
  const totalWavBufferRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowWelcomeMessage(false);
    }, 10000);

    return () => {
      clearTimeout(timer);
      stopPlayback();
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const base64ToFloat32Array = (base64: string): Float32Array => {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    const view = new DataView(bytes.buffer);
    const floatArray = new Float32Array(len / 2);
    for (let i = 0; i < len / 2; i++) {
      // 16-bit PCM to float (-1 to 1)
      floatArray[i] = view.getInt16(i * 2, true) / 32768; 
    }
    return floatArray;
  };

  const playChunk = (float32Data: Float32Array) => {
    if (!audioContextRef.current) return;
    const ctx = audioContextRef.current;
    
    const audioBuffer = ctx.createBuffer(1, float32Data.length, 24000);
    audioBuffer.copyToChannel(float32Data, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    
    // Apply speed adjustment
    source.playbackRate.value = speed;
    
    source.connect(ctx.destination);
    sourceNodeRef.current = source;

    const startTime = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    
    // Calculate duration based on speed
    const duration = audioBuffer.duration / speed;
    nextStartTimeRef.current = startTime + duration;
    
    source.onended = () => {
      if (ctx.currentTime >= nextStartTimeRef.current - 0.1) {
        setIsPlaying(false);
        setIsPlayingSample(false);
      }
    };
  };

  const stopPlayback = () => {
    if (audioContextRef.current) {
        audioContextRef.current.suspend();
        audioContextRef.current = null;
    }
    setIsPlaying(false);
    setIsPlayingSample(false);
  };

  const playFullAudio = () => {
    if (!totalWavBufferRef.current) return;
    
    stopPlayback();
    setIsPlaying(true);
    
    audioContextRef.current = new window.AudioContext({ sampleRate: 24000 });
    const ctx = audioContextRef.current;
    
    const audioBuffer = ctx.createBuffer(1, totalWavBufferRef.current.length, 24000);
    audioBuffer.copyToChannel(totalWavBufferRef.current, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = speed;
    
    source.connect(ctx.destination);
    sourceNodeRef.current = source;

    source.start(0);
    
    source.onended = () => {
      setIsPlaying(false);
    };
  };

  const handlePlaySample = async () => {
    if (isPlayingSample || isProcessing) return;
    
    stopPlayback();
    setIsPlayingSample(true);
    
    const sampleText = uiLang === 'ar' ? `مرحباً، هذا نموذج لصوتي، أنا ${voice}.` : `Hello, this is a sample of my voice, I am ${voice}.`;
    const sampleLang = uiLang === 'ar' ? 'ar' : 'en';
    
    audioContextRef.current = new window.AudioContext({ sampleRate: 24000 });
    nextStartTimeRef.current = audioContextRef.current.currentTime;
    
    try {
      const response = await fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sampleText, voice, emotion, language: sampleLang })
      });

      if (!response.body) throw new Error('No readable stream');
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      let done = false;
      let buffer = '';

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.slice(6).trim();
              if (dataStr === '[DONE]') {
                done = true;
                break;
              }
              if (!dataStr) continue;
              
              try {
                const data = JSON.parse(dataStr);
                if (data.error) {
                  throw new Error(data.error);
                }
                if (data.audio) {
                  const floatData = base64ToFloat32Array(data.audio);
                  playChunk(floatData);
                }
              } catch (e) {
                console.error("Error parsing stream chunk", e, dataStr);
              }
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
      setIsPlayingSample(false);
    }
  };

  const handleGenerate = async () => {
    if (!text.trim()) return;
    
    stopPlayback();
    setIsProcessing(true);
    setProgress(0);
    setIsPlaying(true);
    setAudioUrl(null);
    audioBuffersRef.current = [];
    
    audioContextRef.current = new window.AudioContext({ sampleRate: 24000 });
    nextStartTimeRef.current = audioContextRef.current.currentTime;

    try {
      const response = await fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, emotion, language })
      });

      if (!response.body) throw new Error('No readable stream');
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      let done = false;
      let totalLength = 0;
      let buffer = '';

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.slice(6).trim();
              if (dataStr === '[DONE]') {
                done = true;
                break;
              }
              if (!dataStr) continue;
              
              try {
                const data = JSON.parse(dataStr);
                if (data.error) {
                  throw new Error(data.error);
                }
                if (data.audio) {
                  const floatData = base64ToFloat32Array(data.audio);
                  audioBuffersRef.current.push(floatData);
                  totalLength += floatData.length;
                  playChunk(floatData);
                  
                  setProgress(Math.round(((data.index + 1) / data.total) * 100));
                }
              } catch (e) {
                console.error("Error parsing stream chunk", e, dataStr);
              }
            }
          }
        }
      }
      
      // Stitch all buffers for downloading
      if (audioBuffersRef.current.length > 0) {
        const fullBuffer = new Float32Array(totalLength);
        let offset = 0;
        for (const buf of audioBuffersRef.current) {
          fullBuffer.set(buf, offset);
          offset += buf.length;
        }
        totalWavBufferRef.current = fullBuffer;
        
        // Generate immediate WAV URL
        const wavBlob = encodeWAV(fullBuffer, 24000);
        setAudioUrl(URL.createObjectURL(wavBlob));
      }

    } catch (err) {
      console.error(err);
      alert('Error generating audio.');
      setIsPlaying(false);
    } finally {
      setIsProcessing(false);
      setProgress(100);
    }
  };

  const encodeWAV = (samples: Float32Array, sampleRate: number): Blob => {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    const writeString = (view: DataView, offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // 1 channel
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }

    return new Blob([view], { type: 'audio/wav' });
  };

  const downloadMP3 = () => {
    if (!totalWavBufferRef.current) return;
    const samples = totalWavBufferRef.current;
    
    // Scale up to int16
    const int16Samples = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        int16Samples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }

    // MP3 Encoder setup
    const sampleRate = 24000;
    const mp3encoder = new lamejs.Mp3Encoder(1, sampleRate, 128); // Mono, 24kHz, 128kbps
    const mp3Data: Int8Array[] = [];

    const sampleBlockSize = 1152; 
    for (let i = 0; i < int16Samples.length; i += sampleBlockSize) {
      const sampleChunk = int16Samples.subarray(i, i + sampleBlockSize);
      const mp3buf = mp3encoder.encodeBuffer(sampleChunk);
      if (mp3buf.length > 0) {
          mp3Data.push(mp3buf);
      }
    }
    const mp3buf = mp3encoder.flush();
    if (mp3buf.length > 0) {
        mp3Data.push(mp3buf);
    }

    const blob = new Blob(mp3Data, { type: 'audio/mp3' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = `voice_${Date.now()}.mp3`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F9F7F2] text-[#121212] font-serif" dir={uiLang === 'ar' ? 'rtl' : 'ltr'}>
      {/* Top Navigation */}
      <nav className="flex justify-between items-center px-6 sm:px-12 py-6 border-b border-[#E5E1D8]">
        <div className="flex items-center gap-4">
          <span className="text-3xl font-black tracking-tighter">{t.title}</span>
          <span className="text-[10px] uppercase tracking-widest border border-[#121212] px-2 py-0.5 rounded-full mt-1 hidden sm:block">{t.subtitle}</span>
        </div>
        <div className="flex items-center gap-8 text-xs font-sans font-semibold uppercase tracking-wider">
          <span className="opacity-40 hidden sm:block">{t.description}</span>
          <button 
            onClick={() => setUiLang(uiLang === 'ar' ? 'en' : 'ar')}
            className="border border-[#121212] px-3 py-1 hover:bg-[#121212] hover:text-white transition-colors cursor-pointer"
          >
            {t.switchLang}
          </button>
        </div>
      </nav>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Main Editor */}
        <section className="flex-1 flex flex-col p-6 sm:p-12 bg-white relative shadow-inner min-h-[500px] md:min-h-0 md:overflow-y-auto">
          <div className="flex justify-between items-baseline mb-8">
            <h1 className="text-4xl sm:text-6xl font-light tracking-tight leading-tight italic">
              {t.heading} <br/><span className="font-bold not-italic">{t.headingBold}</span>
            </h1>
            <div className={`text-${uiLang === 'ar' ? 'left' : 'right'} hidden sm:block`}>
              <div className="text-[11px] font-sans font-bold uppercase tracking-widest opacity-40">{t.words}</div>
              <div className={`text-4xl font-light text-${uiLang === 'ar' ? 'left' : 'right'}`} dir="ltr">{text.split(/\s+/).filter(Boolean).length} <span className="text-xl opacity-20">/ &infin;</span></div>
            </div>
          </div>

          <div className="flex-1 relative">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full h-full min-h-[300px] text-xl sm:text-2xl leading-relaxed text-[#444] resize-none focus:outline-none placeholder:opacity-20 font-light"
              placeholder={t.placeholder}
              dir="auto"
            />
            <div className={`absolute bottom-4 ${uiLang === 'ar' ? 'right-4' : 'left-4'} bg-white px-3 py-1 text-[10px] border border-[#121212] uppercase font-sans tracking-widest pointer-events-none`}>
              {t.languageText} {t.languages.find(l => l.value === language)?.label || t.languages[0].label}
            </div>
          </div>

          <div className="mt-8 sm:mt-12 flex gap-4">
            {!isPlaying ? (
               <button
                onClick={handleGenerate}
                disabled={isProcessing || !text.trim()}
                className="flex-1 py-4 sm:py-6 bg-[#121212] disabled:bg-[#666] text-white text-lg sm:text-xl font-bold flex items-center justify-center gap-4 hover:bg-[#222] transition-colors group cursor-pointer"
               >
                 {isProcessing ? <Loader2 className="animate-spin" size={24} /> : t.generate}
                 {!isProcessing && (
                   <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`group-hover:${uiLang === 'ar' ? '-translate-x-2 rotate-180' : 'translate-x-2'} transition-transform`}>
                     <path d="M5 12h14M12 5l7 7-7 7" />
                   </svg>
                 )}
               </button>
            ) : (
               <button
                onClick={stopPlayback}
                className="flex-1 py-4 sm:py-6 border-2 border-[#121212] text-[#121212] text-lg sm:text-xl font-bold flex items-center justify-center gap-4 hover:bg-[#F9F7F2] transition-colors cursor-pointer"
               >
                 <Square size={24} fill="currentColor" />
                 {t.stop}
               </button>
            )}
          </div>
        </section>

        {/* Sidebar Controls */}
        <aside className={`w-full md:w-[320px] lg:w-[380px] border-t md:border-t-0 md:border-${uiLang === 'ar' ? 'r' : 'l'} border-[#E5E1D8] flex flex-col p-6 sm:p-10 justify-between overflow-y-auto bg-[#F9F7F2]`}>
          <section>
            <h2 className="text-[11px] font-sans font-bold uppercase tracking-[0.2em] mb-6 opacity-60">{t.settings}</h2>
            
            <div className="space-y-8">
              <div>
                <label className="text-lg block mb-3 italic font-semibold">{t.voiceModel}</label>
                <div className="flex items-center gap-2">
                  <select 
                    value={voice}
                    onChange={e => setVoice(e.target.value)}
                    className="flex-1 bg-transparent border-b border-[#121212] py-2 text-xl focus:outline-none appearance-none cursor-pointer"
                  >
                    {VOICES.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <button
                    onClick={isPlayingSample ? stopPlayback : handlePlaySample}
                    disabled={isProcessing && !isPlayingSample}
                    className="p-2 border border-[#121212] rounded-full hover:bg-[#121212] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    title={uiLang === 'ar' ? 'تشغيل نموذج' : 'Play Sample'}
                  >
                    {isPlayingSample ? <Square size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-lg block mb-3 italic font-semibold">{t.emotion}</label>
                <select 
                  value={emotion}
                  onChange={e => setEmotion(e.target.value)}
                  className="w-full bg-transparent border-b border-[#121212] py-2 text-xl focus:outline-none appearance-none cursor-pointer"
                >
                  {t.emotions.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </div>

              <div>
                <label className="text-lg block mb-3 italic font-semibold">{t.language}</label>
                <select 
                  value={language}
                  onChange={e => setLanguage(e.target.value)}
                  className="w-full bg-transparent border-b border-[#121212] py-2 text-xl focus:outline-none appearance-none cursor-pointer"
                >
                  {t.languages.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </div>

              <div>
                <label className="text-lg block mb-3 italic font-semibold">{t.speed}</label>
                <select 
                  value={speed}
                  onChange={e => setSpeed(Number(e.target.value))}
                  className="w-full bg-transparent border-b border-[#121212] py-2 text-xl focus:outline-none appearance-none cursor-pointer"
                  dir="ltr"
                >
                  {SPEEDS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>
          </section>

          <div className="mt-12 space-y-4">
            {isProcessing && (
              <div className="bg-[#F2EDE4] p-6 rounded-sm border border-[#E5E1D8]">
                <div className="flex justify-between items-end mb-2">
                  <span className="text-[10px] font-sans font-bold uppercase opacity-50">{t.processing}</span>
                  <span className="text-2xl font-black">{progress}%</span>
                </div>
                <div className="w-full h-[2px] bg-[#D6D1C5] relative overflow-hidden">
                  <div 
                    className={`absolute ${uiLang === 'ar' ? 'right-0' : 'left-0'} top-0 h-full bg-[#121212] transition-all duration-300 ease-out`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-[10px] mt-2 font-sans italic opacity-60">{t.streaming}</p>
              </div>
            )}

            {audioUrl && !isProcessing && (
              <div className="bg-[#F2EDE4] p-6 rounded-sm border border-[#E5E1D8] space-y-4">
                <div className="flex justify-between items-end mb-4">
                  <span className="text-[10px] font-sans font-bold uppercase opacity-50">{t.export}</span>
                  <span className="text-lg font-black italic">{t.ready}</span>
                </div>
                
                <div className="flex flex-col gap-2 font-sans text-xs">
                  <button
                    onClick={isPlaying ? stopPlayback : playFullAudio}
                    className="w-full border border-[#E5E1D8] bg-white p-3 text-center hover:border-[#121212] cursor-pointer flex justify-center items-center gap-2 transition-colors mb-2"
                  >
                    {isPlaying ? <Square size={16} /> : <Play size={16} />} 
                    {isPlaying ? t.pause : t.playAgain}
                  </button>
                  <a
                    href={audioUrl}
                    download={`voice_${Date.now()}.wav`}
                    className="w-full border border-[#E5E1D8] bg-white p-3 text-center hover:border-[#121212] cursor-pointer flex justify-center items-center gap-2 transition-colors"
                  >
                    <FileAudio size={16} /> {t.downloadWav}
                  </a>
                  <button
                    onClick={downloadMP3}
                    className="w-full border border-[#121212] bg-[#121212] text-white p-3 text-center hover:bg-[#222] cursor-pointer flex justify-center items-center gap-2 transition-colors"
                  >
                    <Download size={16} /> {t.downloadMp3}
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Footer Detail */}
      <footer className="h-4 bg-[#121212] flex overflow-hidden shrink-0">
        <div className="flex-1 border-r border-white/20"></div>
        <div className="flex-1 border-r border-white/20"></div>
        <div className="flex-1 border-r border-white/20"></div>
        <div className="flex-1 border-r border-white/20"></div>
        <div className="flex-1"></div>
      </footer>

      <AnimatePresence>
        {showWelcomeMessage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-md cursor-pointer" 
            dir="rtl"
            onClick={() => setShowWelcomeMessage(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-[#F9F7F2] text-[#121212] p-8 sm:p-12 border-2 border-[#121212] shadow-2xl max-w-xl w-[90%] flex flex-col items-center text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-4xl sm:text-6xl font-black mb-4 tracking-tighter">فوكاليز.</h2>
              <p className="text-xl sm:text-3xl font-light italic mb-8 opacity-80">تم تطوير التطبيق بواسطة</p>
              <div className="px-8 py-4 bg-[#121212] text-white w-full border-2 border-[#121212]">
                <p className="text-3xl sm:text-5xl font-bold tracking-tight">حمدي محمد</p>
              </div>
              
              {/* Progress bar */}
              <div className="w-full h-1 bg-[#E5E1D8] mt-8 overflow-hidden">
                <motion.div 
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: 10, ease: "linear" }}
                  className="h-full bg-[#121212]"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
