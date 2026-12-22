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
}: {
  i: number;
  t: number;
  action: Action;
  paused: boolean;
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
    const start = performance.now();
    function draw(now: number) {
      if (!node) return;
      if (!paused) request = requestAnimationFrame(draw);
      if ((document.hidden && !paused) || now - last < 40) return;
      last = now;
      const time = paused ? durations[action] * 0.5 : (now - start) / 1000;
      const mode = time >= durations[action] ? "idle" : action;
      const seconds =
        mode === "idle"
          ? Math.max(0, time - (action === "idle" ? 0 : durations[action])) % 4
          : time;
      // Only local build-time SVG layers are passed to the renderer.
      const svg = frame(roster, id, mode === "evolve" ? t - 1 : t, mode, seconds, "portrait");
      node.replaceChildren(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement);
    }
    draw(start);
    return () => cancelAnimationFrame(request);
  }, [i, t, action, paused]);
  return <div id="liveArt" ref={host} />;
}
