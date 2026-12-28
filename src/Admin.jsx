import { useState } from "react";
import { parse } from "./logik.js";

const lies = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const von64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0)));
const neueId = () => "t" + Math.random().toString(36).slice(2, 8);

export default function Admin({ daten, plan, speichern }) {
  const [repo, setRepo] = useState(lies("bpt-repo") || "cedi138/BPT2026");
  const [token, setToken] = useState(lies("bpt-token"));
  const [meldung, setMeldung] = useState("");

  const aendern = fn => { const d = structuredClone(daten); fn(d); speichern(d); };

  async function veroeffentlichen() {
    setMeldung("Wird veröffentlicht …");
    try {
      localStorage.setItem("bpt-repo", repo);
      localStorage.setItem("bpt-token", token);
      const url = `https://api.github.com/repos/${repo}/contents/public/turnier.json`;
      const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" };
      const alt = await fetch(url, { headers, cache: "no-store" });
      if (!alt.ok) throw new Error(`Lesen fehlgeschlagen (${alt.status}). Token und Repository prüfen.`);
      const datei = await alt.json();
      if (JSON.parse(von64(datei.content)).stand > daten.stand && !confirm("Online liegt ein neuerer Stand von einem anderen Gerät. Überschreiben?")) return setMeldung("Abgebrochen.");
      const neu = { ...daten, stand: Date.now() };
      const res = await fetch(url, { method: "PUT", headers, body: JSON.stringify({ message: "Turnierstand aktualisiert", sha: datei.sha, content: b64(JSON.stringify(neu, null, 1)) }) });
      if (!res.ok) throw new Error(`Schreiben fehlgeschlagen (${res.status}). Braucht das Token „Contents: Read and write“?`);
      speichern(neu);
      setMeldung("Veröffentlicht. In etwa 1–2 Minuten für alle sichtbar.");
    } catch (e) { setMeldung(e.message); }
  }

  function eintragen(s, text) {
    if (!text.trim()) return aendern(d => delete d.ergebnisse[s.id]);
    const r = parse(text);
    if (!r) return setMeldung(`„${text}“ ist ungültig. Format: 6:4`);
    if (!s.gruppe && r.a === r.b) return setMeldung("In der K.O.-Phase gibt es kein Unentschieden (Golden Cup).");
    setMeldung("");
    aendern(d => (d.ergebnisse[s.id] = { score: `${r.a}:${r.b}`, teams: [s.a, s.b] }));
  }

  function exportieren() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...daten, stand: Date.now() }, null, 1)], { type: "application/json" }));
    a.download = "turnier.json";
    a.click();
  }

  const feld = (label, key, type = "number") => (
    <label>{label}
      <input type={type} min="0" value={daten[key]} onChange={e => aendern(d => (d[key] = type === "number" ? Number(e.target.value) : e.target.value))} />
    </label>
  );

  return (
    <div className="admin">
      <h1>Admin</h1>
      <section>
        <h2>Veröffentlichen</h2>
        <p>Änderungen sind zuerst nur auf diesem Gerät gespeichert.</p>
        <label>Repository<input value={repo} onChange={e => setRepo(e.target.value)} /></label>
        <label>GitHub-Token<input type="password" value={token} onChange={e => setToken(e.target.value)} /></label>
        <button onClick={veroeffentlichen} disabled={!token}>Für alle veröffentlichen</button>
        <button onClick={exportieren}>Als Datei sichern</button>
        <button onClick={() => confirm("Lokale, nicht veröffentlichte Änderungen verwerfen?") && speichern(null)}>Änderungen verwerfen</button>
        <p role="status"><strong>{meldung}</strong></p>
      </section>

      <section>
        <h2>Ergebnisse</h2>
        {plan.spiele.map(s => (
          <label key={s.id + s.a + s.b + (s.res ? `${s.res.a}:${s.res.b}` : "")}>
            {s.zeit} · Tisch {s.tisch} · {s.gruppe ? `Gruppe ${s.gruppe}` : s.name}: {plan.teams[s.a]?.name ?? s.textA} vs {plan.teams[s.b]?.name ?? s.textB}
            <input placeholder="6:4" disabled={!s.a || !s.b} defaultValue={s.res ? `${s.res.a}:${s.res.b}` : ""}
              onBlur={e => e.target.value !== (s.res ? `${s.res.a}:${s.res.b}` : "") && eintragen(s, e.target.value)}
              onKeyDown={e => e.key === "Enter" && e.target.blur()} />
          </label>
        ))}
        <button onClick={() => confirm("Wirklich alle Ergebnisse löschen?") && aendern(d => (d.ergebnisse = {}))}>Alle Ergebnisse löschen</button>
      </section>

      <section>
        <h2>Turnier</h2>
        {feld("Titel", "titel", "text")}
        {feld("Tische", "tische")}
        {feld("Start", "start", "time")}
        {feld("Minuten je Spielblock", "dauer")}
        {feld("Extra-Pause vor K.O. (Minuten)", "pause")}
        {feld("Feste Uhrzeiten (leer = automatisch)", "zeiten", "text")}
        {feld("Teams in der K.O.-Phase", "qualifikanten")}
        <label>Platzierungsspiele
          <select value={daten.platzierung} onChange={e => aendern(d => (d.platzierung = e.target.value))}>
            <option value="kurz">Kurz (ein Spiel je Platzpaar)</option>
            <option value="alle">Alle Plätze ausspielen</option>
            <option value="keine">Nur Finale und Platz 3</option>
          </select>
        </label>
      </section>

      <section>
        <h2>Gruppen und Teams</h2>
        {daten.gruppen.map((g, gi) => (
          <fieldset key={gi}>
            <legend>Gruppe {g.name}</legend>
            {g.teams.map((t, ti) => (
              <div className="zeile" key={t.id}>
                <input aria-label="Teamname" value={t.name} onChange={e => aendern(d => (d.gruppen[gi].teams[ti].name = e.target.value))} />
                <input aria-label="Spieler, mit Komma getrennt" defaultValue={t.members.join(", ")}
                  onBlur={e => aendern(d => (d.gruppen[gi].teams[ti].members = e.target.value.split(",").map(x => x.trim()).filter(Boolean)))} />
                <button onClick={() => confirm(`Team ${t.name} entfernen?`) && aendern(d => d.gruppen[gi].teams.splice(ti, 1))}>Entfernen</button>
              </div>
            ))}
            <button onClick={() => aendern(d => d.gruppen[gi].teams.push({ id: neueId(), name: "Neues Team", members: [] }))}>Team hinzufügen</button>
            <button onClick={() => confirm(`Gruppe ${g.name} entfernen?`) && aendern(d => d.gruppen.splice(gi, 1))}>Gruppe entfernen</button>
          </fieldset>
        ))}
        <button onClick={() => aendern(d => {
          const frei = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find(b => !d.gruppen.some(g => g.name === b));
          d.gruppen.push({ name: frei, teams: [] });
        })}>Gruppe hinzufügen</button>
      </section>
    </div>
  );
}
