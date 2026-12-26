// Controllo dei comandi usati negli script, usato da scripts/verify.mjs (npm run verify). Niente IA: zero token.
// TypeScript legge i .js contro i tipi ufficiali Mojang e trova comandi, eventi, componenti e import che non esistono.
// Da solo dava 69 avvisi su codice che funziona: qui restano solo gli errori su un comando Mojang o su un nome che
// non esiste da nessuna parte (provato il 20/12/2026: 30 errori trovati su 34, nessun falso allarme su 115 script).
// Non vede: particelle, oggetti e blocchi scritti come testo, opzioni quando il tipo è sconosciuto.
import ts from "typescript";
import { readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

// Problemi veri già segnalati a chi li corregge, o falsi allarmi: si vedono ma non bloccano nessuno.
// Si aggiunge una riga solo con il motivo; quando il problema è corretto la riga si toglie.
const GIA_NOTI = [
  { file: "sangue_immortale_bp/scripts/balestra.js", testo: /minecraft:charged|chargedItem/, nota: "segnalato a Jowa su WhatsIApp il 20/12/2026" },
  { file: "sangue_immortale_bp/scripts/letto.js", testo: /cavalca/, nota: "innocuo, segnalato a Jowa su WhatsIApp il 20/12/2026" },
];

const elenca = (dir) =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? elenca(p) : p.endsWith(".js") ? [p] : [];
  });

/** Torna { errori, noti, controllati }: errori e noti sono [{ file, riga, testo }], noti ha anche la nota. */
export function controllaScript(cartella, moduli) {
  cartella = resolve(cartella); moduli = resolve(moduli);
  const file = readdirSync(cartella).flatMap((p) => elenca(join(cartella, p, "scripts")));
  const GLOBALI = join(cartella, "__globali.d.ts");
  const opzioni = {
    allowJs: true, checkJs: true, noEmit: true, strict: false, skipLibCheck: true, types: [],
    target: ts.ScriptTarget.ES2022, lib: ["lib.es2023.d.ts"], module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    paths: { "@minecraft/*": [moduli.replace(/\\/g, "/") + "/@minecraft/*"] },
  };
  const host = ts.createCompilerHost(opzioni);
  const leggi = host.getSourceFile.bind(host), esiste = host.fileExists.bind(host);
  // L'unica cosa in più che il gioco offre e che i tipi Mojang non dichiarano.
  const testoGlobali = "declare const console: { log(...a: any[]): void; info(...a: any[]): void; warn(...a: any[]): void; error(...a: any[]): void };";
  const stessoFile = (a, b) => resolve(a) === resolve(b);
  host.getSourceFile = (n, l) => stessoFile(n, GLOBALI) ? ts.createSourceFile(n, testoGlobali, l, true) : leggi(n, l);
  host.fileExists = (n) => stessoFile(n, GLOBALI) || esiste(n);
  const prog = ts.createProgram([...file, GLOBALI], opzioni, host);
  const ck = prog.getTypeChecker();

  const diMojang = (sym) => !!sym?.declarations?.some((d) => /[\\/]@minecraft[\\/]/.test(d.getSourceFile().fileName));
  const tipoMojang = (t) => (t.isUnion?.() ? t.types : [t]).some((x) => diMojang(x.symbol) || diMojang(x.aliasSymbol));

  // Tutti i nomi che esistono: nei tipi Mojang, in JavaScript e nel nostro codice (dove vengono definiti).
  const noti = new Set(), idMojang = new Set(), sottotipi = new Map();
  const aggiungi = (n) => { if (n && (ts.isIdentifier(n) || ts.isStringLiteralLike(n) || ts.isPrivateIdentifier(n))) noti.add(n.text); };
  for (const sf of prog.getSourceFiles()) {
    const nostro = file.some((f) => stessoFile(f, sf.fileName));
    const visita = (n) => {
      if (nostro) {
        if (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n) || ts.isMethodDeclaration(n) || ts.isPropertyDeclaration(n) ||
            ts.isGetAccessor(n) || ts.isSetAccessor(n) || ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n) || ts.isClassDeclaration(n)) aggiungi(n.name);
        if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && ts.isPropertyAccessExpression(n.left)) aggiungi(n.left.name);
        if (ts.isStringLiteralLike(n)) noti.add(n.text); // chiavi usate come testo: dati["nome"]
      } else {
        if (n.name) aggiungi(n.name);
        if (ts.isStringLiteralLike(n) && /[\\/]@minecraft[\\/]/.test(sf.fileName)) idMojang.add(n.text);
        if ((ts.isClassDeclaration(n) || ts.isInterfaceDeclaration(n)) && n.name && n.heritageClauses)
          for (const h of n.heritageClauses) for (const t of h.types) {
            const base = t.expression.getText(sf);
            sottotipi.set(base, [...(sottotipi.get(base) ?? []), n.name]);
          }
      }
      ts.forEachChild(n, visita);
    };
    visita(sf);
  }
  // Esempio: "Entity" non ha sendMessage, ma un giocatore è un'entità e ce l'ha: non è un errore certo.
  const inUnSottotipo = (nomeTipo, prop) => (sottotipi.get(nomeTipo) ?? []).some((n) =>
    ck.getTypeAtLocation(n).getProperty(prop) || inUnSottotipo(n.text, prop));

  const errori = [], giaNoti = [], messi = new Set();
  const err = (sf, pos, testo) => {
    const { line } = sf.getLineAndCharacterOfPosition(pos);
    const k = `${sf.fileName}:${line}:${testo}`;
    if (messi.has(k)) return;
    messi.add(k);
    const e = { file: relative(cartella, sf.fileName).replace(/\\/g, "/"), riga: line + 1, testo };
    const noto = GIA_NOTI.find((g) => g.file === e.file && g.testo.test(testo));
    if (noto) giaNoti.push({ ...e, nota: noto.nota });
    else errori.push(e);
  };
  const nodoA = (sf, inizio, fine) => {
    let trovato = sf;
    const v = (n) => { if (n.getStart(sf) <= inizio && n.getEnd() >= fine) { trovato = n; ts.forEachChild(n, v); } };
    v(sf);
    return trovato;
  };
  const chiamata = (n) => { while (n && !ts.isCallExpression(n) && !ts.isNewExpression(n)) n = n.parent; return n; };
  const firmaMojang = (c) => {
    if (!c) return false;
    const s = ck.getSymbolAtLocation(ts.isPropertyAccessExpression(c.expression) ? c.expression.name : c.expression);
    const vero = s && s.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(s) : s;
    return diMojang(vero);
  };

  for (const f of file) {
    const sf = prog.getSourceFile(f);
    for (const d of prog.getSyntacticDiagnostics(sf)) err(sf, d.start, `sintassi: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
    for (const d of prog.getSemanticDiagnostics(sf)) {
      const msg = ts.flattenDiagnosticMessageText(d.messageText, " ").slice(0, 220);
      const n = nodoA(sf, d.start, d.start + d.length);
      if ([2304, 2552, 2503, 2305, 2614, 2724, 2307, 2584, 2588, 2451].includes(d.code)) err(sf, d.start, msg); // nome, import o file che non esiste
      else if (d.code === 2339 || d.code === 2551) {
        const acc = ts.isPropertyAccessExpression(n.parent) ? n.parent : n;
        if (!ts.isPropertyAccessExpression(acc)) continue;
        const t = ck.getTypeAtLocation(acc.expression);
        if (!tipoMojang(t)) continue;
        const nomi = (t.isUnion() ? t.types : [t]).map((x) => x.symbol?.name);
        if (!nomi.some((x) => inUnSottotipo(x, acc.name.text))) err(sf, d.start, msg);
      } else if (d.code === 2554 || d.code === 2555) { if (firmaMojang(chiamata(n))) err(sf, d.start, msg); }
      else if (d.code === 2353 || d.code === 2561) { if (firmaMojang(chiamata(n))) err(sf, d.start, msg); } // opzione che non esiste
      else if (d.code === 2345 && firmaMojang(chiamata(n.parent))) {
        // Solo valori scritti a mano: se il valore viene da un calcolo, TypeScript spesso non sa il tipo vero.
        const c = chiamata(n.parent);
        const firma = ck.getResolvedSignature(c), i = c.arguments.indexOf(n);
        const par = firma?.parameters[i];
        const tipo = par && ck.getTypeOfSymbolAtLocation(par, c);
        if (ts.isStringLiteralLike(n) && tipo) {
          const valori = (tipo.isUnion() ? tipo.types : [tipo]).map((x) => x.value);
          if (/^(?!minecraft:)\w+:/.test(n.text)) continue; // stati e componenti nostri (dino:spenta): i tipi Mojang non li conoscono
          if (valori.includes(n.text)) continue; // 'Jump' al posto di InputButton.Jump: nel gioco è uguale
        }
        if (ts.isLiteralExpression(n) || n.kind === ts.SyntaxKind.TrueKeyword || n.kind === ts.SyntaxKind.FalseKeyword || ts.isObjectLiteralExpression(n)) err(sf, d.start, msg);
      }
    }
    // Dove il tipo è sconosciuto (parametri delle nostre funzioni) resta un controllo più semplice: il nome esiste da qualche parte?
    const visita = (n) => {
      if (ts.isPropertyAccessExpression(n) && !noti.has(n.name.text) && ck.getTypeAtLocation(n.expression).flags & ts.TypeFlags.Any)
        err(sf, n.name.getStart(sf), `"${n.name.text}" non esiste né nei comandi Mojang né nel nostro codice.`);
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^(get|has)Component$/.test(n.expression.name.text)) {
        const a = n.arguments[0];
        if (a && ts.isStringLiteralLike(a) && a.text.startsWith("minecraft:") && !idMojang.has(a.text)) err(sf, a.getStart(sf), `il componente "${a.text}" non esiste nei comandi Mojang: il risultato è sempre vuoto.`);
      }
      ts.forEachChild(n, visita);
    };
    visita(sf);
  }
  return { errori, noti: giaNoti, controllati: file.length };
}
