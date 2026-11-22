import { useState } from "react";
import Menu from "./components/Menu.jsx";

const ITEMS = [
  { id: "quest", label: "Current Quest", hint: "Track the lost lighthouse" },
  { id: "map", label: "World Map", hint: "Explore the Ember Islands" },
  { id: "inventory", label: "Inventory", hint: "12 items · 340 coins" },
  { id: "settings", label: "Game Settings", hint: "Audio, controls and display" },
];

export default function App() {
  const [selected, setSelected] = useState(ITEMS[0]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="game-brand">
          <span className="game-brand-mark" aria-hidden="true">◆</span>
          <div>
            <span className="game-brand-kicker">Chapter II</span>
            <h1>The Ember Islands</h1>
          </div>
        </div>
        <div className="game-status" aria-label="Player status">
          <span className="coin">◉</span>
          <strong>340</strong>
          <span className="status-divider" />
          <span className="level">LV. 7</span>
        </div>
        <Menu label="Game Menu" items={ITEMS} onSelect={setSelected} />
      </header>
      <main className="game-stage">
        <div className="stage-sun" aria-hidden="true" />
        <div className="stage-vignette" aria-hidden="true" />
        <section className="quest-card" aria-live="polite">
          <span className="quest-card-kicker">Active journal</span>
          <h2>{selected.label}</h2>
          <p>{selected.hint}</p>
          <button type="button" className="quest-button">
            <span>Continue</span>
            <span aria-hidden="true">›</span>
          </button>
        </section>
      </main>
    </div>
  );
}
