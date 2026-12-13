// Dino Genesis - MACCHINARI del laboratorio. Ogni macchina ha il componente "dino:macchina": toccandola si apre il suo pannello.
// I lavori in corso sono salvati nel mondo (dino:lavori): se esci e rientri la macchina finisce il lavoro.
import { world, system } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import * as U from './util.js';
import { fialaDna, integrita, DONATORI } from './dino.js';
import { uovoOggetto, embrioneIn, mettiInVasca, raccogli, progressoUovo, genomaDi, donoDi, progressoDi, UOVO_OGG } from './uova.js';
import { accendi } from './uova.js';
import { sistemaParco } from './guida.js';
import { pannelloGeneratore, ELETTRICHE, RAGGIO, haCorrente, correnteStabile } from './energia.js';

const T = (n) => U.I(n);
let LAVORI = null;
const lavori = () => (LAVORI ??= U.leggi('dino:lavori', {}));
const salvaLavori = () => U.salva('dino:lavori', LAVORI);

function attiva(block, si) { accendi(block, si); }

/** avvia un lavoro: dopo 'secondi' le uscite compaiono sopra la macchina */
function avvia(p, block, tipo, secondi, uscite, messaggio) {
  const k = U.chiaveBlocco(block);
  lavori()[k] = { tipo, fine: U.ora() + secondi * 1000, uscite, pid: p.id, d: block.dimension.id, x: block.location.x, y: block.location.y, z: block.location.z };
  salvaLavori();
  attiva(block, true);
  U.suono(block.dimension, 'random.click', U.centro(block), 1, 1.4);
  U.suono(block.dimension, 'note.bit', U.centro(block), 0.8, 1.6);
  U.barra(p, messaggio ?? `§bLavoro avviato: ${secondi} secondi.`);
}

function occupata(block) { const j = lavori()[U.chiaveBlocco(block)]; return !j ? 0 : j.ferma !== undefined ? Math.max(1, Math.ceil(j.ferma / 1000)) : Math.max(0, Math.ceil((j.fine - U.ora()) / 1000)); }

function creaUscita(u) {
  if (u.t === 'fiala') return fialaDna(u.v);
  if (u.t === 'uovo') return uovoOggetto(u.v, 0, u.dono);
  return U.oggetto(u.t, u.n ?? 1);
}

// avanzamento dei lavori: effetti mentre lavorano, consegna alla fine
system.runInterval(() => {
  const L = lavori(); let cambiato = false;
  for (const [k, j] of Object.entries(L)) {
    const dim = U.prova(() => world.getDimension(j.d)); if (!dim) continue;
    const b = U.prova(() => dim.getBlock({ x: j.x, y: j.y, z: j.z }));
    if (b === undefined) continue;                                   // non caricata: aspetta
    const c = { x: j.x + 0.5, y: j.y, z: j.z + 0.5 };
    // BLACKOUT: il lavoro si ferma dov'e' (j.ferma = millisecondi che mancano) e riprende quando torna la corrente
    if (b.typeId === T(j.tipo)) {
      const si = correnteStabile(j.d, j), p = U.giocatori().find((g) => g.id === j.pid), vicino = p && p.dimension.id === j.d && U.dist(p.location, c) < 24;
      if (!si) {
        if (j.ferma === undefined) {
          j.ferma = Math.max(0, j.fine - U.ora()); cambiato = true;
          attiva(b, false); U.suono(dim, 'beacon.deactivate', c, 0.8, 1.3);
          if (vicino) U.barra(p, '§cManca la corrente: la macchina si e\' fermata. Il lavoro riprende quando torna.');
        }
        continue;
      }
      if (j.ferma !== undefined) {
        j.fine = U.ora() + j.ferma; delete j.ferma; cambiato = true;
        attiva(b, true); U.suono(dim, 'beacon.activate', c, 0.8, 1.3);
        if (vicino) U.barra(p, '§aCorrente tornata: la macchina riprende il lavoro.');
      }
    }
    if (j.ferma !== undefined || U.ora() < j.fine) {
      if (b.typeId !== T(j.tipo)) { delete L[k]; cambiato = true; continue; }
      effetti(dim, j.tipo, c);
      continue;
    }
    for (const u of j.uscite) U.prova(() => dim.spawnItem(creaUscita(u), { x: c.x, y: c.y + 1.2, z: c.z }));
    if (b.typeId === T(j.tipo)) attiva(b, false);
    U.suono(dim, 'random.orb', c, 1, 1.2);
    U.suono(dim, 'note.chime', c, 0.8, 1.5);
    const p = U.giocatori().find((g) => g.id === j.pid);
    if (p && U.dist(p.location, c) < 24) U.barra(p, '§aLavoro finito: ritira i prodotti sopra la macchina.');
    delete L[k]; cambiato = true;
  }
  if (cambiato) salvaLavori();
}, 10);

let tic = 0;
function effetti(dim, tipo, c) {
  tic++;
  if (tipo === 'estrattore') {
    U.fx(dim, 'minecraft:critical_hit_emitter', { x: c.x, y: c.y + 0.75, z: c.z });
    if (tic % 2 === 0) U.suono(dim, 'block.grindstone.use', c, 0.6, 1.6);
  } else if (tipo === 'sequenziatore') {
    U.fx(dim, 'minecraft:electric_spark_particle', { x: c.x + (Math.random() - 0.5) * 0.6, y: c.y + 0.9 + Math.random() * 0.4, z: c.z });
    if (tic % 3 === 0) U.suono(dim, 'note.bit', c, 0.5, 0.8 + Math.random());
  } else if (tipo === 'sega_roccia') {
    U.fx(dim, 'minecraft:critical_hit_emitter', { x: c.x, y: c.y + 1.0, z: c.z });
    U.fx(dim, 'minecraft:basic_smoke_particle', { x: c.x, y: c.y + 1.0, z: c.z });
    U.suono(dim, 'block.grindstone.use', c, 0.7, 0.8 + Math.random() * 0.3);
    if (tic % 3 === 0) U.suono(dim, 'dig.stone', c, 0.8, 0.7);
  } else if (tipo === 'sintetizzatore') {
    U.fx(dim, 'minecraft:villager_happy', { x: c.x, y: c.y + 0.8, z: c.z });
    if (tic % 3 === 0) U.suono(dim, 'note.chime', c, 0.4, 1.8);
  }
}

// ---------------------------------------------------------------- pannelli
let corrente = true;      // la macchina del pannello che si sta aprendo ha corrente? (lo imposta il tocco, qui sotto)
const SENZA = `§c§lSENZA CORRENTE§r\nLa macchina e' ferma. Accendi un §6Generatore a carbone§r entro §e${RAGGIO} blocchi§r, oppure portale la corrente con i §bcavi elettrici§r.\n\n`;
/** voci: [testo, azione, true se si puo' fare anche senza corrente] */
function pannello(p, titolo, corpo, voci) {
  if (!corrente) { corpo = SENZA + corpo; voci = voci.filter((v) => v[2]); }
  const f = new ActionFormData().title(U.olo(titolo)).body(corpo);
  for (const [t] of voci) f.button(t);
  f.button('Chiudi');
  f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) voci[r.selection]?.[1]?.(); }).catch(() => {});
}

function estrattore(p, b) {
  const s = occupata(b);
  if (s) { pannello(p, '§6Estrattore d\'ambra', `Sta lavorando: ancora §e${s} s§r.`, []); return; }
  const z = U.conta(p, T('ambra_insetto')), f = U.conta(p, T('fossile')), a = U.conta(p, T('ambra'));
  const voci = [];
  const lavora = (tipo, n) => {
    const ing = tipo === 'z' ? T('ambra_insetto') : T('fossile');
    if (!U.togli(p, ing, n)) return;
    let ok = 0, scarti = 0;
    for (let i = 0; i < n; i++) (Math.random() < (tipo === 'z' ? 0.85 : 0.7) ? ok++ : scarti++);
    const uscite = [];
    if (ok) uscite.push({ t: tipo === 'z' ? T('campione_sangue') : T('campione_fossile'), n: ok });
    if (scarti) uscite.push({ t: tipo === 'z' ? T('ambra') : 'minecraft:bone_meal', n: scarti });
    avvia(p, b, 'estrattore', 4 + 1.5 * (n - 1), uscite,
          `§bIl trapano perfora ${tipo === 'z' ? 'l\'ambra e aspira il sangue della zanzara' : 'il fossile e ne estrae il midollo'}…`);
  };
  if (z) { voci.push([`Sangue dalla zanzara (1)`, () => lavora('z', 1)]); if (z > 1) voci.push([`Sangue da tutte le zanzare (${z})`, () => lavora('z', z)]); }
  if (f) { voci.push([`Midollo dal fossile (1)`, () => lavora('f', 1)]); if (f > 1) voci.push([`Midollo da tutti i fossili (${f})`, () => lavora('f', f)]); }
  pannello(p, '§6Estrattore d\'ambra',
    `Il trapano estrae materiale genetico.\n\n§eAmbra con zanzara§r: ${z}  -> §cSangue antico§r (85% riesce)\n§eFrammenti di fossile§r: ${f}  -> §6Midollo fossile§r (70%)\n` +
    (a && !z ? '\n§7L\'ambra normale non contiene insetti: cerca quella con la zanzara (si trova scavando l\'ambra).' : '') +
    (!z && !f ? '\n§cNon hai niente da estrarre.' : ''), voci);
}

// SEGA DA ROCCIA: taglia a meta' la roccia con l'ambra e tira fuori l'ambra con la zanzara
function sega_roccia(p, b) {
  const s = occupata(b);
  if (s) { pannello(p, '§6Sega da roccia', `Sta tagliando: ancora §e${s} s§r.`, []); return; }
  const r = U.conta(p, T('roccia_ambra'));
  const taglia = (n) => {
    if (!U.togli(p, T('roccia_ambra'), n)) return;
    avvia(p, b, 'sega_roccia', 3 + 1.5 * (n - 1),
          [{ t: T('ambra_insetto'), n }, { t: 'minecraft:cobblestone', n }],
          '§bLa lama taglia a meta\' la roccia…');
  };
  const voci = [];
  if (r) { voci.push(['Taglia una roccia (1)', () => taglia(1)]); if (r > 1) voci.push([`Taglia tutte le rocce (${r})`, () => taglia(r)]); }
  pannello(p, '§6Sega da roccia',
    `La lama apre a meta' la §eRoccia con ambra fossile§r: dentro c'e' l'§6ambra con la zanzara§r.\n` +
    `Ogni roccia -> 1 ambra con zanzara + 1 ciottolato.\n\nRocce nell'inventario: §e${r}§r` +
    (!r ? '\n§cNon hai rocce con ambra: si trovano nella pietra (y 0..70).' : ''), voci);
}

function sequenziatore(p, b) {
  const s = occupata(b);
  if (s) { pannello(p, '§bSequenziatore genetico', `Sta leggendo il DNA: ancora §e${s} s§r.`, []); return; }
  const sg = U.conta(p, T('campione_sangue')), mf = U.conta(p, T('campione_fossile'));
  const fiale = U.trova(p, T('fiala_dna')).map((x) => ({ ...x, v: integrita(x.item) })).filter((x) => x.v < 100);
  const voci = [];
  const leggi = (ing, n, min, max) => {
    if (!U.togli(p, ing, n)) return;
    const uscite = [];
    for (let i = 0; i < n; i++) uscite.push({ t: 'fiala', v: min + Math.floor(Math.random() * (max - min + 1)) });
    avvia(p, b, 'sequenziatore', 5 + 2 * (n - 1), uscite, '§bSequenziamento in corso: il computer ricostruisce i frammenti di DNA…');
  };
  if (sg) voci.push([`Sequenzia il sangue antico (${sg})`, () => leggi(T('campione_sangue'), sg, 18, 34)]);
  if (mf) voci.push([`Sequenzia il midollo fossile (${mf})`, () => leggi(T('campione_fossile'), mf, 6, 14)]);
  if (fiale.length >= 2) {
    const tot = fiale.reduce((a, x) => a + x.v, 0);
    voci.push([`Unisci le ${fiale.length} fiale incomplete (totale ${tot}%)`, () => {
      // toglie le fiale dalla fine per non spostare gli slot ancora da togliere
      for (const x of [...fiale].sort((a, c) => c.slot - a.slot)) U.togliSlot(p, x.slot);
      const uscite = [];
      let resto = tot;
      while (resto > 0) { uscite.push({ t: 'fiala', v: Math.min(100, resto) }); resto -= 100; }
      avvia(p, b, 'sequenziatore', 6, uscite, '§bIl sequenziatore unisce i frammenti in un genoma unico…');
    }]);
  }
  pannello(p, '§bSequenziatore genetico',
    `Legge i campioni e li trasforma in §bfiale di DNA di T-Rex§r con una percentuale di genoma.\n\n§cSangue antico§r: ${sg}  -> fiala 18-34%\n§6Midollo fossile§r: ${mf}  -> fiala 6-14%\n` +
    `Fiale incomplete: ${fiale.map((x) => x.v + '%').join(', ') || 'nessuna'}\n\nUnendo le fiale le percentuali si sommano (massimo 100%). Ne serve una da §e50%§r in su per creare un embrione.`, voci);
}

function sintetizzatore(p, b) {
  const s = occupata(b);
  if (s) { pannello(p, '§aSintetizzatore di embrioni', `Sta creando l'embrione: ancora §e${s} s§r.`, []); return; }
  const fiale = U.trova(p, T('fiala_dna')).map((x) => ({ ...x, v: integrita(x.item) })).sort((a, c) => c.v - a.v);
  const doni = Object.values(DONATORI).map((d) => ({ ...d, n: U.conta(p, d.dna) })), uova = U.conta(p, 'minecraft:egg');
  const voci = [];
  for (const x of fiale.filter((y) => y.v >= 50).slice(0, 6)) {
    // fiala al 100%: nessun dono; altrimenti un pulsante per ogni DNA che hai (prima lo sniffer, poi le riserve: rana, tartaruga)
    const scelte = x.v >= 100 ? [null] : doni.some((d) => d.n) ? doni.filter((d) => d.n) : [undefined];
    for (const dono of scelte) voci.push([`Embrione da fiala ${x.v}%${dono === null ? '' : ` + DNA di ${dono ? dono.nome : 'sniffer'}`}`, () => {
      const it = U.inventario(p)?.getItem(x.slot);
      if (it?.typeId !== T('fiala_dna') || integrita(it) !== x.v) return;
      if (dono === undefined || (dono && U.conta(p, dono.dna) < 1)) { U.barra(p, '§cServe 1 DNA di sniffer per riempire i buchi del genoma (usa la siringa su uno sniffer).'); return; }
      if (U.conta(p, 'minecraft:egg') < 1) { U.barra(p, '§cServe 1 uovo (di gallina) come cellula ospite.'); return; }
      U.togliSlot(p, x.slot);
      if (dono) U.togli(p, dono.dna, 1);
      U.togli(p, 'minecraft:egg', 1);
      avvia(p, b, 'sintetizzatore', 8, [{ t: 'uovo', v: x.v, dono: dono?.nome }], '§aIl braccio-pipetta inietta il DNA nella cellula: l\'embrione prende forma…');
    }]);
  }
  pannello(p, '§aSintetizzatore di embrioni',
    `Crea un §eUovo di T-Rex§r da una fiala di DNA.\n\nServono:\n• una fiala di DNA dal §e50%§r in su\n• §2DNA di sniffer§r se la fiala non e' al 100% (riempie i buchi; di riserva: rana o tartaruga)\n• 1 §fuovo§r di gallina (cellula ospite)\n\n` +
    `Hai: fiale ${fiale.map((x) => x.v + '%').join(', ') || 'nessuna'}, ${doni.map((d) => `DNA di ${d.nome} ${d.n}`).join(', ')}, uova ${uova}.\n\n§7Fusioni tra dinosauri: in arrivo in una prossima versione.`, voci);
}

function incubatrice(p, b) {
  const e = embrioneIn(b);
  if (e) {
    const pr = progressoUovo(e);
    const fase = pr < 0.25 ? 'cellule in divisione' : pr < 0.5 ? 'si formano testa e coda' : pr < 0.8 ? 'si formano zampe e occhi' : 'pronto a nascere';
    pannello(p, '§6Incubatrice a vasca', `Liquido amniotico: §e31,5 °C§r  ossigeno §b98%§r\n\nEmbrione di T-Rex: sviluppo §e${Math.round(pr * 100)}%§r (${fase})\n` +
      (pr < 1 ? `Nasce tra circa §e${Math.max(1, Math.ceil((1 - pr) * progressoTotale(e) / 60000))}§r minuti: la vasca si svuota e il cucciolo esce davanti. Resta vicino: fara' l'imprinting su di te.` : 'Sta nascendo!'),
      e.hasTag('uovo_demo') ? [] : [['Riprendi l\'embrione (torna un uovo)', () => raccogli(p, e), true]]);
    return;
  }
  const uova = U.trova(p, UOVO_OGG);
  const voci = uova.slice(0, 5).map((x) => [`Metti l'uovo (genoma ${genomaDi(x.item)}%, sviluppo ${Math.round(progressoDi(x.item) * 100)}%)`, () => {
    const it = U.inventario(p)?.getItem(x.slot);
    if (it?.typeId !== UOVO_OGG || embrioneIn(b)) return;
    if (!mettiInVasca(b, { genoma: genomaDi(it), dono: donoDi(it), progresso: progressoDi(it), padrone: p.id })) return;
    U.togliSlot(p, x.slot);
    U.suono(b.dimension, 'bucket.fill_water', U.centro(b), 1, 0.8);
    U.barra(p, '§6La vasca si riempie: l\'embrione e\' nel liquido amniotico. Guardalo crescere (circa 4 minuti).');
  }]);
  pannello(p, '§6Incubatrice a vasca', `L'uovo viene aperto e l'§eembrione§r passa nel liquido amniotico a §e31,5 °C§r: lo vedi crescere dentro il vetro e nasce in circa §e4 minuti§r (un uovo a terra ne impiega 12).\n\n` +
    (uova.length ? 'Scegli l\'uovo da incubare.' : '§cNon hai uova di T-Rex: creale nel Sintetizzatore di embrioni.'), voci);
}
const progressoTotale = (e) => U.prova(() => e.getDynamicProperty('dino:durata'), 240000) ?? 240000;

function congelatore(p, b) {
  const k = U.chiaveBlocco(b);
  const crio = U.leggi('dino:crio', {});
  const dentro = crio[k] ?? [];
  const fiale = U.trova(p, T('fiala_dna')), uova = U.trova(p, UOVO_OGG);
  const voci = [];
  if (fiale.length || uova.length) voci.push([`Deposita tutto (${fiale.length} fiale, ${uova.length} uova)`, () => {
    const tutti = [...fiale.map((x) => ({ slot: x.slot, r: { t: 'fiala', v: integrita(x.item) } })),
                   ...uova.map((x) => ({ slot: x.slot, r: { t: 'uovo', v: genomaDi(x.item), pr: progressoDi(x.item), dono: donoDi(x.item) } }))].sort((a, c) => c.slot - a.slot);
    for (const x of tutti) {
      const c = U.inventario(p); if (!U.prova(() => c.getItem(x.slot))) continue;
      c.setItem(x.slot, undefined); dentro.push(x.r);
    }
    crio[k] = dentro; U.salva('dino:crio', crio);
    U.fx(b.dimension, 'minecraft:snowflake_particle', { ...U.centro(b), y: b.location.y + 1 });
    U.suono(b.dimension, 'random.fizz', U.centro(b), 0.6, 1.4);
    U.barra(p, '§bCampioni conservati a -196 °C.');
  }]);
  dentro.slice(0, 12).forEach((r, i) => voci.push([`Preleva: ${r.t === 'fiala' ? `fiala DNA ${r.v}%` : `uovo (genoma ${r.v}%)`}`, () => {
    const att = U.leggi('dino:crio', {}); const lista = att[k] ?? [];
    const idx = lista.findIndex((x) => x.t === r.t && x.v === r.v); if (idx < 0) return;
    const [x] = lista.splice(idx, 1); att[k] = lista; U.salva('dino:crio', att);
    U.dai(p, x.t === 'fiala' ? fialaDna(x.v) : uovoOggetto(x.v, x.pr ?? 0, x.dono));
    U.suono(b.dimension, 'random.fizz', U.centro(b), 0.5, 1.8);
  }, true]));
  pannello(p, '§bCongelatore criogenico', `Conserva fiale di DNA e uova a §b-196 °C§r: dentro il congelatore l'incubazione si ferma.\n\nContenuto: §e${dentro.length}§r campioni.`, voci);
}

const PANNELLI = { estrattore, sega_roccia, sequenziatore, sintetizzatore, incubatrice, congelatore, terminale: (p) => (corrente ? sistemaParco(p) : pannello(p, 'TERMINALE DEL PARCO', 'Schermo spento. Il §bTablet del parco§r ha la sua batteria e funziona lo stesso.', [])), generatore: pannelloGeneratore };

system.beforeEvents.startup.subscribe((ev) => {
  ev.blockComponentRegistry.registerCustomComponent('dino:macchina', {
    onPlayerInteract: (e) => {
      const p = e.player, b = e.block; if (!p || !b) return;
      const tipo = b.typeId.split(':')[1];
      system.run(() => {
        try {
          corrente = !ELETTRICHE.has(b.typeId) || haCorrente(b);
          if (!corrente) U.suono(b.dimension, 'random.click', U.centro(b), 0.7, 0.5);
          PANNELLI[tipo]?.(p, b);
        } catch (x) { console.warn(`[dino macchina ${tipo}] ${x}`); }
      });
    },
    onPlayerBreak: (e) => {
      // se si rompe un congelatore, i campioni conservati escono
      const k = `${e.dimension.id}|${e.block.location.x}|${e.block.location.y}|${e.block.location.z}`;
      const crio = U.leggi('dino:crio', {});
      if (!crio[k]?.length) return;
      const c = { x: e.block.location.x + 0.5, y: e.block.location.y + 0.5, z: e.block.location.z + 0.5 };
      for (const r of crio[k]) U.prova(() => e.dimension.spawnItem(r.t === 'fiala' ? fialaDna(r.v) : uovoOggetto(r.v, r.pr ?? 0, r.dono), c));
      delete crio[k]; U.salva('dino:crio', crio);
    },
  });
});
