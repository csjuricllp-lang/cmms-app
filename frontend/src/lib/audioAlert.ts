/**
 * CMMS Juric - Web Audio Synthesizer Engine
 * Generates pristine, zero-latency mathematical audio alerts directly in-browser.
 * Zero external MP3 network dependencies; works 100% offline and on spotty factory Wi-Fi.
 */

export type SoundTheme = 'chime' | 'pager' | 'siren' | 'pulse';

let audioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
        if (!audioCtx) {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            if (AudioContextClass) {
                audioCtx = new AudioContextClass();
            }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    } catch (e) {
        console.warn('AudioContext initialization failed:', e);
        return null;
    }
}

// User-gesture unlocking: unlocks AudioContext on the very first touch/click in the app
if (typeof window !== 'undefined') {
    const unlockAudio = () => {
        const ctx = getAudioContext();
        if (ctx && ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
        window.removeEventListener('touchstart', unlockAudio);
    };
    window.addEventListener('click', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
}

/**
 * Play a synthesized sound theme with volume scaling.
 * @param theme 'chime' | 'pager' | 'siren' | 'pulse'
 * @param volume 0.0 to 1.0 (default 0.8)
 * @param isCritical boolean flag for extra harmonics/urgency
 */
export function playAlertSound(
    theme: SoundTheme = 'chime',
    volume: number = 0.8,
    isCritical: boolean = false
) {
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const masterGain = ctx.createGain();
        // Scale master volume with safety clamp
        const clampedVol = Math.max(0.05, Math.min(volume, 1.0));
        masterGain.gain.setValueAtTime(clampedVol, now);
        masterGain.connect(ctx.destination);

        switch (theme) {
            case 'chime':
                playHarmonicChime(ctx, masterGain, now, isCritical);
                break;
            case 'pager':
                playIndustrialPager(ctx, masterGain, now, isCritical);
                break;
            case 'siren':
                playEmergencySiren(ctx, masterGain, now);
                break;
            case 'pulse':
                playRadarPulse(ctx, masterGain, now, isCritical);
                break;
            default:
                playHarmonicChime(ctx, masterGain, now, isCritical);
                break;
        }
    } catch (err) {
        console.warn('Failed to play alert sound:', err);
    }
}

/**
 * Enterprise Harmonic Chime (Hospital/Airport Dispatch 2-tone harmonic)
 * High-clarity chime that penetrates ambient plant noise cleanly.
 */
function playHarmonicChime(ctx: AudioContext, destination: GainNode, now: number, isCritical: boolean) {
    const freq1 = isCritical ? 784.0 : 659.25; // G5 or E5
    const freq2 = isCritical ? 1046.5 : 880.0; // C6 or A5

    // Tone 1
    playTone(ctx, destination, freq1, 'sine', now, 0.25, 0.45);
    playTone(ctx, destination, freq1 * 2, 'triangle', now, 0.2, 0.15); // subtle 2nd harmonic

    // Tone 2 (arrives slightly after Tone 1 for melodic cadence)
    playTone(ctx, destination, freq2, 'sine', now + 0.14, 0.55, 0.6);
    playTone(ctx, destination, freq2 * 2, 'triangle', now + 0.14, 0.45, 0.2);
}

/**
 * Industrial Pager (3 rapid high-urgency staccato pulses)
 * PagerDuty/Fire Department dispatch style: sharp, impossible to miss.
 */
function playIndustrialPager(ctx: AudioContext, destination: GainNode, now: number, isCritical: boolean) {
    const baseFreq = isCritical ? 1174.66 : 987.77; // D6 or B5
    const pulses = [
        { freq: baseFreq, start: now, dur: 0.08 },
        { freq: baseFreq * 1.33, start: now + 0.11, dur: 0.08 },
        { freq: baseFreq * 1.5, start: now + 0.22, dur: 0.14 },
    ];

    pulses.forEach(({ freq, start, dur }) => {
        playTone(ctx, destination, freq, 'square', start, dur, 0.4);
        playTone(ctx, destination, freq * 0.5, 'sine', start, dur, 0.2);
    });
}

/**
 * Emergency Breakdown Siren (Alternating high/low alert wobble)
 */
function playEmergencySiren(ctx: AudioContext, destination: GainNode, now: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';

    // Frequency modulation between 650Hz and 1000Hz
    osc.frequency.setValueAtTime(650, now);
    osc.frequency.linearRampToValueAtTime(1000, now + 0.2);
    osc.frequency.linearRampToValueAtTime(650, now + 0.4);
    osc.frequency.linearRampToValueAtTime(1050, now + 0.6);
    osc.frequency.linearRampToValueAtTime(650, now + 0.85);

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.05);
    gain.gain.setValueAtTime(0.5, now + 0.75);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(now);
    osc.stop(now + 0.95);
}

/**
 * Radar Pulse (Warm resonant low-frequency ping)
 */
function playRadarPulse(ctx: AudioContext, destination: GainNode, now: number, isCritical: boolean) {
    const freq = isCritical ? 698.46 : 523.25; // F5 or C5
    playTone(ctx, destination, freq, 'triangle', now, 0.4, 0.6);
    playTone(ctx, destination, freq * 2, 'sine', now, 0.35, 0.3);
}

/**
 * Helper to synthesize an individual envelope-shaped tone
 */
function playTone(
    ctx: AudioContext,
    destination: AudioNode,
    freq: number,
    type: OscillatorType,
    start: number,
    duration: number,
    peakGain: number
) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(start);
    osc.stop(start + duration + 0.05);
}

