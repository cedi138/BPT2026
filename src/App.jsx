import { useEffect, useMemo, useState } from "react";
import { berechne } from "./logik.js";
import Admin from "./Admin.jsx";
import regeln from "./regeln.html?raw";

const SEITEN = [["", "Startseite"], ["regeln", "Regeln"], ["teams", "Teams"], ["spielplan", "Spielplan"], ["tabellen", "Tabelle"], ["admin", "Admin"]];
const ENTWURF = "bpt-entwurf";

function lies() {
  try { return JSON.parse(localStorage.getItem(ENTWURF)); } catch { return null; }
}

export default function App() {
  const [seite, setSeite] = useState(location.hash.slice(2));
  const [online, setOnline] = useState(null);
  const [entwurf, setEntwurf] = useState(lies);
  const [fehler, setFehler] = useState("");

  useEffect(() => {
    const h = () => setSeite(location.hash.slice(2));
    addEventListener("hashchange", h);
    const laden = () => fetch(`turnier.json?v=${Date.now()}`, { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setOnline(d); setFehler(""); })
      .catch(() => setFehler("Daten konnten nicht geladen werden. Neuer Versuch in 30 Sekunden."));
    laden();
    const t = setInterval(laden, 30000);
    return () => { removeEventListener("hashchange", h); clearInterval(t); };
  }, []);

  // Entwurf gilt nur auf dem Admin-Gerät, bis er veraltet ist
  const daten = entwurf && (!online || entwurf.stand >= online.stand) ? entwurf : online;
  const plan = useMemo(() => daten && berechne(daten), [daten]);

  const speichern = d => {
    setEntwurf(d);
    try { d ? localStorage.setItem(ENTWURF, JSON.stringify(d)) : localStorage.removeItem(ENTWURF); }
    catch { alert("Speichern im Browser nicht möglich."); }
  };

  const Seite = { regeln: Regeln, teams: Teams, spielplan: Spielplan, tabellen: Tabellen, admin: Admin }[seite] || Start;

  return (
    <>
      <div className="sidebar">
        {SEITEN.filter(([p]) => p !== "admin" || localStorage.getItem("bpt-token")).map(([p, n]) => <a key={p} href={`#/${p}`} className={seite === p ? "active" : ""}>{n}</a>)}
      </div>
      <div className="content">
        {Seite === Regeln ? <Regeln /> : daten ? <Seite daten={daten} plan={plan} speichern={speichern} /> : <p>{fehler || "Lade …"}</p>}
      </div>
    </>
  );
}

const name = (plan, s, x) => plan.teams[s[x]]?.name ?? s[x === "a" ? "textA" : "textB"];

function Start({ daten, plan }) {
  const [bild, setBild] = useState(false);
  const offen = plan.spiele.find(s => !s.res);
  const naechste = plan.spiele.filter(s => offen && s.slot === offen.slot);
  const gespielt = plan.spiele.filter(s => s.res);
  const letzte = gespielt.filter(s => s.slot === gespielt.at(-1)?.slot);
  const tische = Array.from({ length: plan.tische }, (_, i) => i + 1);
  return (
    <>
      <h1>{daten.titel}</h1>
      <div className="match-area">
        <div id="upcoming-matches">
          <h2 className="block-title">Nächsten Spiele</h2>
          <div className="upcoming-grid" style={{ gridTemplateColumns: `repeat(${plan.tische + 1}, minmax(0, 1fr))` }}>
            <div className="grid-header">Uhrzeit</div>
            {tische.map(t => <div key={t} className="grid-header">Tisch {t}</div>)}
            {!offen ? <div className="grid-item" style={{ gridColumn: "1 / -1" }}>Alle Spiele sind gespielt 🎉</div> : (
              <>
                <div className="grid-item"><strong>{offen.zeit}</strong></div>
                {tische.map(t => {
                  const s = naechste.find(s => s.tisch === t);
                  return <div key={t} className="grid-item">{s ? <strong>{name(plan, s, "a")} vs {name(plan, s, "b")}</strong> : "-"}</div>;
                })}
              </>
            )}
          </div>
        </div>
        <div id="latest-results">
          <h2 className="block-title">Letzten Ergebnisse</h2>
          <div className="result-list">
            {!letzte.length && <div className="last-result-item">Noch keine Spiele gespielt.</div>}
            {letzte.map(s => (
              <div key={s.id} className="last-result-item">
                <div className="teams">{name(plan, s, "a")} vs {name(plan, s, "b")}</div>
                <div className="ergebnis">{s.res.a}:{s.res.b}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="start-page-layout">
        <section id="info-block" className="start-block">
          <h2 className="block-title">Infos</h2>
          <ul className="info-list">
            <li>📍 Treffpunkt: Ehemaliger Kuhstall links an der Scheune ➜</li>
            <li>🕖 Treffen: 18:30 Uhr</li>
            <li>📜 Regeln unter Regeln</li>
            <li>🎯 Ziel: Spaß haben 🙂</li>
          </ul>
        </section>
        <section id="picture" className="start-block">
          <h2 className="block-title">Treffpunkt 📍</h2>
          <div className="image-container"><img src="bilder/meetingPoint3D.png" alt="Treffpunkt" onClick={() => setBild(true)} /></div>
        </section>
      </div>
      {bild && (
        <div id="image-modal" style={{ display: "flex" }} onClick={() => setBild(false)}>
          <span id="close-modal">&times;</span>
          <img src="bilder/meetingPoint3D.png" alt="Treffpunkt" />
        </div>
      )}
    </>
  );
}

function Regeln() {
  return <div dangerouslySetInnerHTML={{ __html: regeln }} />;
}

function Teams({ daten, plan }) {
  return (
    <>
      <h1>Teams</h1>
      {daten.gruppen.map(g => (
        <div key={g.name}>
          <h2>Gruppe {g.name}</h2>
          <div className="teams-container">
            {g.teams.map(t => (
              <div key={t.id} className="team-block" style={{ backgroundColor: plan.teams[t.id].farbe, color: "#000" }}>
                <h3>{t.name}</h3>
                <ul>{t.members.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function Spielplan({ plan }) {
  const [markiert, setMarkiert] = useState([]);
  const jetzt = new Date(), minuten = jetzt.getHours() * 60 + jetzt.getMinutes();
  const zelle = (s, x) => {
    const id = s[x], an = id && markiert.includes(id);
    return (
      <td className="team" style={an ? { backgroundColor: plan.teams[id].farbe, color: "#000" } : null}
        onClick={() => id && setMarkiert(an ? markiert.filter(m => m !== id) : [...markiert, id])}>
        {name(plan, s, x)}
      </td>
    );
  };
  const zeilen = [];
  plan.spiele.forEach((s, i) => {
    const vor = plan.spiele[i - 1];
    if (vor && vor.slot !== s.slot) zeilen.push(<tr key={"l" + i}><td colSpan="6">&nbsp;</td></tr>);
    if (!s.gruppe && (!vor || vor.gruppe)) zeilen.push(<tr key="ko" className="gruppe-header"><td colSpan="6">K.O.-Spiele</td></tr>);
    const live = minuten >= s.minuten && minuten < (plan.spiele.find(n => n.slot > s.slot)?.minuten ?? s.minuten + 15);
    zeilen.push(
      <tr key={s.id}>
        <td>{s.zeit}</td><td>{s.gruppe ? "GP" : s.name}</td><td>{s.tisch}</td>
        {zelle(s, "a")}{zelle(s, "b")}
        <td className={live ? "status-live" : s.res ? "status-played" : ""}>{s.res ? `${s.res.a} : ${s.res.b}` : "- : -"}</td>
      </tr>
    );
  });
  return (
    <>
      <h1>Spielplan</h1>
      <div className="scroll">
        <table className="spielplan">
          <thead><tr>{["Uhrzeit", "Spiel", "Tisch", "Tor", "Wand", "Ergebnis"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{zeilen}</tbody>
        </table>
      </div>
    </>
  );
}

function Tabellen({ plan }) {
  return (
    <>
      <h1>Aktuelle Tabellen</h1>
      {plan.tabellen.map(g => (
        <div key={g.name} className="scroll">
          <h2>Gruppe {g.name}</h2>
          <table>
            <thead><tr>{["Platz", "Team", "Spiele", "Punkte", "Becher", "Diff"].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {g.zeilen.map((z, i) => (
                <tr key={z.id}><td>{i + 1}</td><td>{plan.teams[z.id].name}</td><td>{z.spiele}</td><td>{z.punkte}</td><td>{z.plus} : {z.minus}</td><td>{z.plus - z.minus}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
