import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import mermaid from 'mermaid';
import { 
  Send, 
  User, 
  Bot, 
  Sparkles, 
  BookOpen, 
  Plus, 
  Menu, 
  X,
  Lightbulb,
  GraduationCap,
  Mic,
  MicOff,
  Paperclip,
  FileText,
  Image as LucideImage,
  Trash2,
  Camera,
  Brain,
  Check,
  Trophy,
  HelpCircle,
  Award,
  LogOut,
  Code,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { getChatResponse, generateImageFromPrompt } from './services/gemini';
import { cn } from './lib/utils';
import { useAuth } from './lib/AuthContext';
import { Login } from './components/Login';
import { chatService, ChatSession, ChatMessage } from './lib/chatService';

// Initialize mermaid
mermaid.initialize({
  startOnLoad: true,
  theme: 'dark',
  securityLevel: 'loose',
  fontFamily: 'Inter, system-ui, sans-serif',
});

const MermaidDiagram = ({ chart }: { chart: string }) => {
  const [svg, setSvg] = useState<string>('');
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chart && elementRef.current) {
      const uniqueId = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
      
      // Sanitize chart: remove problematic characters and ensure proper start
      let sanitizedChart = chart.trim();
      if (!sanitizedChart.startsWith('graph') && !sanitizedChart.startsWith('flowchart') && !sanitizedChart.startsWith('sequenceDiagram') && !sanitizedChart.startsWith('classDiagram') && !sanitizedChart.startsWith('stateDiagram')) {
        sanitizedChart = `graph LR\n${sanitizedChart}`;
      }
      
      // Replace manual newlines in labels with <br/> to avoid parser errors
      // First, handle escaped newlines
      sanitizedChart = sanitizedChart.replace(/\\n/g, '<br/>');
      // Then, handle actual newlines that might be inside brackets/labels
      // This is a naive way but helps with most AI-generated mermaid
      sanitizedChart = sanitizedChart.split('\n').map(line => {
        if (line.includes('[') && line.includes(']') && !line.trim().endsWith(']')) {
          // Attempt to fix multi-line labels by joining them
          return line; 
        }
        return line;
      }).join('\n');

      mermaid.render(uniqueId, sanitizedChart).then(({ svg }) => {
        setSvg(svg);
      }).catch(err => {
        console.error('Mermaid rendering failed:', err);
        // Fallback for user to see the code if it fails
        setSvg(`<pre class="text-[10px] text-red-400 p-2 overflow-auto">${chart}</pre>`);
      });
    }
  }, [chart]);

  return (
    <div 
      ref={elementRef}
      className="my-4 bg-slate-900/50 p-4 rounded-2xl border border-white/5 flex justify-center overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

interface Message {
  role: 'user' | 'model';
  content: string;
  id: string;
  images?: string[];
  files?: { name: string; type: string }[];
}

interface Attachment {
  name: string;
  mimeType: string;
  data: string; // base64
  previewUrl?: string;
}

const EXAMPLE_QUESTIONS = [
  { label: "Middle School Physics", question: "I don't understand inertia or Newton's first law. Can you explain it?" },
  { label: "High School Chemistry", question: "Can you explain what a limiting reactant is?" },
  { label: "University Computer Science", question: "Can you explain synchronous vs. asynchronous programming?" },
  { label: "Calculus Fundamentals", question: "What is a derivative actually measuring in the real world?" },
  { label: "Localized STEM", question: "Mazee, can you explain electrical resistance in Sheng?" },
  { label: "Mastery Test", question: "Generate a quick STEM challenge for my current level!" }
];

const MAX_CHARS = 1000;

type ThemeName = 'MATH_BLUE' | 'SCIENCE_GREEN' | 'CYBER_TERMINAL' | 'HISTORY_PARCHMENT' | 'DEV_STUDIO' | 'GENERAL_LIGHT';

interface ExamQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ExamData {
  title: string;
  questions: ExamQuestion[];
}

interface ThemeConfig {
  bg: string;
  card: string;
  accent: string;
  text: string;
  border: string;
  gradient?: string;
}

const THEMES: Record<ThemeName, ThemeConfig> = {
  GENERAL_LIGHT: {
    bg: "bg-slate-950",
    card: "bg-slate-900/40",
    accent: "text-indigo-400",
    text: "text-slate-200",
    border: "border-slate-800",
    gradient: "from-indigo-600 to-blue-700"
  },
  MATH_BLUE: {
    bg: "bg-blue-950",
    card: "bg-blue-900/40",
    accent: "text-blue-400",
    text: "text-blue-100",
    border: "border-blue-800",
    gradient: "from-blue-600 to-indigo-700"
  },
  SCIENCE_GREEN: {
    bg: "bg-emerald-950",
    card: "bg-emerald-900/40",
    accent: "text-emerald-400",
    text: "text-emerald-100",
    border: "border-emerald-800",
    gradient: "from-emerald-600 to-teal-700"
  },
  CYBER_TERMINAL: {
    bg: "bg-black",
    card: "bg-zinc-900/60",
    accent: "text-green-500",
    text: "text-green-400",
    border: "border-green-900/30",
    gradient: "from-green-600 to-emerald-800"
  },
  HISTORY_PARCHMENT: {
    bg: "bg-orange-950",
    card: "bg-orange-900/40",
    accent: "text-amber-500",
    text: "text-amber-100",
    border: "border-amber-800",
    gradient: "from-amber-700 to-orange-800"
  },
  DEV_STUDIO: {
    bg: "bg-slate-950",
    card: "bg-slate-900/60",
    accent: "text-purple-400",
    text: "text-slate-200",
    border: "border-purple-900/30",
    gradient: "from-purple-600 to-indigo-700"
  }
};

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [complexity, setComplexity] = useState<'Foundational' | 'High School' | 'University'>('High School');
  const [isAdjustingComplexity, setIsAdjustingComplexity] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [theme, setTheme] = useState<ThemeName>('GENERAL_LIGHT');
  const [activeExam, setActiveExam] = useState<ExamData | null>(null);
  const [viewMode, setViewMode] = useState<'chat' | 'exams'>('chat');
  const [examResults, setExamResults] = useState<{ score: number, total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync sessions
  useEffect(() => {
    if (!user) return;
    const unsubscribe = chatService.getSessions(user.uid, (data) => {
      setSessions(data);
    });
    return () => unsubscribe();
  }, [user]);

  // Sync messages for current session
  useEffect(() => {
    if (!currentSessionId) {
      setMessages([]);
      return;
    }
    const unsubscribe = chatService.getMessages(currentSessionId, (data) => {
      const formattedMessages: Message[] = data.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        images: m.imageUrls,
        files: m.fileNames?.map(f => ({ name: f, type: 'file' }))
      }));
      setMessages(formattedMessages);
    });
    return () => unsubscribe();
  }, [currentSessionId]);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            transcript += event.results[i][0].transcript;
          }
        }
        if (transcript) {
          setInput(prev => prev + (prev.length ? ' ' : '') + transcript);
        }
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleRecording = () => {
    if (!recognitionRef.current) return;

    if (isRecording) {
      recognitionRef.current.stop();
    } else {
      recognitionRef.current.start();
      setIsRecording(true);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Data = (event.target?.result as string).split(',')[1];
        const attachment: Attachment = {
          name: file.name,
          mimeType: file.type,
          data: base64Data,
          previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined
        };
        setAttachments(prev => [...prev, attachment]);
      };
      reader.readAsDataURL(file);
    });
    
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };


  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const handleSubmit = async (e?: React.FormEvent, textOverride?: string) => {
    e?.preventDefault();
    const query = textOverride || input.trim();
    if (isLoading) return;
    
    let sessionId = currentSessionId;
    if (!sessionId && user) {
      sessionId = await chatService.createSession(user.uid, query.slice(0, 50)) || null;
      setCurrentSessionId(sessionId);
    }
    
    if (!sessionId) return;

    const userMessage: Message = {
      role: 'user',
      content: query,
      id: Date.now().toString(),
      files: attachments.map(a => ({ name: a.name, type: a.mimeType })),
      images: attachments.filter(a => a.mimeType.startsWith('image/')).map(a => a.previewUrl!)
    };

    const currentAttachments = [...attachments];
    setInput('');
    setAttachments([]);
    setIsLoading(true);
    setIsAdjustingComplexity(true);
    
    // Brief simulation of complexity analysis
    setTimeout(() => setIsAdjustingComplexity(false), 2000);

    try {
      // Save user message to Firestore
      // CRITICAL: We only save generated image URLs, not uploaded base64 data (which exceeds 1MB Firestore limit)
      const sanitizedImageUrls = userMessage.images?.filter(url => !url.startsWith('data:') && !url.startsWith('blob:')) || [];

      await chatService.addMessage(sessionId, {
        role: 'user',
        content: query,
        imageUrls: sanitizedImageUrls,
        fileNames: userMessage.files?.map(f => f.name)
      });

      const history = messages.concat(userMessage).map(m => ({
        role: m.role,
        parts: m.content
      }));
      
      const response = await getChatResponse(history, currentAttachments.map(a => ({ mimeType: a.mimeType, data: a.data })));
      
      // Handle theme tag
      const themeTagRegex = /\[SET_THEME: (.*?)\]/;
      const themeMatch = response.match(themeTagRegex);
      if (themeMatch) {
        const themeName = themeMatch[1] as ThemeName;
        if (THEMES[themeName]) {
          setTheme(themeName);
        }
      }

      // Handle exam generation tag
      const examTagRegex = /\[GENERATE_EXAM: (.*?)\]/;
      const examMatch = response.match(examTagRegex);
      if (examMatch) {
        try {
          const examData = JSON.parse(examMatch[1]);
          setActiveExam(examData);
          setExamResults(null);
        } catch (e) {
          console.error("Failed to parse exam data:", e);
        }
      }

      // Handle image generation tag
      const imageTagRegex = /\[GENERATE_IMAGE: (.*?)\]/;
      const match = response.match(imageTagRegex);
      let cleanedContent = response.replace(themeTagRegex, '').replace(imageTagRegex, '').replace(examTagRegex, '').trim();

      const imagePrompt = match ? match[1] : null;
      let generatedImageUrl = '';
      if (imagePrompt) {
        generatedImageUrl = await generateImageFromPrompt(imagePrompt) || '';
      }

      // Save AI message to Firestore
      // CRITICAL: Generated images are base64 data URLs which can exceed the 1MB Firestore limit.
      // We skip saving them to Firestore to prevent crashes. They will persist in the local session state.
      const aiImageUrls = (generatedImageUrl && !generatedImageUrl.startsWith('data:')) ? [generatedImageUrl] : [];

      await chatService.addMessage(sessionId, {
        role: 'model',
        content: cleanedContent,
        imageUrls: aiImageUrls
      });
    } catch (error: any) {
      console.error('Learning Assistant Error:', error);
      
      let friendlyMessage = "I'm sorry, I encountered an unexpected error. Please try again in a moment.";
      
      if (error?.message?.includes('GEMINI_API_KEY')) {
        friendlyMessage = "It looks like my AI brains aren't fully connected. Please ensure the API key is configured correctly in the project settings.";
      } else if (error?.message?.match(/rate limit|quota|429/i) || error?.status === 429) {
        friendlyMessage = "Mazee, I've hit my learning limit for now! I'm popular with students right now. Please come back in a bit or tomorrow so we can continue our journey through STEM together! Keep that curiosity alive!";
      } else if (error?.message?.match(/safety|blocked/i)) {
        friendlyMessage = "I wasn't able to process that specific request due to safety guidelines. Let's try rephrasing your topic or focus on a different STEM concept.";
      } else if (!window.navigator.onLine) {
        friendlyMessage = "It looks like you're offline. Please check your internet connection so we can continue our learning session.";
      }

      const errorMessage: Message = {
        role: 'model',
        content: friendlyMessage,
        id: (Date.now() + 1).toString()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewChat = () => {
    setCurrentSessionId(null);
    setMessages([]);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const currentTheme = THEMES[theme];

  return (
    <div className={cn("min-h-screen p-4 md:p-6 flex flex-col items-center justify-center transition-colors duration-500", currentTheme.bg)}>
      <div className="w-full max-w-6xl h-full lg:h-[90vh] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-6 gap-4">
        
        {/* Header / Identity Card */}
        <div className={cn(
          "col-span-1 md:col-span-2 row-span-1 p-6 flex flex-col justify-center rounded-[2.5rem] shadow-xl relative overflow-hidden transition-all",
          "bg-gradient-to-br", currentTheme.gradient
        )}>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Universal Learning Assistant</h1>
          </div>
          <p className="text-blue-100 text-xs opacity-90 italic">Empowering STEM learners globally through adaptive Socratic dialogue.</p>
          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <img src={user.photoURL || ''} alt="" className="w-6 h-6 rounded-full border border-white/20" />
              <span className="text-[10px] text-white font-medium">{user.displayName || user.email}</span>
            </div>
            <button 
              onClick={logout}
              className="text-[10px] text-white hover:opacity-80 flex items-center gap-1 transition-colors"
            >
              <LogOut className="w-3 h-3" /> Sign Out
            </button>
          </div>
        </div>

        {/* Adaptive Level Selector */}
        <div className={cn("col-span-1 md:col-span-2 row-span-1 bento-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4", currentTheme.card, currentTheme.border)}>
          <div className="flex flex-col w-full sm:w-auto">
            <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">Current Complexity</span>
            <div className="flex gap-2">
              {(['Foundational', 'High School', 'University'] as const).map((level) => (
                <button
                  key={level}
                  onClick={() => setComplexity(level)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold transition-all",
                    complexity === level 
                      ? cn("text-white ring-4 ring-opacity-20", theme === 'CYBER_TERMINAL' ? "bg-green-600 ring-green-600" : "bg-indigo-500 ring-indigo-500") 
                      : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
          <div className="text-right hidden sm:block min-w-[140px]">
            <AnimatePresence mode="wait">
              {isAdjustingComplexity ? (
                <motion.div
                  key="adjusting"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  className="flex items-center justify-end gap-1.5"
                >
                  <Sparkles className={cn("w-3 h-3 animate-pulse", currentTheme.accent)} />
                  <span className={cn("text-[10px] font-mono uppercase tracking-tight", currentTheme.accent)}>Leveling Complexity...</span>
                </motion.div>
              ) : (
                <motion.div
                  key="active"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                >
                  <span className="block text-[10px] text-emerald-400 font-mono uppercase tracking-tight font-bold">● Engine Synchronized</span>
                </motion.div>
              )}
            </AnimatePresence>
            <span className="text-[10px] text-slate-500">Session: #STEM-{messages.length > 0 ? messages.length : 'NEW'}</span>
          </div>
        </div>

        {/* Main Interaction Area */}
        <div className={cn("col-span-1 md:col-span-3 row-span-1 lg:row-span-4 bento-card flex flex-col relative backdrop-blur-sm", currentTheme.card, currentTheme.border)}>
          {viewMode === 'chat' ? (
            <>
              <div className="p-4 border-b border-white/5 flex items-center justify-between bg-black/20 sticky top-0 z-10">
                <div className="flex items-center gap-2">
                  <div className={cn("h-2 w-2 rounded-full animate-pulse", theme === 'CYBER_TERMINAL' ? "bg-green-500" : "bg-indigo-500")} />
                  <h2 className={cn("text-sm font-semibold", currentTheme.text)}>Learning Stream</h2>
                </div>
                <button 
                  onClick={startNewChat}
                  className="p-1.5 text-slate-500 hover:text-indigo-400 hover:bg-white/5 rounded-lg transition-colors"
                  title="Reset Session"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 scroll-smooth">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
                <div className="w-16 h-16 rounded-3xl bg-slate-800 flex items-center justify-center mb-2">
                  <Bot className="w-8 h-8 text-indigo-400" />
                </div>
                <h3 className="text-xl font-bold text-slate-100">Ready to Explore?</h3>
                <p className="text-slate-500 text-sm max-w-sm">
                  I'm your Socratic STEM tutor. Choose a topic from the examples or ask anything on your mind.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-4">
                  {['Entropy', 'DNA', 'Calculus', 'Networking'].map(tag => (
                    <button 
                      key={tag}
                      onClick={() => handleSubmit(undefined, `Tell me about ${tag}`)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 border border-slate-700/50 hover:border-indigo-500 hover:text-indigo-400 transition-all"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "flex gap-3",
                    message.role === 'user' ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 shrink-0 rounded-xl flex items-center justify-center shadow-sm mt-1",
                    message.role === 'user' ? "bg-slate-700 text-slate-100" : "bg-indigo-600 text-white"
                  )}>
                    {message.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>
                  <div className={cn(
                    "max-w-[85%] space-y-2",
                    message.role === 'user' ? "flex flex-col items-end" : "flex flex-col items-start"
                  )}>
                    {message.files && message.files.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-1">
                        {message.files.map((file, idx) => (
                          <div key={idx} className="flex items-center gap-1.5 px-2 py-1 bg-slate-800/10 border border-slate-700 rounded-lg text-[10px] text-slate-400">
                            <FileText className="w-3 h-3 text-indigo-400" />
                            <span className="truncate max-w-[100px]">{file.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    
                    <div className={cn(
                      "rounded-2xl px-4 py-3 shadow-md w-full",
                      message.role === 'user' 
                        ? "bg-slate-800 text-slate-100 rounded-tr-none border border-slate-700" 
                        : "bg-slate-900 border border-slate-800 rounded-tl-none border-l-4 border-l-indigo-500"
                    )}>
                      <div className="markdown-body prose-invert prose-sm max-w-none">
                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                          components={{
                            code({ node, inline, className, children, ...props }: any) {
                              const match = /language-mermaid/.exec(className || '');
                              return !inline && match ? (
                                <MermaidDiagram chart={String(children).replace(/\n$/, '')} />
                              ) : (
                                <code className={className} {...props}>
                                  {children}
                                </code>
                              );
                            }
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                    </div>

                    {message.images && message.images.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
                        {message.images.map((img, idx) => (
                          <motion.div 
                            key={idx}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="relative aspect-square sm:aspect-video rounded-xl overflow-hidden border border-white/10 shadow-xl group"
                          >
                            <img 
                              src={img} 
                              alt="STEM Visualization" 
                              className="w-full h-full object-cover transition-transform group-hover:scale-105"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                              <span className="text-[10px] text-white/80 font-mono tracking-tighter">Generated Visualization Engine</span>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-sm mt-1">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-none px-4 py-3 flex gap-1.5 items-center border-l-4 border-l-indigo-500 shadow-md">
                  <div className="w-1 h-1 rounded-full bg-indigo-400 animate-bounce" />
                  <div className="w-1 h-1 rounded-full bg-indigo-400 animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1 h-1 rounded-full bg-indigo-400 animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>          {/* Input Bar */}
          <div className="p-4 bg-slate-950/80 border-t border-slate-800/50 backdrop-blur-xl space-y-4">
            {/* Attachment Preview */}
            <AnimatePresence>
              {attachments.length > 0 && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="flex flex-wrap gap-2 pb-2"
                >
                  {attachments.map((att, i) => (
                    <motion.div 
                      key={i}
                      layout
                      initial={{ scale: 0.8 }}
                      animate={{ scale: 1 }}
                      className="relative group h-16 w-16 bg-slate-800 rounded-xl border border-slate-700 flex items-center justify-center overflow-hidden"
                    >
                      {att.previewUrl ? (
                        <img src={att.previewUrl} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <FileText className="w-6 h-6 text-indigo-400" />
                      )}
                      <button 
                        onClick={() => removeAttachment(i)}
                        className="absolute -top-1 -right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
              <input 
                type="file" 
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
                multiple
                accept=".pdf,.txt,.csv,.py,.js,.ts,.cpp,.c,.h,.java,image/*"
              />
              <input 
                type="file" 
                ref={cameraInputRef}
                onChange={handleFileUpload}
                className="hidden"
                accept="image/*"
                capture="environment"
              />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 text-slate-500 hover:text-indigo-400 transition-colors"
                  title="Upload Documents (PDF, Code, CSV, Images)"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="p-1.5 text-slate-500 hover:text-indigo-400 transition-colors"
                  title="Capture Photo"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              
              <div className="relative flex-1">
                <textarea
                  value={input}
                  maxLength={MAX_CHARS}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  disabled={isLoading}
                  placeholder="Ask your follow-up reflection..."
                  className={cn(
                    "w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl py-3 pl-4 pr-16 text-slate-100 placeholder:text-slate-600 text-sm focus:outline-none transition-all resize-none min-h-[48px] max-h-32",
                    isRecording && "border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]"
                  )}
                  rows={1}
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  <span className={cn(
                    "text-[8px] font-mono",
                    input.length >= MAX_CHARS ? "text-red-500" : "text-slate-600"
                  )}>
                    {input.length}/{MAX_CHARS}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={cn(
                    "p-1.5 rounded-lg transition-all",
                    isRecording 
                      ? "bg-red-500/10 text-red-500 hover:bg-red-500/20 animate-pulse" 
                      : "text-slate-500 hover:text-indigo-400 hover:bg-slate-800"
                  )}
                  title={isRecording ? "Stop Recording" : "Voice Input"}
                >
                  {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="submit"
                  disabled={isLoading || (!input.trim() && attachments.length === 0)}
                  className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-30 transition-all flex items-center justify-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </>
      ) : (
        <ExamsExplorer onStartExam={(exam) => setActiveExam(exam)} theme={theme} />
      )}
    </div>

        {/* Sidebar Cards Area (col-span-1 row-span-4) */}
        <div className="col-span-1 row-span-1 lg:row-span-4 flex flex-col gap-4">
          {/* Session History Card */}
          <div className={cn("flex-1 bento-card p-5 flex flex-col min-h-[160px]", currentTheme.card, currentTheme.border)}>
            <div className="flex gap-4 mb-4 border-b border-white/5 pb-2">
              <button 
                onClick={() => setViewMode('chat')}
                className={cn(
                  "text-[10px] uppercase tracking-widest font-bold italic transition-colors", 
                  viewMode === 'chat' ? currentTheme.accent : "text-slate-500 hover:text-slate-300"
                )}
              >
                Learning
              </button>
              <button 
                onClick={() => setViewMode('exams')}
                className={cn(
                  "text-[10px] uppercase tracking-widest font-bold italic transition-colors", 
                  viewMode === 'exams' ? currentTheme.accent : "text-slate-500 hover:text-slate-300"
                )}
              >
                Mastery
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1 space-y-2">
              {sessions.length === 0 ? (
                <p className="text-[10px] text-slate-500 text-center py-8">No previous sessions</p>
              ) : (
                sessions.map(session => (
                  <div
                    key={session.id}
                    onClick={() => setCurrentSessionId(session.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setCurrentSessionId(session.id);
                      }
                    }}
                    className={cn(
                      "w-full text-left p-2 rounded-lg text-[10px] transition-all border cursor-pointer",
                      currentSessionId === session.id 
                        ? "bg-indigo-500/10 border-indigo-500/50 text-indigo-200" 
                        : "bg-slate-800/40 border-slate-800 text-slate-400 hover:bg-slate-800"
                    )}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="truncate font-semibold">{session.title}</span>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          chatService.deleteSession(session.id);
                          if (currentSessionId === session.id) startNewChat();
                        }}
                        className="text-slate-600 hover:text-red-400 p-1"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[8px] opacity-50 mt-0.5">
                      {session.updatedAt?.toDate ? new Date(session.updatedAt.toDate()).toLocaleDateString() : 'Syncing...'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Examples Card */}
          <div className={cn("flex-1 bento-card p-5 flex flex-col", currentTheme.card, currentTheme.border)}>
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-4 block">Quick Starts</span>
            <div className="space-y-2 overflow-y-auto">
              {EXAMPLE_QUESTIONS.map((item, i) => (
                <button
                  key={i}
                  onClick={() => handleSubmit(undefined, item.question)}
                  className="w-full text-left p-2.5 rounded-xl text-[11px] text-slate-400 bg-slate-800/40 border border-slate-800 hover:bg-slate-800 hover:text-indigo-400 transition-all group"
                >
                  <div className="font-bold text-slate-500 group-hover:text-indigo-500 text-[8px] uppercase tracking-wider mb-0.5">{item.label}</div>
                  <div className="line-clamp-2 leading-snug">{item.question}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Empathy & Status (col-span-3 row-span-1) */}
        <div className={cn("col-span-1 md:col-span-3 row-span-1 bento-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4", currentTheme.card, currentTheme.border)}>
          <div className="flex items-center gap-4">
            <div className={cn("w-12 h-12 rounded-full border-2 p-1 flex items-center justify-center text-sm font-bold", theme === 'CYBER_TERMINAL' ? "border-green-500/50 text-green-400 bg-green-500/10" : "border-emerald-500/50 text-emerald-400 bg-emerald-500/10")}>
              <span className="animate-pulse">84%</span>
            </div>
            <div>
              <p className={cn("text-sm font-semibold", currentTheme.text)}>Concept Mastery Growing</p>
              <p className="text-[11px] text-slate-500 italic max-w-md">"You're making great progress. These foundations lead to advanced problem solving! Keep asking 'Why?'"</p>
            </div>
          </div>
          <div className="flex gap-4">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-500 uppercase font-bold tracking-tighter">Confidence Index</span>
              <div className="h-1.5 w-24 bg-slate-800 rounded-full mt-1 overflow-hidden">
                <div className="h-full bg-emerald-500 w-[84%] rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              </div>
            </div>
          </div>
        </div>

        {/* Contextual Analogy Card (col-span-1 row-span-1) */}
        <div className={cn("col-span-1 row-span-1 rounded-3xl p-5 border shadow-lg flex flex-col justify-center", theme === 'CYBER_TERMINAL' ? "bg-green-950 border-green-900/50" : "bg-amber-500/10 border-amber-500/20")}>
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className={cn("w-4 h-4", theme === 'CYBER_TERMINAL' ? "text-green-400" : "text-amber-300")} />
            <h4 className={cn("text-[10px] font-bold uppercase tracking-widest", theme === 'CYBER_TERMINAL' ? "text-green-200" : "text-amber-200")}>Everyday Analogy</h4>
          </div>
          <p className={cn("text-[11px] leading-relaxed italic", theme === 'CYBER_TERMINAL' ? "text-green-100/70" : "text-amber-100/70")}>
            "Think of complex systems like a busy kitchen. Everything must be prepped and timed perfectly for the meal to be a success!"
          </p>
        </div>

      </div>

      <AnimatePresence>
        {activeExam && (
          <ExamModal 
            exam={activeExam} 
            theme={theme}
            onClose={() => setActiveExam(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ExamsExplorer({ onStartExam, theme }: { onStartExam: (exam: ExamData) => void, theme: ThemeName }) {
  const currentTheme = THEMES[theme];
  const [topic, setTopic] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerateCustom = async () => {
    if (!topic.trim()) return;
    setIsGenerating(true);
    try {
      const response = await getChatResponse(
        [{ role: 'user', parts: `Generate a 5-question STEM exam about: ${topic}. Use localized analogies and Swahili/Sheng encouragement.` }],
        []
      );
      const examTagRegex = /\[GENERATE_EXAM: (.*?)\]/;
      const match = response.match(examTagRegex);
      if (match) {
        const examData = JSON.parse(match[1]);
        onStartExam(examData);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  const PRESET_EXAMS = [
    { title: "GCSE Physics: Circuits", level: "Intermediate", questions: 5, icon: <Brain className="w-6 h-6 text-blue-400" /> },
    { title: "Organic Chemistry: Alkanes", level: "Advanced", questions: 5, icon: <LucideImage className="w-6 h-6 text-emerald-400" /> },
    { title: "CS: Data Structures", level: "University", questions: 5, icon: <Code className="w-6 h-6 text-purple-400" /> },
    { title: "Biology: Homeostasis", level: "High School", questions: 5, icon: <Award className="w-6 h-6 text-orange-400" /> }
  ];

  return (
    <div className={cn("flex-1 overflow-auto p-8", currentTheme.bg)}>
      <div className="max-w-4xl mx-auto">
        <header className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-indigo-500/10 rounded-2xl">
              <Award className="w-8 h-8 text-indigo-500" />
            </div>
            <h1 className={cn("text-4xl font-black tracking-tight", currentTheme.text)}>STEM Certifications</h1>
          </div>
          <p className="text-slate-400 text-lg leading-relaxed max-w-2xl">
            Test your knowledge with localized STEM challenges. Master concepts through interactive exams designed to mimic real-world teacher interaction.
          </p>
        </header>

        <section className="mb-16">
          <h2 className={cn("text-xl font-bold mb-6 flex items-center gap-2", currentTheme.text)}>
            <Sparkles className="w-5 h-5 text-yellow-500" />
            Generate Custom Exam
          </h2>
          <div className="bg-white/5 border border-white/10 rounded-[2.5rem] p-8 backdrop-blur-md flex flex-col md:flex-row gap-4 items-center shadow-2xl">
            <input 
              type="text" 
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter a topic (e.g. Electrical resistance, Calculus integration...)"
              className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
            />
            <button 
              onClick={handleGenerateCustom}
              disabled={isGenerating || !topic.trim()}
              className="px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all disabled:opacity-50 flex items-center gap-2 whitespace-nowrap active:scale-95"
            >
              {isGenerating ? "Preparing Challege..." : "Generate Mastery Test"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        <section>
          <h2 className={cn("text-xl font-bold mb-6", currentTheme.text)}>Popular Challenges</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PRESET_EXAMS.map((exam, idx) => (
              <motion.button
                key={idx}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setTopic(exam.title)}
                className="bg-white/5 border border-white/10 p-6 rounded-3xl flex items-center gap-6 text-left group hover:bg-white/10 transition-all"
              >
                <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  {exam.icon}
                </div>
                <div className="flex-1">
                  <h3 className={cn("font-bold text-lg", currentTheme.text)}>{exam.title}</h3>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">{exam.level}</span>
                    <span className="text-white/20">•</span>
                    <span className="text-xs text-slate-400">{exam.questions} Questions</span>
                  </div>
                </div>
                <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                  <ArrowRight className="w-5 h-5 text-indigo-400" />
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function ExamModal({ exam, theme, onClose }: { exam: ExamData, theme: ThemeName, onClose: () => void }) {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [showResults, setShowResults] = useState(false);

  const currentQuestion = exam.questions[currentQuestionIndex];
  const currentTheme = THEMES[theme];

  const handleOptionSelect = (index: number) => {
    if (isAnswered) return;
    setSelectedOption(index);
  };

  const handleNext = () => {
    if (selectedOption === currentQuestion.correctIndex) {
      setScore(s => s + 1);
    }

    if (currentQuestionIndex < exam.questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
      setSelectedOption(null);
      setIsAnswered(false);
    } else {
      setShowResults(true);
    }
  };

  const handleCheck = () => {
    if (selectedOption === null) return;
    setIsAnswered(true);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className={cn(
          "w-full max-w-2xl rounded-[2.5rem] border p-8 flex flex-col relative overflow-hidden",
          currentTheme.card, currentTheme.border
        )}
      >
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5 text-slate-400" />
        </button>

        {!showResults ? (
          <>
            <div className="mb-8 relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <Brain className={cn("w-5 h-5", currentTheme.accent)} />
                <span className="text-xs font-bold uppercase tracking-widest text-slate-500">
                  Question {currentQuestionIndex + 1} of {exam.questions.length}
                </span>
              </div>
              <h2 className={cn("text-2xl font-bold leading-tight", currentTheme.text)}>
                {currentQuestion.question}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 mb-8 relative z-10">
              {currentQuestion.options.map((option, idx) => {
                let bgColor = "bg-white/5 hover:bg-white/10";
                let borderColor = "border-white/10";
                
                if (isAnswered) {
                  if (idx === currentQuestion.correctIndex) {
                    bgColor = "bg-emerald-500/20";
                    borderColor = "border-emerald-500";
                  } else if (idx === selectedOption) {
                    bgColor = "bg-red-500/20";
                    borderColor = "border-red-500";
                  }
                } else if (selectedOption === idx) {
                  bgColor = cn(theme === 'CYBER_TERMINAL' ? "bg-green-500/20" : "bg-indigo-500/20");
                  borderColor = cn(theme === 'CYBER_TERMINAL' ? "border-green-500" : "border-indigo-500");
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleOptionSelect(idx)}
                    disabled={isAnswered}
                    className={cn(
                      "w-full p-4 rounded-2xl border text-left flex items-center gap-4 transition-all",
                      bgColor, borderColor,
                      isAnswered && idx === currentQuestion.correctIndex ? "ring-2 ring-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.2)]" : ""
                    )}
                  >
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold",
                      selectedOption === idx ? "bg-white text-slate-900" : "bg-white/10 text-slate-400"
                    )}>
                      {String.fromCharCode(65 + idx)}
                    </div>
                    <span className={cn("text-base font-medium", currentTheme.text)}>{option}</span>
                    {isAnswered && idx === currentQuestion.correctIndex && <Check className="ml-auto w-5 h-5 text-emerald-500" />}
                    {isAnswered && idx === selectedOption && idx !== currentQuestion.correctIndex && <X className="ml-auto w-5 h-5 text-red-500" />}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "p-5 rounded-2xl mb-8 flex gap-4 border relative z-10",
                  selectedOption === currentQuestion.correctIndex ? "bg-emerald-500/10 border-emerald-500/20" : "bg-red-500/10 border-red-500/20"
                )}
              >
                <div className="mt-1">
                  {selectedOption === currentQuestion.correctIndex ? (
                    <Trophy className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <HelpCircle className="w-5 h-5 text-red-400" />
                  )}
                </div>
                <div>
                  <p className={cn("text-xs font-bold uppercase mb-1 tracking-wider", selectedOption === currentQuestion.correctIndex ? "text-emerald-400" : "text-red-400")}>
                    {selectedOption === currentQuestion.correctIndex ? "Correct! Nimeipenda Hii!" : "Not quite! Sio Mbaya, Let's learn."}
                  </p>
                  <p className="text-sm text-slate-300 leading-relaxed font-light">
                    {currentQuestion.explanation}
                  </p>
                </div>
              </motion.div>
            )}

            <div className="mt-auto flex justify-end relative z-10">
              {!isAnswered ? (
                <button
                  onClick={handleCheck}
                  disabled={selectedOption === null}
                  className={cn(
                    "px-10 py-4 rounded-full font-bold transition-all transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed",
                    theme === 'CYBER_TERMINAL' ? "bg-green-600 text-white shadow-[0_0_20px_rgba(22,163,74,0.3)]" : "bg-indigo-600 text-white shadow-[0_0_20px_rgba(79,70,229,0.3)]"
                  )}
                >
                  Verify Answer
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className={cn(
                    "px-10 py-4 rounded-full font-bold flex items-center gap-2 transition-all transform active:scale-95",
                    theme === 'CYBER_TERMINAL' ? "bg-green-600 text-white shadow-[0_0_20px_rgba(22,163,74,0.3)]" : "bg-indigo-600 text-white shadow-[0_0_20px_rgba(79,70,229,0.3)]"
                  )}
                >
                  {currentQuestionIndex < exam.questions.length - 1 ? "Next Question" : "View Results"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center relative z-10">
            <div className={cn(
              "w-28 h-28 rounded-full flex items-center justify-center mb-6 shadow-2xl relative",
              score / exam.questions.length >= 0.7 ? "bg-emerald-500/20 text-emerald-500" : "bg-indigo-500/20 text-indigo-100"
            )}>
              <Award className="w-14 h-14" />
              <div className="absolute -bottom-2 -right-2 bg-white rounded-full p-2 text-slate-900 border-4 border-slate-900">
                <Trophy className="w-5 h-5" />
              </div>
            </div>
            
            <h2 className={cn("text-4xl font-black mb-3 tracking-tight", currentTheme.text)}>{exam.title} Complete</h2>
            <p className="text-slate-400 mb-10 max-w-md text-lg leading-relaxed">
              {score >= exam.questions.length * 0.7 
                ? "Excellent performance! Mazee, your mastery of these concepts is solid. Keep pushing the boundaries!" 
                : "Good attempt! Persistence is the key to mastering STEM. Let's review the concepts and try again soon."}
            </p>
            
            <div className="bg-white/5 border border-white/10 rounded-[2rem] p-10 mb-10 w-full max-w-sm backdrop-blur-md">
              <div className="text-7xl font-black mb-2 tabular-nums tracking-tighter">
                {Math.round((score / exam.questions.length) * 100)}%
              </div>
              <p className="text-xs uppercase tracking-[0.3em] font-black text-slate-500">Mastery Score</p>
              <div className="mt-4 flex justify-center gap-1.5">
                {Array.from({ length: exam.questions.length }).map((_, i) => (
                  <div key={i} className={cn(
                    "h-1.5 w-8 rounded-full transition-all",
                    i < score ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-white/10"
                  )} />
                ))}
              </div>
            </div>

            <button
              onClick={onClose}
              className={cn(
                "px-12 py-5 rounded-full font-black text-sm uppercase tracking-[0.2em] transition-all transform active:scale-95 group flex items-center gap-3",
                theme === 'CYBER_TERMINAL' ? "bg-green-600 text-white shadow-[0_0_30px_rgba(22,163,74,0.4)]" : "bg-white text-slate-900"
              )}
            >
              Return to Session
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

