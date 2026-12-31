import {
  animate,
  stagger,
  splitText,
  createScope,
  type Scope,
  utils,
  createTimer,
  type Timer,
} from "animejs";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./study.scss";

function App() {
  const root = useRef(null);
  const scope = useRef<Scope>(null);
  const timer = useRef<Timer>(null);

  const updates = useRef(0);

  useEffect(() => {
    const [$updates] = utils.$(".updates");
    const [$time] = utils.$(".time");
    const [$rate] = utils.$(".range.rate");
    const [$fps] = utils.$(".fps");
    const [$spd] = utils.$(".speed");
    const [$speed] = utils.$(".range.speed");
    const { chars } = splitText("h2", { words: false, chars: true });
    scope.current = createScope({ root }).add((self) => {
      // Every Anime.js instance declared here is now scoped to <div ref={root}>

      animate(chars, {
        // Property keyframes
        y: [
          { to: "-2.75rem", ease: "outExpo", duration: 600 },
          { to: 0, ease: "outBounce", duration: 800, delay: 100 },
        ],
        // Property specific parameters
        rotate: {
          from: "-1turn",
          delay: 0,
        },
        delay: stagger(50),
        ease: "inOutCirc",
        loopDelay: 1000,
        loop: true,
      });

      animate(".square", {
        keyframes: [
          { y: "-2.5rem", ease: "out", duration: 400 },
          { x: "17rem", scale: 0.5, duration: 800 },
          { y: "2.5rem" }, // The duration here is 3000 / 5 = 600ms
          { x: 0, scale: 1, duration: 800 },
          { y: 0, ease: "in", duration: 400 },
        ],
        rotate: { to: 360, ease: "linear" },
        duration: 3000,
        ease: "inOut", // ease applied between each keyframes if no ease defined
        playbackEase: "ouIn(5)", // ease applied accross all keyframes
        loop: true,
      });

      animate(["feTurbulence", "feDisplacementMap"], {
        baseFrequency: 0.05,
        scale: 15,
        alternate: true,
        loop: true,
      });

      animate("polygon", {
        points: "64 68.64 8.574 100 63.446 67.68 64 4 64.554 67.68 119.426 100",
        alternate: true,
        loop: true,
      });

      timer.current = createTimer({
        loop: true,
        duration: 1000,
        onUpdate: (self) => {
          $updates.innerHTML = ++updates.current;
          $time.innerHTML = self.currentTime;
        },
      });
      const updateFps = () => {
        const { value } = $rate;
        $fps.innerHTML = value;
        timer.fps = value;
      };

      const updateSpeed = () => {
        const { value } = $speed;
        $spd.innerHTML = value;
        timer.speed = value;
      };

      $rate.addEventListener("input", updateFps);
      $speed.addEventListener("input", updateSpeed);

      console.log(timer.current);
    });

    // Properly cleanup all Anime.js instances declared inside the scope
    return () => scope.current.revert();
  }, []);

  return (
    <div ref={root} id="animation">
      <div className="medium row">
        <div className="square"></div>
      </div>
      <div className="large grid centered square-grid">
        <h2 className="text-xl">HELLO WORLD</h2>
      </div>
      <div className="large centered row">
        <svg width="128" height="128" viewBox="0 0 128 128">
          <filter id="displacementFilter">
            <feTurbulence
              type="turbulence"
              numOctaves="2"
              baseFrequency="0"
              result="turbulence"
            />
            <feDisplacementMap
              in2="turbulence"
              in="SourceGraphic"
              scale="1"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <polygon
            points="64 128 8.574 96 8.574 32 64 0 119.426 32 119.426 96"
            fill="currentColor"
          />
        </svg>
      </div>
      <div className="large row">
        <div className="col">
          <pre className="large log row">
            <span className="label">updates</span>
            <span className="updates value">0</span>
          </pre>
        </div>
        <div className="col">
          <pre className="large log row">
            <span className="label">current time</span>
            <span className="time value lcd">0</span>
          </pre>
        </div>
      </div>
      <div className="medium row">
        <fieldset className="controls">
          <div className="col">
            <pre className="large log row">
              <span className="label">fps</span>
              <span className="fps value">60</span>
            </pre>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            value={60}
            step={1}
            className="range rate"
          />
        </fieldset>
      </div>
      <div className="medium row">
        <fieldset className="controls">
          <div className="col">
            <pre className="large log row">
              <span className="label">speed</span>
              <span className="speed value">2.0</span>
            </pre>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            value={2}
            step={0.1}
            className="range speed"
          />
        </fieldset>
      </div>
    </div>
  );
}

createRoot(document.getElementById("app")!).render(
  <>
    <App />
  </>,
);
