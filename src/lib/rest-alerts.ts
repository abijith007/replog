"use client";
let audio: AudioContext | null = null;
export async function enableRestSound() {
  if (typeof window === "undefined") return false;
  try {
    audio ??= new AudioContext();
    await audio.resume();
    return audio.state === "running";
  } catch {
    return false;
  }
}
export function restSoundReady() {
  return audio?.state === "running";
}
export function playRestSound() {
  if (!audio || audio.state !== "running") return false;
  try {
    for (const offset of [0, 0.22, 0.44]) {
      const oscillator = audio.createOscillator(),
        gain = audio.createGain(),
        at = audio.currentTime + offset;
      oscillator.frequency.value = offset === 0.44 ? 880 : 660;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.17);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.18);
    }
    return true;
  } catch {
    return false;
  }
}
export function restAlertDue(end: number, now: number, fired: number) {
  return end > 0 && now >= end && now - end <= 30000 && fired !== end;
}
