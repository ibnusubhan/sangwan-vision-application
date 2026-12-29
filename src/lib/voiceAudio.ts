import type { InspectionStatus, VoiceSettings } from '../types';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playResultChime(status: InspectionStatus, volume = 0.8): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const clampedVol = Math.max(0.05, Math.min(1, volume)) * 0.25;

  if (status === 'OK') {
    // Crisp rising double-chime for OK / PASS
    const freqs = [660, 880];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(clampedVol, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.24);
    });
  } else {
    // Distinct low double warning buzz for NG / FAIL
    const freqs = [240, 190];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.18);
      gain.gain.setValueAtTime(0.001, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(clampedVol * 0.85, now + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.18);
    });
  }
}

export function announceInspectionResult(
  status: InspectionStatus,
  settings: VoiceSettings,
): void {
  if (settings.chimeEnabled) {
    playResultChime(status, settings.volume);
  }

  if (!settings.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      settings.language === 'ko' ? (status === 'OK' ? '양품' : '불량') : status === 'OK' ? 'OK' : 'NG',
    );
    utterance.lang = settings.language === 'ko' ? 'ko-KR' : 'en-US';
    utterance.volume = Math.max(0, Math.min(1, settings.volume));
    utterance.rate = status === 'OK' ? 1.05 : 0.95;
    utterance.pitch = status === 'OK' ? 1.1 : 0.85;

    // Slight delay so the audio chime doesn't overlap the spoken word
    const delay = settings.chimeEnabled ? 180 : 0;
    window.setTimeout(() => {
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors on restricted platforms
      }
    }, delay);
  } catch {
    // Gracefully fail if speech API is unavailable
  }
}
