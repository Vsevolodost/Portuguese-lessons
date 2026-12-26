import { useState } from "react";
import { Link } from "react-router-dom";
import { Listen, PageHeading } from "./components";
import { byId } from "./data";
import map from "./data/brazil.json";
export function Brazil() {
  const [city, set] = useState(map.cities[0]),
    [zoom, scale] = useState(1);
  const [pt, ru] = byId(city.id)!.legacy!.examples[0];
  return (
    <>
      <PageHeading
        title="Моя Бразилия"
        description="Выбери город на карте и услышь, как звучит португальский в разных уголках страны."
      />
      <div className="geo">
        <section>
          <div className="geo-tools">
            <select
              value={city.id}
              aria-label="Город"
              onChange={(e) =>
                set(map.cities.find((c) => c.id === e.target.value)!)
              }
            >
              {map.cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              aria-label="Уменьшить"
              disabled={zoom === 1}
              onClick={() => scale(zoom - 0.5)}
            >
              −
            </button>
            <button aria-label="Сбросить масштаб" onClick={() => scale(1)}>
              {zoom * 100}%
            </button>
            <button
              aria-label="Увеличить"
              disabled={zoom === 3}
              onClick={() => scale(zoom + 0.5)}
            >
              +
            </button>
          </div>
          <div className="geo-scroll">
            <div className="geo-map" style={{ width: zoom * 100 + "%" }}>
              <svg viewBox="0 0 600 600" aria-hidden="true">
                <path d={map.path} fill="var(--soft)" stroke="var(--accent)" />
                {map.cities.map((c) => (
                  <g key={c.id} stroke="var(--ink)">
                    <line
                      x1={c.anchor[0]}
                      y1={c.anchor[1]}
                      x2={c.point[0]}
                      y2={c.point[1]}
                    />
                    <circle
                      cx={c.anchor[0]}
                      cy={c.anchor[1]}
                      r={4}
                      fill="var(--ink)"
                    />
                  </g>
                ))}
              </svg>
              {map.cities.map((c) => (
                <button
                  key={c.id}
                  aria-pressed={city === c}
                  aria-label={c.name}
                  onClick={() => set(c)}
                  style={{
                    left: c.point[0] / 6 + "%",
                    top: c.point[1] / 6 + "%",
                  }}
                >
                  {c.code}
                </button>
              ))}
            </div>
          </div>
        </section>
        <article aria-live="polite">
          <h2>
            {city.name} · <span lang="pt-BR">{city.pt}</span>
          </h2>
          <img src={"/assets/lessons/" + city.id + ".webp"} alt="" />
          <p>{city.note}</p>
          <strong lang="pt-BR">{pt}</strong> <Listen key={pt} text={pt} small />
          <p>{ru}</p>
          <Link className="button" to={"/lesson/" + city.id}>
            К уроку →
          </Link>{" "}
          <Link className="text-link" to={"/speak/" + city.id}>
            Ответить вслух
          </Link>
        </article>
      </div>
    </>
  );
}
