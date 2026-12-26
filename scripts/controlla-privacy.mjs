// Dati personali finiti nel repository, che è pubblico: percorsi del PC (dentro c'è il nome dell'utente), numero
// dell'account di Minecraft, email. Guarda i file seguiti da git e quelli nuovi non ancora salvati.
// Non stampa mai quello che trova, solo file e riga: anche il registro della build è pubblico.
// I nomi veri non li può riconoscere: quelli restano a chi scrive (regola "Privacy" di AGENTS.md).
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Segnaposto ammessi al posto del nome: <nome>, %USERNAME%, $USER, ${...}, {nome}, *, ... e gli utenti delle macchine di GitHub.
const SEGNAPOSTO = String.raw`(?![<%$.{*\[]|nome\b|utente\b|tuo\b|user\b|username\b|public\b|default\b|runner)`;
const CERCA = [
  ["percorso di un PC, con il nome dell'utente", new RegExp(String.raw`(?:\b[a-z]:|/mnt/[a-z]|(?<![\w.])/[a-z])[\\/]+users[\\/]+${SEGNAPOSTO}[^\\/\s"'<>|]+`, "gi")],
  ["percorso di un computer, con il nome dell'utente", new RegExp(String.raw`(?<![\w.:])/(?:Users|home)/${SEGNAPOSTO}[\w.-]+/`, "g")],
  ["numero dell'account di Minecraft", /[\\/]users[\\/]+\d{6,}/gi],
  ["email personale", /[\w.+-]+@(?:gmail|googlemail|hotmail|outlook|live|libero|yahoo|icloud|virgilio|tiscali|alice|proton|protonmail)\.[a-z]{2,}/gi],
];

/** Problemi trovati, uno per file e tipo: { file, riga, tipo }. Senza git (progetto scaricato come .zip) non controlla niente. */
export function controllaPrivacy(root) {
  const git = spawnSync("git", ["-C", root, "ls-files", "-z", "-c", "-o", "--exclude-standard"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (git.status !== 0) return { controllati: 0, errori: [] };
  const file = [...new Set(git.stdout.split("\0").filter(Boolean))];
  const errori = [];
  let controllati = 0;
  for (const nome of file) {
    const p = join(root, nome);
    let testo;
    try {
      if (statSync(p).size > 8 * 1024 * 1024) continue;
      // latin1: legge anche i file che non sono testo (un .pyc di Python contiene il percorso di chi l'ha creato).
      testo = readFileSync(p, "latin1");
    } catch {
      continue; // tolto dalla cartella ma non ancora da git, o collegamento
    }
    controllati++;
    for (const [tipo, regola] of CERCA) {
      regola.lastIndex = 0;
      const m = regola.exec(testo);
      if (m) errori.push({ file: nome, riga: testo.slice(0, m.index).split("\n").length, tipo });
    }
  }
  return { controllati, errori };
}
