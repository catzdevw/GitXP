import { tiers } from "@gitxp/domain";
import { useEffect, useRef } from "react";
import { type Action, bind, durations, frame } from "../../../assets/motion/motion.mjs";
import rig from "../../../assets/motion/rig.json";
import { cast } from "./art";
import { get } from "./model";

const raw = import.meta.glob<string>("../../../assets/characters/*/*.svg", {
  query: "?raw",
  eager: true,
  import: "default",
});
export default function Motion({
  i,
  t,
  action,
  paused,
  collect = false,
  celebrate = false,
}: {
  i: number;
  t: number;
  action: Action;
  paused: boolean;
  collect?: boolean;
  celebrate?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const { id } = get(cast, i);
    const poses = tiers.map((tier) => {
      const path = `${id}/${tier}.svg` as keyof typeof rig;
      const source = raw[`../../../assets/characters/${path}`];
      if (!source) throw Error("Missing portrait");
      return bind(source.replaceAll("\r\n", "\n"), rig[path]);
    });
    const roster = { [id]: poses };
    let request = 0,
      last = -100;
    // A settlement can cross a level and unlock a form at the same time.
    const sequence: Action[] = [];
    if (collect && action !== "xp") sequence.push("xp");
    if (celebrate && action === "evolve") sequence.push("level");
    sequence.push(action);
    const start = performance.now();
    function draw(now: number) {
      if (!node) return;
      if (!paused) request = requestAnimationFrame(draw);
      if ((document.hidden && !paused) || now - last < 40) return;
      last = now;
      let seconds = paused ? durations[action] * 0.5 : (now - start) / 1000;
      let mode: Action = "idle";
      for (const step of sequence) {
        if (seconds < durations[step]) {
          mode = step;
          break;
        }
        seconds -= durations[step];
      }
      if (mode === "idle") seconds %= durations.idle;
      const tier = action === "evolve" && mode !== "idle" ? t - 1 : t;
      // Only local build-time SVG layers are passed to the renderer.
      const svg = frame(roster, id, tier, mode, seconds, "portrait");
      node.replaceChildren(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement);
    }
    draw(start);
    return () => cancelAnimationFrame(request);
  }, [i, t, action, paused, collect, celebrate]);
  return <div id="liveArt" ref={host} />;
}
