import Link from "next/link";
import { Play } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";

export const metadata = { title: "Feather Run — the idea" };

// The one-page idea for Feather Run, written for the owner to read and react
// to before more is built. Not linked from the nav; reached by URL
// (/run/pitch). The chapters are a proposal drawn from the story already in
// the app (the Story page) — hers to change.

const MOVES = [
  { icon: "↔", name: "Three lanes", text: "Swipe left or right to go round the crystal rocks and the spider's webs." },
  { icon: "↑", name: "Jump", text: "Swipe up to hop over a log. Feathers arc over each one." },
  { icon: "↓", name: "Slide", text: "Swipe down to slide under the bunting arches." },
  { icon: "wing", name: "Catch the wind", text: "A wind gust lifts her onto her wings to fly through a ribbon of feathers." },
];

const CAST = [
  { name: "Ms. Feather Pop", text: "The hero. Her wings are her special power: catch the wind and she flies." },
  { name: "Pip the falcon", text: "The little friend she is teaching to be brave. He joins her from chapter two." },
  { name: "The Spider", text: "The trickster who strings webs across the road. Cheeky, never scary." },
  { name: "The hatchlings", text: "The creatures children hatch from their eggs could join as helpers later." },
];

const COLOURS = [
  { name: "Night", value: "#0a0318", light: true },
  { name: "Deep purple", value: "#3509a6", light: true },
  { name: "Hot pink", value: "#f60993", light: true },
  { name: "Magenta", value: "#cd04d1", light: true },
  { name: "Orchid", value: "#ba7ada", light: false },
  { name: "Gold", value: "#ffcf45", light: false },
];

export default function RunPitchPage() {
  return (
    <main className="page pitch-page">
      <header className="pitch-hero">
        <span className="pitch-kicker">A new game for Ms. Feather Pop</span>
        <h1>
          Feather Run
          <small>working title</small>
        </h1>
        <p className="pitch-lede">
          Ms. Feather Pop runs the sky road of Strudelay to the castle, catching feathers and
          spelling magic words on the way. It plays like the running games children already love,
          and every part of it comes from your story.
        </p>
        <div className="pitch-cta">
          <Link href="/run" className="run-btn is-go">
            <Play aria-hidden className="h-6 w-6 fill-current" /> Play the first slice
          </Link>
          <small>
            An early slice so you can feel it: one world, a stand-in character, and nothing is
            saved yet. Best on a phone.
          </small>
        </div>
      </header>

      <div className="pitch-shots">
        {/* eslint-disable @next/next/no-img-element */}
        <img src="/media/run/slice-hero.webp" alt="Ms. Feather Pop waiting on the sky road, the castle behind her" width={540} height={960} />
        <img src="/media/run/slice-webs.webp" alt="Running towards a spider web, a log and a bunting arch" width={540} height={960} />
        <img src="/media/run/slice-arches.webp" alt="Sliding under a row of bunting arches" width={540} height={960} />
        {/* eslint-enable @next/next/no-img-element */}
      </div>

      <section className="pitch-section">
        <h2>How it plays</h2>
        <div className="pitch-grid">
          {MOVES.map((m) => (
            <div key={m.name} className="pitch-card">
              {m.icon === "wing" ? <FpIcon name="wing" size={30} /> : <i aria-hidden>{m.icon}</i>}
              <b>{m.name}</b>
              <span>{m.text}</span>
            </div>
          ))}
        </div>
        <p>
          She has three hearts, so one bump does not end the run. The first three things in her
          way teach the three moves and cost nothing, so even a very young child gets going.
        </p>
      </section>

      <section className="pitch-section">
        <h2>It tells her story</h2>
        <p>
          The game is built from the story already in the app: the cliffs of Strudelay, the wind
          that sings like a tin whistle, Pip and his brave hops, the gold feather, and the spider.
          Each chapter is a place, a feather to earn, and words to spell.
        </p>
        <ol className="pitch-list">
          <li>
            <span>
              <b>The Wind Whistle.</b> The night road to the castle. She follows the wind&apos;s song.
              This is the slice you can play now.
            </span>
          </li>
          <li>
            <span>
              <b>A Brave Hop.</b> The cliff path with Pip, who is learning to be brave. Earns the
              Feather of Courage.
            </span>
          </li>
          <li>
            <span>
              <b>The Whistle Answers.</b> Up above the clouds on her wings. Earns the Falcon
              Feather.
            </span>
          </li>
          <li>
            <span>
              <b>Confidence, Wisdom and Joy.</b> Three more worlds, one for each feather still to
              earn, ending at the castle.
            </span>
          </li>
        </ol>
        <p>Between chapters, a short scene in your own voice moves the story on.</p>
        <p className="pitch-note">
          These chapters are our proposal. The story is yours: change the places, the order, the
          ending, anything.
        </p>
      </section>

      <section className="pitch-section">
        <h2>Who is in it</h2>
        <div className="pitch-grid">
          {CAST.map((c) => (
            <div key={c.name} className="pitch-card">
              <b>{c.name}</b>
              <span>{c.text}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="pitch-section">
        <h2>Still a reading game</h2>
        <p>
          Letters appear on the road. Catching them in order spells a word from the story: WIND,
          HOP, PIP, BRAVE, GOLD. When the game joins the rest of the app, those words are planned
          to count towards eggs, levels and the leaderboards like every other word a child finds.
        </p>
      </section>

      <section className="pitch-section">
        <h2>The look</h2>
        <p>The colours come from your website: night sky, deep purple, hot pink and gold.</p>
        <div className="pitch-swatches">
          {COLOURS.map((c) => (
            <span key={c.name} style={{ background: c.value, color: c.light ? "#fff" : "#1a0638" }}>
              {c.name}
            </span>
          ))}
        </div>
        <p className="pitch-note">
          The Ms. Feather Pop in this slice is a simple stand-in so the game can be played today.
          The next step is a proper 3D model of her, made from your character art.
        </p>
      </section>

      <section className="pitch-section">
        <h2>What we need from you</h2>
        <ol className="pitch-list">
          <li>
            <span>
              <b>Your story, in your words.</b> Why is she running? What is waiting at the castle?
              What does the spider want?
            </span>
          </li>
          <li>
            <span>
              <b>What each feather stands for,</b> so each chapter can teach or celebrate it.
            </span>
          </li>
          <li>
            <span>
              <b>A clear picture of her standing straight,</b> front and side, for the 3D model.
            </span>
          </li>
          <li>
            <span>
              <b>Your songs.</b> Which ones should play during a run?
            </span>
          </li>
          <li>
            <span>
              <b>Your reaction to the slice.</b> What feels right, and what doesn&apos;t.
            </span>
          </li>
        </ol>
      </section>
    </main>
  );
}
