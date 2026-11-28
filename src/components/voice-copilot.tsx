"use client";

import {
  Loader2Icon,
  MicIcon,
  MicOffIcon,
  SendIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface VoiceIntentPayload {
  action: "audit" | "payout" | "vault_status" | "demo_trap" | "demo_safe";
  mintAddress?: string | null;
  projectUrl?: string | null;
  destinationAddress?: string | null;
  amountSol?: number | null;
  summary: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceCopilotProps {
  onVoiceIntent: (intent: VoiceIntentPayload) => void;
  isSpeaking: boolean;
  spokenText: string | null;
  onStopSpeaking: () => void;
}

export function VoiceCopilot({
  onVoiceIntent,
  isSpeaking,
  spokenText,
  onStopSpeaking,
}: VoiceCopilotProps) {
  const [commandText, setCommandText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [lastStatus, setLastStatus] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const submitTranscript = async (transcript: string) => {
    const trimmed = transcript.trim();
    if (!trimmed) return;
    setIsParsing(true);
    setLastStatus(`Parsing: “${trimmed}”`);
    try {
      const res = await fetch("/api/voice/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: trimmed }),
      });
      if (!res.ok) throw new Error("Intent parse failed");
      const intent = (await res.json()) as VoiceIntentPayload;
      setLastStatus(intent.summary);
      setCommandText("");
      onVoiceIntent(intent);
    } catch {
      setLastStatus("Could not parse voice command.");
    } finally {
      setIsParsing(false);
    }
  };

  const toggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setLastStatus(
        "Browser mic speech recognition unavailable — type a command below.",
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      setIsListening(false);
      if (transcript) {
        setCommandText(transcript);
        void submitTranscript(transcript);
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setLastStatus("Microphone error — type your command instead.");
    };
    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    setIsListening(true);
    setLastStatus("Listening… say e.g. 'Check Trap Demo' or 'Audit WSOL'");
    rec.start();
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 backdrop-blur md:static md:rounded-xl md:border md:bg-card/90 md:p-4">
      <div className="mx-auto flex max-w-6xl flex-col gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant={isListening ? "destructive" : "default"}
            onClick={toggleMic}
            className={cn(
              "rounded-full shrink-0",
              isListening && "animate-pulse",
            )}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title="Push-to-Talk Voice Co-Pilot"
          >
            {isListening ? (
              <MicOffIcon className="size-4" />
            ) : (
              <MicIcon className="size-4" />
            )}
          </Button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitTranscript(commandText);
            }}
            className="flex flex-1 items-center gap-2"
          >
            <Input
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              placeholder='Voice / text command: e.g. "Check Trap Demo" or "Audit WSOL and send 0.1 SOL"'
              className="text-xs sm:text-sm"
              disabled={isParsing}
            />
            <Button
              type="submit"
              size="icon"
              variant="secondary"
              disabled={isParsing || !commandText.trim()}
              aria-label="Send voice intent"
            >
              {isParsing ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <SendIcon className="size-4" />
              )}
            </Button>
          </form>

          {isSpeaking && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onStopSpeaking}
              className="gap-1.5 shrink-0 border-primary/40 text-primary"
            >
              <VolumeXIcon className="size-3.5" />
              <span className="hidden sm:inline">Mute</span>
            </Button>
          )}
        </div>

        {(lastStatus || (isSpeaking && spokenText)) && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground px-1">
            <span className="truncate">
              {isSpeaking ? (
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <Volume2Icon className="size-3 animate-pulse" />
                  Speaking briefing…
                </span>
              ) : (
                lastStatus
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
