"use client";

import Link from "next/link";
import { Home, Music, Pause, Play, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FpIcon } from "@/components/FpIcon";
import { DailyBonusCard } from "@/components/DailyBonusCard";
import { MediaGrid } from "@/components/MediaGrid";
import { MsFeatherPopAvatar } from "@/components/MsFeatherPopAvatar";
import {
  MUSIC_TRACKS,
  getMusicTrack,
  isMusicEnabled,
  setMusicEnabled,
  setMusicTrack,
  startMusic,
  stopMusic,
  type MusicTrack,
} from "@/lib/audio";

const noopSubscribe = () => () => {};

export default function MusicPage() {
  // Whether music is switched on for this device (read once the browser has taken over), or as just changed here.
  const storedOn = useSyncExternalStore<boolean>(noopSubscribe, isMusicEnabled, () => true);
  const [onNow, setMusicOn] = useState<boolean | null>(null);
  const musicOn = onNow ?? storedOn;
  const [playing, setPlaying] = useState(false);
  const startedRef = useRef(false);
  // The tune this device is set to (read once the browser has taken over), or the one just picked.
  const stored = useSyncExternalStore<MusicTrack>(noopSubscribe, getMusicTrack, () => "classic");
  const [picked, setPicked] = useState<MusicTrack | null>(null);
  const track = picked ?? stored;

  useEffect(() => () => stopMusic(), []);

  function toggle() {
    if (playing) {
      stopMusic();
      setPlaying(false);
    } else {
      if (!isMusicEnabled()) setMusicEnabled(true);
      startMusic();
      setPlaying(true);
      startedRef.current = true;
    }
  }

  /** Pick a tune: it is kept for the games, and starts playing so you can hear it. */
  function pick(id: MusicTrack) {
    setPicked(id);
    setMusicTrack(id);
    if (!isMusicEnabled()) setMusicEnabled(true);
    setMusicOn(true);
    startMusic();
    setPlaying(true);
    startedRef.current = true;
  }

  function toggleMute() {
    const next = !musicOn;
    setMusicOn(next);
    setMusicEnabled(next);
    if (!next) {
      stopMusic();
      setPlaying(false);
    }
  }

  return (
    <main className="page">
      <DailyBonusCard kind="music" />
      <MediaGrid kind="song" />

      <section className="card music-card">
        <span className="kicker">
          <Music aria-hidden className="h-4 w-4" />
          Music Station
        </span>
        <h1 className="h-display mt-2 text-3xl">
          <span className="h-gradient">Ms. Feather Pop&apos;s Tunes</span>
        </h1>
        <p>
          Pick the tune you like. It plays here and in the games. Listen as
          long as you like — only the first song each day earns the bonus.
        </p>

        <div className="music-choice" role="radiogroup" aria-label="Choose the music">
          {MUSIC_TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={track === t.id}
              className={`music-choice-btn ${track === t.id ? "is-on" : ""}`}
              onClick={() => pick(t.id)}
            >
              <FpIcon name="music" size={30} />
              <span className="music-choice-text">
                <strong>{t.name}</strong>
                <small>{t.about}</small>
              </span>
              <span className="music-choice-mark" aria-hidden>
                {track === t.id ? <FpIcon name="check" size={24} /> : null}
              </span>
            </button>
          ))}
        </div>

        <div className="music-stage">
          <MsFeatherPopAvatar pose={playing ? "cheer" : "wave"} size={160} />
        </div>

        <div className="music-controls">
          <button
            type="button"
            onClick={toggle}
            className="btn btn-gold btn-lg btn-pulse"
            disabled={!musicOn}
          >
            {playing ? (
              <>
                <Pause aria-hidden className="h-5 w-5" />
                Pause music
              </>
            ) : (
              <>
                <Play aria-hidden className="h-5 w-5" />
                Play music
              </>
            )}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className={`btn ${musicOn ? "btn-ghost" : "btn-sky"}`}
          >
            <Volume2 aria-hidden className="h-5 w-5" />
            {musicOn ? "Sound on" : "Sound off"}
          </button>
          <Link href="/" className="btn btn-ghost">
            <Home aria-hidden className="h-5 w-5" />
            Home
          </Link>
        </div>
      </section>
    </main>
  );
}
