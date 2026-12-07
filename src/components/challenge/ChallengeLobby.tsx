"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Hourglass, Search } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";
import { Wordshake, type DuelRound } from "@/components/Wordshake";
import {
  finishChallengeAction,
  joinChallengeAction,
  markChallengesSeenAction,
  startChallengeAction,
  type ChallengeRound,
  type FinishResult,
  type StartResult,
} from "@/lib/letter-pop-duel-actions";
import type { DuelPlayer, MyChallenge, OpenChallenge } from "@/lib/letter-pop-duel";
import { pop } from "@/lib/audio";

function avatarSrc(avatar?: string) {
  return `/media/avatars/${avatar ?? "kid-ari"}-idle.png`;
}

function Face({ player, size = 44 }: { player: DuelPlayer; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="lb-avatar" src={avatarSrc(player.avatar)} alt="" width={size} height={size} />;
}

function outcome(mine: number, theirs: number): "win" | "loss" | "tie" {
  return mine > theirs ? "win" : mine < theirs ? "loss" : "tie";
}
const OUTCOME_LABEL = { win: "You won!", loss: "Good try!", tie: "It's a tie!" } as const;
const OUTCOME_TAG = { win: "Won", loss: "Lost", tie: "Tie" } as const;

export function ChallengeLobby({
  me,
  open,
  mine,
  maxWaiting,
  initialBest,
  header,
}: {
  me: DuelPlayer;
  open: OpenChallenge[];
  mine: MyChallenge[];
  /** How many boards one explorer may have waiting for a challenger. */
  maxWaiting: number;
  initialBest: number;
  header: ReactNode;
}) {
  const router = useRouter();
  const [round, setRound] = useState<ChallengeRound | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [saving, setSaving] = useState(false);
  // What this visit changed, so the lobby is right the moment a round ends
  // instead of waiting for the server list to come back (it can take a while):
  // rows to add to "My challenges" and waiting boards that are now taken.
  const [added, setAdded] = useState<MyChallenge[]>([]);
  const [taken, setTaken] = useState<string[]>([]);

  // Opening the lobby marks the results shown here as seen.
  const newestNew = mine.reduce((t, m) => (m.kind === "result" && m.isNew ? Math.max(t, m.at) : t), 0);
  useEffect(() => {
    if (newestNew > 0) void markChallengesSeenAction(newestNew);
  }, [newestNew]);

  async function begin(id: string, start: () => Promise<StartResult>) {
    if (busy) return;
    pop();
    setBusy(id);
    setNotice(null);
    const r = await start().catch(() => null);
    setBusy(null);
    if (!r) {
      setNotice("Something went wrong. Please try again.");
    } else if (!r.ok) {
      setNotice(r.reason);
      router.refresh();
    } else {
      const next = r.round;
      if (next.kind === "join") setTaken((t) => [...t, next.key]);
      setResult(null);
      setRound(next);
      window.scrollTo({ top: 0 });
    }
  }

  const onFinish = useCallback(
    (score: number, words: number) => {
      if (!round) return;
      setSaving(true);
      finishChallengeAction(
        round.kind === "host"
          ? { kind: "host", grid: round.grid, score, words }
          : { kind: "join", key: round.key, score, words },
      )
        .catch((): FinishResult => ({ ok: false, reason: "We could not save that round. Check your connection." }))
        .then((r) => {
          if (r.ok) {
            const row: MyChallenge =
              r.kind === "host"
                ? { id: `h-${r.key}`, kind: "waiting", at: Date.now(), myScore: r.myScore, playing: false }
                : {
                    id: `j-${round.kind === "join" ? round.key : ""}`,
                    kind: "result",
                    at: Date.now(),
                    myScore: r.myScore,
                    theirScore: r.theirScore,
                    opponent: r.opponent,
                    isNew: false,
                  };
            setAdded((a) => [row, ...a.filter((x) => x.id !== row.id)]);
          }
          setResult(r);
          setSaving(false);
        });
    },
    [round],
  );

  const duel = useMemo<DuelRound | null>(
    () =>
      round
        ? { grid: round.grid, opponent: round.kind === "join" ? round.opponent : undefined, onFinish }
        : null,
    [round, onFinish],
  );

  function backToLobby() {
    pop();
    setRound(null);
    setResult(null);
    router.refresh();
    window.scrollTo({ top: 0 });
  }

  if (round && duel) {
    return (
      <>
        <div className="ch-versus" aria-label="Challenge">
          <span className="ch-versus-side">
            <Face player={me} size={40} />
            <b>{me.nickname}</b>
          </span>
          <em>VS</em>
          <span className="ch-versus-side">
            {round.kind === "join" ? <Face player={round.opponent} size={40} /> : <span className="ch-mystery">?</span>}
            <b>{round.kind === "join" ? round.opponent.nickname : "A member"}</b>
          </span>
        </div>
        <Wordshake duel={duel} initialBest={initialBest} />
        {saving || result ? (
          <div className="ch-overlay" role="dialog" aria-modal="true" aria-label="Challenge result">
            <div className="ch-result">
              {!result ? (
                <p className="ch-result-wait">Counting the points…</p>
              ) : !result.ok ? (
                <>
                  <h2 className="h-display">Oh no!</h2>
                  <p>{result.reason}</p>
                </>
              ) : result.kind === "host" ? (
                <>
                  <span className="ch-result-emoji" aria-hidden>
                    <FpIcon name="versus" size="1.1em" />
                  </span>
                  <h2 className="h-display">Challenge set!</h2>
                  <p className="ch-result-score">
                    <strong>{result.myScore}</strong> points to beat
                  </p>
                  <p>A member will play your board. Come back here to see who won!</p>
                </>
              ) : (
                <ResultFaceOff me={me} myScore={result.myScore} opponent={result.opponent} theirScore={result.theirScore} />
              )}
              {result ? (
                <button type="button" className="btn btn-gold btn-lg" onClick={backToLobby}>
                  Back to challenges
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </>
    );
  }

  // Server lists, plus what this visit changed (dropped once the server has it too).
  const allMine = [...added.filter((a) => !mine.some((m) => m.id === a.id)), ...mine];
  const openNow = open.filter((o) => !taken.includes(o.key));
  const waitingMine = allMine.filter((m) => m.kind === "waiting");
  const results = allMine.filter((m) => m.kind === "result");
  const canSetBoard = waitingMine.length < maxWaiting;
  const findLabel = openNow.length ? "Find a challenger" : "Set a challenge";

  return (
    <>
      {header}

      <section className="card lb-card ch-start">
        <button
          type="button"
          className="btn btn-gold btn-lg ch-find"
          onClick={() => begin("find", startChallengeAction)}
          disabled={busy !== null || (!openNow.length && !canSetBoard)}
        >
          {openNow.length ? <Search aria-hidden className="h-5 w-5" /> : <FpIcon name="letter" size={24} />}
          {busy === "find" ? "Getting the board ready…" : findLabel}
        </button>
        <p className="ch-start-note">
          {openNow.length
            ? `${openNow.length} ${openNow.length === 1 ? "board is" : "boards are"} waiting for you.`
            : canSetBoard
              ? "No boards are waiting right now. Set one, and a member will take you on."
              : "Your boards are waiting for a challenger. Check back soon!"}
        </p>
        {notice ? (
          <p className="ch-notice" role="status">
            {notice}
          </p>
        ) : null}
      </section>

      {openNow.length ? (
        <section className="card lb-card">
          <h2 className="ch-title">Waiting for a challenger</h2>
          <ul className="ch-list">
            {openNow.map((o) => {
              const id = `${o.host}:${o.key}`;
              return (
                <li key={id} className="ch-row">
                  <Face player={o.player} />
                  <span className="ch-row-main">
                    <b>{o.player.nickname}</b>
                    <small>has set a board</small>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => begin(id, () => joinChallengeAction(o.host, o.key))}
                    disabled={busy !== null}
                  >
                    {busy === id ? "…" : "Play"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {waitingMine.length || results.length ? (
        <section className="card lb-card">
          <h2 className="ch-title">My challenges</h2>
          <ul className="ch-list">
            {waitingMine.map((m) => (
              <li key={m.id} className="ch-row is-waiting">
                <span className="ch-row-icon" aria-hidden>
                  <Hourglass className="h-5 w-5" />
                </span>
                <span className="ch-row-main">
                  <b>{m.playing ? "A member is playing your board now!" : "Waiting for a challenger"}</b>
                  <small>Your score: {m.myScore} points</small>
                </span>
              </li>
            ))}
            {results.map((m) => {
              if (m.kind !== "result") return null;
              const o = outcome(m.myScore, m.theirScore);
              return (
                <li key={m.id} className={`ch-row is-${o}`}>
                  <Face player={m.opponent} />
                  <span className="ch-row-main">
                    <b>
                      vs {m.opponent.nickname}
                      {m.isNew ? <em className="ch-new">New</em> : null}
                    </b>
                    <small>
                      You {m.myScore} · {m.opponent.nickname} {m.theirScore}
                    </small>
                  </span>
                  <span className={`ch-tag is-${o}`}>
                    {o === "win" ? <FpIcon name="trophy" size={18} /> : null}
                    {OUTCOME_TAG[o]}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <p className="lb-cta ch-links">
        <Link href="/play" className="btn btn-ghost">
          <FpIcon name="letter" size={20} />
          Play Letter Pop
        </Link>
        <Link href="/leaderboard?board=letterpop" className="btn btn-ghost">
          <FpIcon name="trophy" size={18} />
          Records
        </Link>
      </p>
    </>
  );
}

function ResultFaceOff({
  me,
  myScore,
  opponent,
  theirScore,
}: {
  me: DuelPlayer;
  myScore: number;
  opponent: DuelPlayer;
  theirScore: number;
}) {
  const o = outcome(myScore, theirScore);
  return (
    <>
      <h2 className={`h-display ch-result-title is-${o}`}>{OUTCOME_LABEL[o]}</h2>
      <div className="ch-faceoff">
        <span className={`ch-faceoff-side ${o === "win" ? "is-winner" : ""}`}>
          <Face player={me} size={64} />
          <b>{me.nickname}</b>
          <strong>{myScore}</strong>
        </span>
        <em>VS</em>
        <span className={`ch-faceoff-side ${o === "loss" ? "is-winner" : ""}`}>
          <Face player={opponent} size={64} />
          <b>{opponent.nickname}</b>
          <strong>{theirScore}</strong>
        </span>
      </div>
      <p>
        {o === "win"
          ? "Same board, more points. Brilliant spelling!"
          : o === "loss"
            ? `${opponent.nickname} got a few more points this time. Try another board!`
            : "Same board, same points. What a match!"}
      </p>
    </>
  );
}
