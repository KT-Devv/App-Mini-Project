import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';

function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/** Records from the microphone and transcribes through the `voice-to-text` Edge Function. */
export function useVoiceInput(onText: (text: string) => void) {
  const [state, setState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const recorder = useRef<MediaRecorder | null>(null);
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices;

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setState('transcribing');
        try {
          const audio = await toBase64(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
          const { data, error } = await supabase.functions.invoke<{ text?: string }>('voice-to-text', { body: { audio } });
          if (error) throw error;
          if (data?.text) onText(data.text.trim());
        } catch {
          toast.error("Couldn't transcribe that recording.");
        } finally {
          setState('idle');
        }
      };
      rec.start();
      recorder.current = rec;
      setState('recording');
    } catch {
      toast.error('Microphone access was blocked.');
    }
  }

  function stop() {
    recorder.current?.stop();
    recorder.current = null;
  }

  return { state, supported, toggle: () => (state === 'recording' ? stop() : state === 'idle' ? start() : undefined) };
}
