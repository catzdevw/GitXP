import { skills, tiers } from "@gitxp/domain";
import type { CSSProperties } from "react";
import badges from "../../../assets/badges/manifest.json";
import manifest from "../../../assets/characters/manifest.json";
import { heroes } from "./catalog";
import { get } from "./model";

export { default as darkLogo } from "../../../assets/brand/logos/horizontal-on-dark.svg";
export { default as logo } from "../../../assets/brand/logos/horizontal-on-light.svg";

const urls = import.meta.glob<string>(
  [
    "../../../assets/characters/*/*.svg",
    "../../../assets/game-ui/*/*.svg",
    "../../../assets/badges/*/*.svg",
  ],
  { eager: true, query: "?url", import: "default" },
);
function url(path: string) {
  const source = urls[`../../../assets/${path}.svg`];
  if (!source) throw Error(`Unknown asset ${path}`);
  return source;
}
export const image = (i: number, tier = 0) =>
  url(`characters/${get(skills, i)[1]}/${get(tiers, tier)}`);
export const badge = (i: number) => url(`badges/${get(badges.badges, i).path.slice(0, -4)}`);
export const asset = (path: string) => url(`game-ui/${path}`);
export const cast = skills.map(([, id], i) => {
  const name = manifest.characters.find((c) => c.id === id)?.name ?? id;
  const h = get(heroes, i);
  const style = {
    "--c": h.ink,
    "--color": h.ink,
    "--tone": h.tone,
    "--spot": h.spot,
    "--wash": h.wash,
  } as CSSProperties;
  return { ...h, id, name, i, style };
});
export const lineup = [6, 3, 1, 0, 2, 4, 5];
