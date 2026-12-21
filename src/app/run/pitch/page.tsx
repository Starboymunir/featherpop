import Link from "next/link";
import { Play } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";
import { STATION_THEMES } from "@/lib/park-hunt";

const PLACES = STATION_THEMES.map((station) => station.label);

export const metadata = { title: "Feather Run — the idea" };

// The one-page idea for Feather Run, written for the owner to read and react
// to before more is built. Not linked from the nav; reached by URL
// (/run/pitch). The places along the trail are the stations of her story as
// the Park Hunt already tells them — hers to change.

const MOVES = [
  { icon: "↔", name: "Three paths", text: "Swipe left or right to go round the mossy boulders and the spider's webs." },
  { icon: "↑", name: "Jump", text: "Swipe up to hop over a fallen log. Feathers arc over each one." },
  { icon: "↓", name: "Slide", text: "Swipe down to slide under the low branches." },
  { icon: "wing", name: "Catch the wind", text: "A wind gust lifts her onto her wings to fly through a ribbon of feathers." },
];

const CAST = [
  { name: "Ms. Feather Pop", text: "The hero. Her wings are her special power: catch the wind and she flies." },
  { name: "Pip the falcon", text: "The little friend she is teaching to be brave. He joins her from chapter two." },
  { name: "The Spider", text: "The trickster who strings webs across the trail. Cheeky, never scary." },
  { name: "The hatchlings", text: "The creatures children hatch from their eggs could join as helpers later." },
];

const COLOURS = [
  { name: "Pink crowns", value: "#ff7fc0", light: false },
  { name: "Lilac crowns", value: "#b58cff", light: false },
  { name: "Purple trunks", value: "#6f4aa6", light: true },
  { name: "Meadow", value: "#a9dd5e", light: false },
  { name: "Sandy trail", value: "#f1dba6", light: false },
  { name: "Gold feathers", value: "#ffcf45", light: false },
];

const OWN = [
  { name: "A forest trail, not a street", text: "No road, no trains, no city. A sandy trail through Feather Forest, with streams to cross and vines overhead." },
  { name: "She has wings", text: "Catch the wind and she lifts off and flies above the trail. No other running game has her wings." },
  { name: "It spells words", text: "Letters wait on the trail. Catching them in order spells a word from her story." },
  { name: "It follows her story", text: "The trail passes the places of her story in order, and each one is called out as she reaches it." },
  { name: "It is kind", text: "Three hearts, and the first three things in her way teach the moves and cost nothing." },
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
          Ms. Feather Pop runs the trail through Feather Forest, past the places of her story,
          catching feathers and spelling magic words on the way. It is as easy to pick up as the
          running games children already love, but it is her own game: a forest, not a street.
        </p>
        <div className="pitch-cta">
          <Link href="/run" className="run-btn is-go">
            <Play aria-hidden className="h-6 w-6 fill-current" /> Play the first slice
          </Link>
          <small>
            An early slice so you can feel it: one world and a stand-in character. Best on a
            phone.
          </small>
        </div>
      </header>

      <div className="pitch-shots">
        {/* eslint-disable @next/next/no-img-element */}
        <img src="/media/run/slice-hero.webp" alt="Ms. Feather Pop waiting on the forest trail, pink and lilac trees behind her" width={540} height={960} />
        <img src="/media/run/slice-webs.webp" alt="Running the trail towards a row of fallen logs and a stream" width={540} height={960} />
        <img src="/media/run/slice-arches.webp" alt="A place from her story is called out as she reaches it: Ms. Nelly's Reading Corner" width={540} height={960} />
        {/* eslint-enable @next/next/no-img-element */}
      </div>

      <section className="pitch-section">
        <h2>Her own game</h2>
        <p>
          You asked for it to be more different from the street-running games. It has left the
          street altogether:
        </p>
        <div className="pitch-grid">
          {OWN.map((o) => (
            <div key={o.name} className="pitch-card">
              <b>{o.name}</b>
              <span>{o.text}</span>
            </div>
          ))}
        </div>
      </section>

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
          The trail runs through the places of your story, in the order the Park Hunt stations
          tell it. In this slice each place is called out by name as she reaches it. The next
          step is to give each one its own stretch of forest, its own feather to earn and its
          own words to spell.
        </p>
        <ol className="pitch-list">
          {PLACES.map((place) => (
            <li key={place}>
              <span>
                <b>{place}</b>
              </span>
            </li>
          ))}
        </ol>
        <p>Between places, a short scene in your own voice could move the story on.</p>
        <p className="pitch-note">
          The story is yours: change the places, the order, the ending, anything.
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
          Letters appear on the trail. Catching them in order spells a word from the story: WIND,
          HOP, LEAF, NEST, BRAVE, GOLD. When the game joins the rest of the app, those words are
          planned to count towards eggs, levels and the leaderboards like every other word a
          child finds.
        </p>
      </section>

      <section className="pitch-section">
        <h2>The look</h2>
        <p>
          The forest follows the Feather Forest picture already in the app: giant trees with pink
          and lilac crowns, a sandy trail, glowing mushrooms, and gold feathers to catch.
        </p>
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
              <b>Your story, in your words.</b> Why is she running? What is waiting at the end of the trail?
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
