import confetti from 'canvas-confetti';

export function fireConfetti(): void {
  try {
    confetti({
      particleCount: 45,
      spread: 60,
      origin: { y: 0.65 },
      colors: ['#5865f2', '#23a55a', '#ffffff'],
      disableForReducedMotion: true,
    });
  } catch {
    //
  }
}
