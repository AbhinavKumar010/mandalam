import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import './StoryMusicPlayer.css';

const tracks = {
  calm: { label: 'Calm', notes: [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23], beat: 0.48, wave: 'sine' },
  dreamy: { label: 'Dreamy', notes: [392, 493.88, 587.33, 493.88, 349.23, 440, 523.25, 440], beat: 0.58, wave: 'triangle' },
  upbeat: { label: 'Upbeat', notes: [392, 440, 523.25, 587.33, 523.25, 440, 392, 329.63], beat: 0.3, wave: 'triangle' },
  lofi: { label: 'Lo-fi', notes: [196, 233.08, 261.63, 311.13, 293.66, 261.63, 233.08, 196], beat: 0.72, wave: 'sine' },
  sunset: { label: 'Sunset', notes: [220, 261.63, 329.63, 392, 349.23, 329.63, 261.63, 220], beat: 0.62, wave: 'sine' },
  focus: { label: 'Focus', notes: [329.63, 392, 493.88, 392, 349.23, 440, 523.25, 440], beat: 0.82, wave: 'triangle' },
  playful: { label: 'Playful', notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46], beat: 0.24, wave: 'triangle' },
  ambient: { label: 'Ambient', notes: [174.61, 220, 261.63, 329.63, 261.63, 220, 196, 233.08], beat: 0.92, wave: 'sine' },
};

export default function StoryMusicPlayer({ trackId }) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const playerRef = useRef(null);
  const track = tracks[trackId];

  const stopMusic = () => {
    const player = playerRef.current;
    if (player) {
      clearTimeout(player.timer);
      player.context.close();
      playerRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => () => {
    const player = playerRef.current;
    if (player) {
      clearTimeout(player.timer);
      player.context.close();
    }
  }, [trackId]);

  const toggleMusic = async () => {
    if (playing) {
      stopMusic();
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass || !track) {
      setError('Story music is not supported by this browser.');
      return;
    }

    try {
      const context = new AudioContextClass();
      await context.resume();
      const player = { context, timer: null, step: 0 };
      playerRef.current = player;
      const playNote = () => {
        if (playerRef.current !== player) return;
        const startAt = context.currentTime + 0.02;
        const duration = track.beat;
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.type = track.wave;
        oscillator.frequency.value = track.notes[player.step % track.notes.length];
        volume.gain.setValueAtTime(0.0001, startAt);
        volume.gain.linearRampToValueAtTime(0.035, startAt + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.0001, startAt + duration * 0.85);
        oscillator.connect(volume);
        volume.connect(context.destination);
        oscillator.start(startAt);
        oscillator.stop(startAt + duration);
        player.step += 1;
        player.timer = setTimeout(playNote, duration * 1000);
      };
      playNote();
      setError('');
      setPlaying(true);
    } catch {
      setError('Could not start Story music. Tap to try again.');
    }
  };

  if (!track) return null;

  return (
    <div className="story-music">
      <button
        type="button"
        className="story-music__toggle"
        onClick={toggleMusic}
        aria-label={`${playing ? 'Turn off' : 'Play'} ${track.label} Story music`}
        aria-pressed={playing}
        title={`${playing ? 'Turn off' : 'Play'} ${track.label} music`}
      >
        {playing ? <Volume2 size={17} /> : <VolumeX size={17} />}
        <span>{playing ? 'Music on' : track.label}</span>
      </button>
      {error && <span className="story-music__error" role="status">{error}</span>}
    </div>
  );
}
