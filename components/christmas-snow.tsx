"use client";

import { useState } from "react";

const flakes = Array.from({ length: 28 }, (_, index) => ({
  id: index,
  left: (index * 37 + 11) % 100,
  delay: -((index * 7) % 19),
  duration: 14 + ((index * 5) % 13),
  size: 9 + ((index * 11) % 13),
  opacity: 0.28 + ((index * 7) % 6) / 10
}));

export default function ChristmasSnow() {
  const [paused, setPaused] = useState(false);

  return (
    <>
      <div className="christmas-ribbon" role="note">
        <span aria-hidden="true">✦</span>
        <span>CHESS LEGENDS WINTER SEASON</span>
        <span aria-hidden="true">✦</span>
        <span className="christmas-ribbon-message">Wishing our players a joyful Christmas</span>
      </div>
      <div className={`christmas-snow-layer${paused ? " is-paused" : ""}`} aria-hidden="true">
        {flakes.map((flake) => (
          <span
            className="christmas-flake"
            key={flake.id}
            style={{
              left: `${flake.left}%`,
              animationDelay: `${flake.delay}s`,
              animationDuration: `${flake.duration}s`,
              fontSize: `${flake.size}px`,
              opacity: flake.opacity
            }}
          >
            ❄
          </span>
        ))}
      </div>
      <button
        className="christmas-snow-toggle"
        type="button"
        onClick={() => setPaused((value) => !value)}
        aria-pressed={paused}
        aria-label={paused ? "Turn snowfall on" : "Pause snowfall"}
        title={paused ? "Turn snowfall on" : "Pause snowfall"}
      >
        <span aria-hidden="true">❄</span> {paused ? "Snow off" : "Snow on"}
      </button>
    </>
  );
}
