export const FARBEN = ["#FFCDD2","#8B4513","#E1BEE7","#FFD700","#C8E6C9","#F8BBD0","#FAF0BE","#B2DFDB","#C5CAE9","#DCEDC8","#F0F4C3","#FFE0B2","#B3E5FC","#D7CCC8","#CFD8DC","#E6EE9C"];

export function parse(s) {
  const m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(s || "");
  return m ? { a: +m[1], b: +m[2] } : null;
}

// Ergebnis zählt nur, wenn es zur aktuellen Paarung gehört
function ergebnis(d, id, a, b) {
  const e = d.ergebnisse[id];
  return e && a && b && e.teams[0] === a && e.teams[1] === b ? parse(e.score) : null;
}

// Jeder gegen jeden (Kreisverfahren), auch bei ungerader Teamzahl
function runden(ids) {
  const l = [...ids];
  if (l.length % 2) l.push(null);
  return Array.from({ length: Math.max(l.length - 1, 0) }, () => {
    const paare = [];
    for (let i = 0; i < l.length / 2; i++) {
      const p = [l[i], l[l.length - 1 - i]];
      if (p[0] && p[1]) paare.push(p);
    }
    l.splice(1, 0, l.pop());
    return paare;
  });
}

const vergleich = (x, y) => y.punkte - x.punkte || y.plus - y.minus - (x.plus - x.minus) || y.plus - x.plus;

function tabelle(d, gruppe, spiele) {
  const t = Object.fromEntries(gruppe.teams.map(x => [x.id, { id: x.id, spiele: 0, punkte: 0, plus: 0, minus: 0 }]));
  for (const s of spiele.filter(s => s.gruppe === gruppe.name && s.res)) {
    const { a, b } = s.res;
    [[t[s.a], a, b], [t[s.b], b, a]].forEach(([z, f, g]) => {
      z.spiele++; z.plus += f; z.minus += g;
      z.punkte += f > g ? 3 : f === g ? 1 : 0;
    });
  }
  return Object.values(t).sort(vergleich);
}

// Setzliste: 1 gegen letzten, 1 und 2 treffen erst im Finale aufeinander
function setzliste(n) {
  let l = [1];
  while (l.length < n) l = l.flatMap(x => [x, 2 * l.length + 1 - x]);
  return l;
}

export function berechne(d) {
  const tische = Math.max(1, d.tische);
  const spiele = [];
  const slots = [];
  const planen = (s, ab) => {
    let i = ab;
    while (slots[i] && (slots[i].length >= tische || slots[i].some(x => [x.a, x.b].some(t => t && (t === s.a || t === s.b))))) i++;
    (slots[i] ||= []).push(s);
    s.slot = i; s.tisch = slots[i].length;
    spiele.push(s);
  };

  // Gruppenphase
  const jeGruppe = d.gruppen.map(g => runden(g.teams.map(t => t.id)));
  for (let r = 0; r < Math.max(0, ...jeGruppe.map(x => x.length)); r++)
    d.gruppen.forEach((g, i) => (jeGruppe[i][r] || []).forEach(([a, b]) => {
      const id = `G-${a}-${b}`;
      // ältere Ergebnisse können mit vertauschten Seiten gespeichert sein
      if (d.ergebnisse[`G-${b}-${a}`]) [a, b] = [b, a];
      const key = `G-${a}-${b}`;
      planen({ id: d.ergebnisse[key] ? key : id, gruppe: g.name, a, b, res: ergebnis(d, key, a, b) }, 0);
    }));

  const tabellen = d.gruppen.map(g => ({ name: g.name, zeilen: tabelle(d, g, spiele) }));
  const fertig = spiele.length > 0 && spiele.every(s => s.res);

  // Gesamtrangliste: erst Gruppenplatz, dann Punkte, Differenz, Becher
  const rang = [];
  for (let p = 0; p < Math.max(0, ...tabellen.map(t => t.zeilen.length)); p++)
    rang.push(...tabellen.map(t => t.zeilen[p]).filter(Boolean).sort(vergleich));

  const anzahl = rang.length;
  const k = Math.min(Math.max(d.qualifikanten, 2), anzahl);
  const setz = (von, bis) => Array.from({ length: bis - von }, (_, i) => ({ team: fertig ? rang[von + i].id : null, text: `Platz ${von + i + 1} gesamt` }));
  const ko = [];
  let nr = 0;

  const spiel = (x, y, runde, name, platz) => {
    const id = `KO-${++nr}`;
    const res = ergebnis(d, id, x.team, y.team);
    const s = { id, gruppe: "", name, runde, platz, a: x.team, b: y.team, textA: x.text, textB: y.text, res };
    ko.push(s);
    const sieger = res && (res.a > res.b ? x : y), verlierer = res && (res.a > res.b ? y : x);
    return [
      { team: sieger?.team ?? null, text: `Sieger ${name}` },
      { team: verlierer?.team ?? null, text: `Verlierer ${name}`, becher: res ? Math.min(res.a, res.b) : 0 },
    ];
  };

  // spielt die Plätze ab "platz" unter den Teilnehmern aus (null = Freilos)
  const baum = (teams, platz, runde) => {
    if (teams.filter(Boolean).length < 2) return;
    const n = teams.length, sieger = [], verlierer = [];
    for (let i = 0; i < n; i += 2) {
      const [x, y] = [teams[i], teams[i + 1]];
      if (!x || !y) { sieger.push(x || y); verlierer.push(null); continue; }
      const name = n === 2 ? (platz === 1 ? "Finale" : `SP${platz}`)
        : platz === 1 ? `${{ 4: "HF", 8: "VF", 16: "AF" }[n] || "R"}${i / 2 + 1}` : `P${platz}-${runde}.${i / 2 + 1}`;
      const [s, v] = spiel(x, y, runde, name, platz);
      sieger.push(s); verlierer.push(v);
    }
    if (n === 2) return;
    baum(sieger, platz, runde + 1);
    const echte = verlierer.filter(Boolean);
    const abPlatz = platz + sieger.filter(Boolean).length;
    if (d.platzierung === "kurz" && echte.length > 2) paarweise([...echte].sort((a, b) => b.becher - a.becher), abPlatz, runde + 1);
    else if (d.platzierung !== "keine" || echte.length === 2 && abPlatz === 3) baum(verlierer, abPlatz, runde + 1);
  };
  const paarweise = (teams, platz, runde) => {
    for (let i = 0; i + 1 < teams.length; i += 2) spiel(teams[i], teams[i + 1], runde, `SP${platz + i}`, platz + i);
  };

  // tauscht in der ersten K.O.-Runde Gegner, die aus derselben Gruppe kommen
  const gruppeVon = Object.fromEntries(d.gruppen.flatMap(g => g.teams.map(t => [t.id, g.name])));
  const gleich = (x, y) => x?.team && y?.team && gruppeVon[x.team] === gruppeVon[y.team];
  const trennen = liste => {
    const l = [...liste];
    for (let i = 0; i + 1 < l.length; i += 2) {
      if (!gleich(l[i], l[i + 1])) continue;
      // zuerst mit Paarungen ähnlicher Setzung tauschen, bevorzugt den schwächeren Gegner
      const andere = l.map((_, j) => j).filter(j => (j ^ i) > 1 && l[j] && l[j ^ 1])
        .sort((a, b) => (b % 2) - (a % 2) || Math.abs(a - i) - Math.abs(b - i));
      const j = andere.find(j => !gleich(l[i], l[j]) && !gleich(l[j ^ 1], l[i + 1]));
      if (j !== undefined) [l[i + 1], l[j]] = [l[j], l[i + 1]];
    }
    return l;
  };

  if (k >= 2) {
    let groesse = 2;
    while (groesse < k) groesse *= 2;
    const q = setz(0, k);
    baum(trennen(setzliste(groesse).map(s => q[s - 1] || null)), 1, 1);
    const rest = setz(k, anzahl);
    if (d.platzierung === "kurz") paarweise(trennen(rest), k + 1, 2);
    else if (d.platzierung === "alle" && rest.length > 1) {
      let g = 2;
      while (g < rest.length) g *= 2;
      baum(trennen(setzliste(g).map(s => rest[s - 1] || null)), k + 1, 1);
    }
  }

  // K.O.-Runden nacheinander, Finale als letztes Spiel
  const reihe = x => (x.name === "Finale" ? 1e6 : x.runde * 1000 - x.platz);
  let ab = slots.length, letzte = null;
  const koStart = ab;
  [...ko].sort((a, b) => reihe(a) - reihe(b)).forEach(s => {
    const stufe = s.name === "Finale" ? "f" : s.runde;
    if (stufe !== letzte) { ab = slots.length; letzte = stufe; }
    planen(s, ab);
  });

  const min = z => { const [h, m] = z.split(":").map(Number); return h * 60 + m; };
  const fest = (d.zeiten || "").split(",").map(z => z.trim()).filter(z => /^\d{1,2}:\d{2}$/.test(z));
  const zeiten = [];
  slots.forEach((_, i) => {
    zeiten[i] = fest[i] ? min(fest[i]) : i === 0 ? min(d.start) : zeiten[i - 1] + d.dauer + (i === koStart ? d.pause : 0);
  });
  spiele.forEach(s => {
    s.minuten = zeiten[s.slot];
    s.zeit = `${String(Math.floor(s.minuten / 60) % 24).padStart(2, "0")}:${String(s.minuten % 60).padStart(2, "0")}`;
  });
  spiele.sort((a, b) => a.slot - b.slot || a.tisch - b.tisch);

  const teams = {};
  d.gruppen.flatMap(g => g.teams).forEach((t, i) => (teams[t.id] = { ...t, farbe: FARBEN[i % FARBEN.length] }));
  return { spiele, tabellen, teams, tische };
}