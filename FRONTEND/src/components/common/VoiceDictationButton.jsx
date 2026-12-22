import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";

const getSpeechRecognitionCtor = () => {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

const LANG_OPTIONS = [
  { code: "en-IN", label: "EN" },
  { code: "bn-IN", label: "বাং" },
];

/**
 * Compact Web Speech API dictation button (zero backend, zero API cost).
 * Silently hides on browsers that don't support SpeechRecognition.
 */
const VoiceDictationButton = ({
  onTranscript,
  disabled = false,
  className = "",
  size = "sm",
}) => {
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState(() => {
    if (typeof window === "undefined") return "en-IN";
    return window.localStorage.getItem("nova_dictation_lang") || "en-IN";
  });

  const recognitionRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  // Cleanup on unmount so browser mic indicator never stays stuck
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    };
  }, []);

  if (!supported) return null;

  const stopListening = () => {
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const startListening = (targetLang = lang) => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec || disabled) return;

    try {
      const recognition = new SpeechRec();
      recognition.lang = targetLang;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        const chunks = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res?.isFinal && res[0]?.transcript) {
            chunks.push(res[0].transcript.trim());
          }
        }
        const spoken = chunks.join(" ").trim();
        if (spoken && onTranscriptRef.current) {
          onTranscriptRef.current(spoken);
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          toast.error("Microphone permission denied. Please allow mic access.");
        } else if (code === "no-speech") {
          toast.info("Didn't catch anything. Try speaking again.");
        } else if (code && code !== "aborted") {
          toast.error("Voice input stopped. Please try again.");
        }
        setListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      toast.error("Couldn't start voice input in this browser.");
      setListening(false);
      recognitionRef.current = null;
    }
  };

  const toggleListening = () => {
    if (disabled) return;
    if (listening) {
      stopListening();
    } else {
      startListening(lang);
    }
  };

  const cycleLang = (e) => {
    e.stopPropagation();
    const next = lang === "en-IN" ? "bn-IN" : "en-IN";
    setLang(next);
    try {
      window.localStorage.setItem("nova_dictation_lang", next);
    } catch {
      // ignore
    }
    if (listening) {
      stopListening();
      setTimeout(() => startListening(next), 120);
    }
  };

  const btnDim = size === "xs" ? "size-7" : "size-8";
  const iconDim = size === "xs" ? "size-3.5" : "size-4";
  const activeLangLabel = LANG_OPTIONS.find((l) => l.code === lang)?.label || "EN";

  return (
    <div className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      {listening && (
        <button
          type="button"
          onClick={cycleLang}
          title="Switch dictation language (English / Bengali)"
          className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 transition-colors cursor-pointer"
        >
          {activeLangLabel}
        </button>
      )}
      <button
        type="button"
        onClick={toggleListening}
        disabled={disabled}
        aria-label={listening ? "Stop voice dictation" : "Start voice dictation"}
        title={listening ? `Listening (${activeLangLabel}) — tap to stop` : `Voice input (${activeLangLabel})`}
        className={`
          relative ${btnDim} rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed
          ${
            listening
              ? "bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.55)] ring-2 ring-rose-400/50 animate-pulse"
              : "text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--surface-2)]"
          }
        `}
      >
        {listening ? (
          <MicOff className={iconDim} />
        ) : (
          <Mic className={iconDim} />
        )}
      </button>
    </div>
  );
};

export default VoiceDictationButton;

