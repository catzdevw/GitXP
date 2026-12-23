import { levelProgress } from "@gitxp/domain";
import { useRef, useState } from "react";
import { badge, cast, image, logo } from "./art";
import { useGame } from "./game";
import { Icon } from "./Icon";
import { type Card, type Field, fields, num, projection } from "./model";

const options = Object.keys(fields) as Field[];
function ShareCard({ card }: { card: Card }) {
  const hasParty = card.equipment || card.classes;
  const height = 148 + (hasParty ? 132 : 0) + (card.badges ? 88 : 0);
  return (
    <svg
      className="shareGraphic"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 720 ${height}`}
      role="img"
      aria-label="GitXP public contribution card"
      fontFamily="Arial, sans-serif"
      fill="#171632"
      fontWeight="bold"
    >
      <rect
        x="2"
        y="2"
        width="716"
        height={height - 4}
        fill="#faf9f5"
        stroke="#171632"
        strokeWidth="4"
        rx="20"
      />
      <image href={logo} x="26" y="24" width="144" height="48" />
      <text x="690" y="55" fontSize="26" textAnchor="end">
        {card.identity ?? "Developer"}
      </text>
      <text x="30" y="115" fontSize="29">
        {card.xp
          ? `Level ${levelProgress(card.xp).level} · ${num(card.xp)} XP`
          : "Public contributions"}
      </text>
      {card.streak !== undefined && (
        <text x="688" y="115" fontSize="23" fill="#b63d08" textAnchor="end">
          {card.streak} day streak
        </text>
      )}
      {hasParty &&
        cast.map(({ id, i, name }) => {
          const x = 18 + i * 98,
            t = card.equipment?.[i];
          return (
            <g key={id}>
              <rect x={x} y="145" width="93" height="121" rx="12" fill={getTint(i)} />
              {typeof t === "number" ? (
                <image x={x} y="148" width="92" height="90" href={image(i, t)} />
              ) : (
                <text x={x + 46} y="198" textAnchor="middle" fontSize="14">
                  {name.split(" ")[1]}
                </text>
              )}
              <text x={x + 46} y="252" textAnchor="middle" fontSize="17">
                {card.classes ? `Lv. ${card.classes[i]}` : t === null ? "Hidden" : ""}
              </text>
            </g>
          );
        })}
      {card.badges && (
        <>
          <text x="28" y={height - 41} fontSize="21">
            {card.badges.length} badges
          </text>
          {card.badges.slice(0, 7).map((id, i) => (
            <image
              key={id}
              href={badge(id)}
              x={173 + i * 74}
              y={height - 84}
              width="68"
              height="68"
            />
          ))}
        </>
      )}
    </svg>
  );
}
function getTint(i: number) {
  return cast[i]?.tone;
}
async function download(source: SVGSVGElement) {
  const clone = source.cloneNode(true) as SVGSVGElement;
  for (const img of Array.from(clone.querySelectorAll("image"))) {
    const response = await fetch(img.href.baseVal, { mode: "same-origin" });
    if (!response.ok) throw Error("Artwork unavailable");
    const bytes = new Uint8Array(await response.arrayBuffer());
    img.setAttribute(
      "href",
      "data:image/svg+xml;base64," +
        btoa(Array.from(bytes, (n) => String.fromCharCode(n)).join("")),
    );
  }
  const link = document.createElement("a");
  link.download = "GitXP-Share-Card.svg";
  link.href = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function Review({ card, selection }: { card: Card; selection?: Field[] }) {
  const { patch, close } = useGame();
  const ref = useRef<HTMLDivElement>(null);
  const [error, set] = useState(false);
  return (
    <>
      <div ref={ref}>
        <ShareCard card={card} />
      </div>
      <p>
        Public contributions only. This preview stays in your tab. Downloads are independent copies.
      </p>
      {selection && (
        <button
          type="button"
          className="cta"
          onClick={() => {
            patch({ selection, shared: true });
            close();
          }}
        >
          Confirm public preview
        </button>
      )}
      <button
        type="button"
        className="subtle"
        onClick={() => {
          const svg = ref.current?.querySelector("svg");
          if (svg) download(svg).catch(() => set(true));
        }}
      >
        <Icon name="download" />
        Download SVG
      </button>
      {error && <p role="alert">Download unavailable. Please try again.</p>}
    </>
  );
}
export function Sharing() {
  const { session, player, go, show, patch, close } = useGame();
  const [draft, set] = useState(session.selection);
  const card = projection(player, draft);
  const active = session.shared && projection(player, session.selection);
  return (
    <section className="dCard panelP">
      <div className="headingP">
        <h2>Profile sharing</h2>
        <span className="pillP">
          <Icon name={active ? "globe" : "lock"} />
          {active ? "Public demo" : "Private"}
        </span>
      </div>
      <p>Choose what visitors can see. No data leaves this demo.</p>
      {active && (
        <div className="actionsP">
          <button
            type="button"
            className="outlineP"
            onClick={() => show("Visitor view", <Review card={active} />, "Public demo", true)}
          >
            Visitor view
          </button>
          <button
            type="button"
            className="outlineP danger"
            onClick={() =>
              show(
                "Unpublish card?",
                <button
                  type="button"
                  className="cta"
                  onClick={() => {
                    patch({ shared: false });
                    close();
                  }}
                >
                  Withdraw preview
                </button>,
              )
            }
          >
            Unpublish
          </button>
        </div>
      )}
      {projection(player, options) ? (
        <div className="sharingGrid">
          <div>
            <h3>Visible fields</h3>
            <div className="optionP">
              {options.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={draft.includes(k)}
                    onChange={(e) =>
                      set(e.target.checked ? [...draft, k] : draft.filter((v) => v !== k))
                    }
                  />
                  {fields[k]}
                </label>
              ))}
            </div>
            <button
              type="button"
              className="dLink"
              onClick={() => set(draft.length === options.length ? [] : options)}
            >
              {draft.length === options.length ? "Clear all" : "Select all"}
            </button>
          </div>
          <div className="previewP">
            <h3>Share card</h3>
            <div id="cardHere" aria-live="polite">
              {card ? <ShareCard card={card} /> : "Choose at least one field."}
            </div>
            <button
              type="button"
              className="cta"
              disabled={!card}
              onClick={() =>
                card &&
                show(
                  "Review visitor view",
                  <Review card={card} selection={draft} />,
                  "Public demo",
                  true,
                )
              }
            >
              <Icon name="eye" />
              Review visitor view
            </button>
          </div>
        </div>
      ) : (
        <div className="blankP">
          <img src={image(5)} alt="" />
          <h3>Sharing unavailable</h3>
          <p>No verified public activity or incomplete sync.</p>
          <button type="button" className="dLink" onClick={() => go("connection")}>
            Check connection <Icon name="right" />
          </button>
        </div>
      )}
      <div className="noteP">
        <Icon name="lock" />
        <span>
          <b>Public contributions only</b>Totals may differ from your dashboard. Repository names,
          dates and private activity stay hidden.
        </span>
      </div>
    </section>
  );
}
