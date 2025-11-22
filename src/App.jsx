import React, { useState, useRef, useEffect } from 'react';
import { Camera, Mic, Square, Download, Settings, Heart, MessageCircle } from 'lucide-react';
import { GoogleGenerativeAI } from '@google/generative-ai';

// --- Configuration ---
const GENERATION_CONFIG = {
  temperature: 0.9,
  topP: 0.8,
  maxOutputTokens: 200,
};

const SYSTEM_PROMPT = `
You are the backend for a simulated live-stream platform called HypeCam. 
The user is streaming to a camera. Your job is to generate realistic, encouraging, and "hype" audience comments based on what the user says.

Instructions:
1. Analyze the input text (transcript of user speech).
2. Generate 2-4 distinct comments from different "users".
3. The comments must be relevant to the specific topic the user is discussing.
4. Include meaningful questions that prompt the user to elaborate.
5. Use "internet slang", emojis, and various tones (excited, curious, funny).
6. Return ONLY a valid JSON array of objects. No markdown formatting.
Format: [{"user": "Username", "text": "Comment text", "color": "#hexcolor"}]
Colors should be high contrast neon colors (pink, cyan, yellow, lime, white).
`;

// --- Helper: Random Usernames for "Join" messages ---
const randomNames = ["GlitchMaster", "NeonRider", "CyberPunk99", "PixelQueen", "VibeCheck", "RetroSoul"];

const HypeCam = () => {
  // --- State ---
  const [apiKey, setApiKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [stream, setStream] = useState(null);
  const [comments, setComments] = useState([]);
  const [viewCount, setViewCount] = useState(1204);
  const [transcriptBuffer, setTranscriptBuffer] = useState("");
  
  // --- Refs ---
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const chatEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const recognitionRef = useRef(null);

  // --- Initialization ---
  useEffect(() => {
    if (isRecording) {
      // Simulate viewer count fluctuation
      const interval = setInterval(() => {
        setViewCount(prev => prev + Math.floor(Math.random() * 10) - 3);
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [isRecording]);

  // --- Auto Scroll Logic ---
  const scrollToBottom = () => {
    if (chatContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
      // Only auto-scroll if user is already near bottom
      if (scrollHeight - scrollTop - clientHeight < 150) {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [comments]);

  // --- Camera & Mic Setup ---
  const startStream = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setupSpeechRecognition();
    } catch (err) {
      console.error("Error accessing media devices:", err);
      alert("Could not access camera/microphone.");
    }
  };

  // --- Speech Recognition (Web Speech API) ---
  const setupSpeechRecognition = () => {
    if (!('webkitSpeechRecognition' in window)) {
      alert("Your browser does not support Web Speech API. Please use Chrome.");
      return;
    }

    const recognition = new window.webkitSpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1];
      if (lastResult.isFinal) {
        const text = lastResult[0].transcript;
        handleNewSpeech(text);
      }
    };

    recognition.onend = () => {
      if (isRecording) recognition.start(); // Keep listening
    };

    recognitionRef.current = recognition;
  };

  // --- AI Generation Logic ---
  const handleNewSpeech = async (text) => {
    if (!text.trim()) return;

    // Add transcription to local "subtitles" or logs (optional, handled by buffer here)
    console.log("User said:", text);

    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash", generationConfig: GENERATION_CONFIG });
      
      const prompt = `${SYSTEM_PROMPT}\n\nUser said: "${text}"`;
      
      const result = await model.generateContent(prompt);
      const response = result.response;
      const jsonText = response.text().replace(/```json|```/g, '').trim(); // Clean markdown
      
      const newComments = JSON.parse(jsonText);
      
      // Stagger the comments slightly so they don't appear all at once
      newComments.forEach((comment, index) => {
        setTimeout(() => {
          setComments(prev => [...prev, { ...comment, id: Date.now() + index }]);
        }, index * 800); // 800ms delay between comments derived from one sentence
      });

    } catch (error) {
      console.error("Gemini Error:", error);
    }
  };

  // --- Recording Control ---
  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const startRecording = () => {
    if (!stream) return;
    
    recordedChunksRef.current = [];
    const mediaRecorder = new MediaRecorder(stream);
    
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordedChunksRef.current.push(event.data);
      }
    };

    mediaRecorder.start();
    mediaRecorderRef.current = mediaRecorder;
    
    if (recognitionRef.current) recognitionRef.current.start();
    
    setIsRecording(true);
    
    // Initial "Stream Started" fake comments
    setComments([
      { user: "System", text: "🔴 Stream is LIVE!", color: "#ff00ff", id: 1 },
      { user: "HypeBot", text: "Let's goooo! waiting for the content!", color: "#00ffff", id: 2 }
    ]);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsRecording(false);
  };

  const downloadVideo = () => {
    const blob = new Blob(recordedChunksRef.current, { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = `hypecam-stream-${Date.now()}.mp4`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
  };

  // --- Render: Configuration Screen ---
  if (!isConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white relative overflow-hidden">
        <div className="scanlines"></div>
        <div className="z-20 p-8 border-2 border-[#ff00ff] shadow-[0_0_20px_#ff00ff] bg-black/90 max-w-md w-full">
          <h1 className="text-5xl font-bold mb-6 glitch-text text-center" data-text="HYPECAM">HYPECAM</h1>
          <p className="text-[#00ffff] mb-4 font-mono text-sm">Enter Gemini API Key to activate AI Audience.</p>
          <input 
            type="password" 
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste API Key here..."
            className="w-full bg-gray-900 border border-[#00ffff] p-3 text-white outline-none focus:shadow-[0_0_10px_#00ffff] mb-6 font-mono"
          />
          <button 
            onClick={() => {
              if(apiKey) {
                setIsConfigured(true);
                startStream();
              }
            }}
            className="w-full bg-[#ff00ff] hover:bg-[#d400d4] text-black font-bold py-3 text-xl uppercase tracking-widest transition-all hover:shadow-[0_0_15px_#ff00ff]"
          >
            Enter Studio
          </button>
        </div>
      </div>
    );
  }

  // --- Render: Studio Interface ---
  return (
    <div className="h-screen w-screen flex flex-col md:flex-row bg-black overflow-hidden relative">
      <div className="scanlines"></div>

      {/* Main Video Area */}
      <div className="relative flex-1 bg-[#111] flex items-center justify-center overflow-hidden">
        <video 
          ref={videoRef} 
          autoPlay 
          muted 
          className={`w-full h-full object-cover ${isRecording ? 'opacity-100' : 'opacity-50 grayscale'}`}
        />
        
        {/* Live Overlay UI */}
        <div className="absolute top-6 left-6 flex gap-4 z-20">
          {isRecording && (
            <div className="bg-red-600 text-white px-3 py-1 font-bold animate-pulse uppercase text-sm tracking-widest border border-red-400">
              LIVE
            </div>
          )}
          <div className="bg-black/60 text-[#00ffff] px-3 py-1 font-mono text-sm border border-[#00ffff] flex items-center gap-2">
            <Heart size={14} className={isRecording ? "text-[#ff00ff]" : "text-gray-500"} />
            {viewCount.toLocaleString()}
          </div>
        </div>

        {!isRecording && recordedChunksRef.current.length === 0 && (
           <div className="absolute z-30 text-center">
             <h2 className="text-3xl font-bold text-white mb-2 glitch-text" data-text="READY?">READY?</h2>
             <p className="text-gray-400 font-mono">Press record to start the hype.</p>
           </div>
        )}

        {/* Controls */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 flex gap-6">
          <button 
            onClick={toggleRecording}
            className={`p-4 rounded-full border-2 transition-all transform hover:scale-110 ${
              isRecording 
                ? 'bg-red-600 border-red-400 shadow-[0_0_20px_red]' 
                : 'bg-white text-black border-[#00ffff] shadow-[0_0_20px_white]'
            }`}
          >
            {isRecording ? <Square fill="white" /> : <Camera />}
          </button>
          
          {!isRecording && recordedChunksRef?.current.length > 0 && (
            <button 
              onClick={downloadVideo}
              className="p-4 rounded-full bg-[#00ffff] text-black border-2 border-white shadow-[0_0_15px_#00ffff] hover:bg-[#ccffff]"
            >
              <Download />
            </button>
          )}
        </div>
      </div>

      {/* Chat / Hype Sidebar */}
      <div className="w-full md:w-96 bg-black/90 border-l-2 border-[#ff00ff] flex flex-col z-20 relative h-[30vh] md:h-full">
        {/* Chat Header */}
        <div className="p-4 border-b border-[#333] bg-[#050505] flex justify-between items-center">
          <h3 className="text-[#ff00ff] font-bold tracking-widest flex items-center gap-2">
            <MessageCircle size={18} /> LIVE CHAT
          </h3>
          <Settings size={18} className="text-gray-500 cursor-pointer hover:text-white" />
        </div>

        {/* Chat Messages Area */}
        <div 
          ref={chatContainerRef}
          className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-sm scroll-smooth"
        >
           {comments.length === 0 && (
             <div className="text-gray-600 italic text-center mt-10">
               Waiting for stream to start...
             </div>
           )}
           
           {comments.map((msg) => (
             <div key={msg.id} className="animate-fade-in-up">
               <span style={{ color: msg.color }} className="font-bold text-shadow-sm">
                 {msg.user}
               </span>
               <span className="text-gray-400 mx-1">:</span>
               <span className="text-white break-words">{msg.text}</span>
             </div>
           ))}
           <div ref={chatEndRef} />
        </div>

        {/* Chat Input Placeholder (Decorative) */}
        <div className="p-4 border-t border-[#333] bg-[#0a0a0a]">
          <div className="w-full bg-[#222] p-2 text-gray-500 text-xs border border-[#444] rounded select-none">
            Chat is disabled for streamer...
          </div>
        </div>
      </div>
    </div>
  );
};

export default HypeCam;