"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const num = x => x == null ? "–" : x;
const milhar = x => x == null ? "–" : x.toLocaleString("pt-BR");
const pct = x => x == null ? "–" : Math.round(x * 100) + "%";
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_C = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MESES_C = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ICO = {
  foto: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  filtro: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  baixar: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  play: '<svg class="ico" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  busca: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>'
};
const CORES = ["#7b1530", "#00613c", "#b5651d", "#2c5d8f", "#7a4fa3", "#a33b6b", "#3f7f7a", "#8a6d1d", "#4b5a2a", "#99452e", "#555"];

const S = { pessoas: new Map(), cidades: new Map(), times: new Map(), estadios: new Map(), camps: new Map(), arbs: new Map(), jogadores: new Map(), fotos: new Map() };
let JOGOS = [];
const JOGO = new Map();
let FLU = null;
let FAMILIA = [];
let GERADO = "";
let F = null;
const estado = { aba: "lembrancas", ordem: "desc", dim: "dia", expOrd: { col: null, asc: false }, lado: "todos", galPessoas: [], galJogo: "", galAno: "", hall: "", outroTime: false, granMin: "5", estAba: "resumo" };
let rotuloParaJogador = new Map();
let lbLista = [];
let lbIdx = 0;

function filtrosPadrao() {
  return {
    pessoas: [], modo: "todas", escopo: "todos", time: null, ref: FLU,
    camps: [], mm: "", fase: "", penaltis: false, finais: false, titulos: false, classif: "", criterio: "",
    estadio: null, cidade: null, pais: "", mando: "",
    estadios: [], cidades: [], paises: [], arbitros: [], advs: [], advCidades: [], advLocais: [],
    anoDe: null, anoAte: null, meses: [], dias: [], dows: [], periodo: "",
    res: [], gpMin: null, gpMax: null, gcMin: null, gcMax: null, sdMin: null, sdMax: null, tgMin: null, tgMax: null,
    golLado: "qualquer", minDe: null, minAte: null, perGol: "", golDec: "", virada: false, saiuAtras: false, sofreuVirada: false,
    jogador: null, artilheiro: null, tecnico: null, arbitro: null,
    historico: false, comFotos: false, pubMin: null, texto: "", buscaEm: "", estModo: "time"
  };
}

async function iniciar() {
  let dados;
  try {
    const r = await fetch("dados.json", { cache: "no-cache" });
    dados = await r.json();
  } catch (e) {
    $("#conteudo").innerHTML = `<div class="vazio">Não foi possível carregar o arquivo dados.json. Se você abriu o site direto do computador, use o <b>previa_site.bat</b>.</div>`;
    return;
  }
  montar(dados);
  F = filtrosPadrao();
  $("#rodape").innerHTML = `Dados atualizados em ${esc(dataHoraBR(GERADO))} · ${JOGOS.length} jogos · ${S.fotos.size} fotos`;
  ligarEventos();
  lerHash();
  window.addEventListener("hashchange", lerHash);
}

function dataHoraBR(s) {
  if (!s) return "";
  const [d, h] = s.split(" ");
  const [a, m, dd] = d.split("-");
  return `${dd}/${m}/${a} ${h || ""}`;
}

function montar(D) {
  GERADO = D.gerado;
  for (const [id, nome, fam, lista, foto] of D.pessoas) {
    S.pessoas.set(id, { id, nome, familia: !!fam, lista: !!fam,
      foto: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto || "") ? foto : null });
  }
  FAMILIA = [...S.pessoas.values()].filter(p => p.lista);
  const estilo = document.createElement("style");
  estilo.textContent = FAMILIA.filter(p => p.foto).map(p => `.ini.av-${p.id}{background-image:url("${p.foto}")}`).join("\n");
  document.head.append(estilo);
  FAMILIA.forEach((p, i) => p.cor = CORES[i % CORES.length]);
  [...S.pessoas.values()].filter(p => !p.lista).forEach(p => p.cor = "#8a8378");
  for (const [id, cidade, estadoUF, pais] of D.cidades) S.cidades.set(id, { id, cidade, estado: estadoUF, pais });
  for (const [id, nome, idc] of D.times) S.times.set(id, { id, nome, cidade: S.cidades.get(idc) || null });
  for (const [id, nome, apelido, idc] of D.estadios) S.estadios.set(id, { id, nome, apelido, curto: apelido || nome, cidade: S.cidades.get(idc) || null });
  for (const [id, nome] of D.campeonatos) S.camps.set(id, nome);
  for (const [id, nome] of D.arbitros) S.arbs.set(id, nome);
  for (const [id, nome, nasc, hist, foto, desc] of D.jogadores) S.jogadores.set(id, { id, nome, nasc, hist: !!hist, foto, desc });
  FLU = [...S.times.values()].find(t => t.nome === "Fluminense")?.id ?? null;

  const mm = new Map(D.mata_mata.map(([id, fase, tipo, decisao, classif, criterio, golClass]) => [id, { fase, tipo, decisao, classif, criterio, golClass, golObj: null, golJogo: null }]));
  const tits = new Map();
  for (const [j, t, nome] of (D.titulos || [])) {
    if (!tits.has(j)) tits.set(j, []);
    tits.get(j).push({ campeao: t, titulo: nome });
  }
  for (const [id, data, hora, m, gm, gv, v, e, c, a, pub, hist, obs, video] of D.jogos) {
    const [ano, mes, dia] = data.split("-").map(Number);
    const g = {
      id, data, hora, ano, mes, dia, dow: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(),
      m, v, gm, gv, est: S.estadios.get(e) || null, campId: c, camp: S.camps.get(c) || "", arb: a, pub, hist: !!hist, obs, video: video || null,
      mm: mm.get(id) || null, tit: tits.get(id) || [], pres: new Set(), escal: new Map(), escOrd: new Set(), emCampo: new Set(), tecs: new Map(), gols: [], fotos: [], _cache: null
    };
    JOGOS.push(g);
    JOGO.set(id, g);
  }
  for (const [j, p] of D.presenca) JOGO.get(j)?.pres.add(p);
  for (const g of JOGOS) for (const p of g.pres) { const pp = S.pessoas.get(p); if (pp) pp.nJogos = (pp.nJogos || 0) + 1; }
  for (const [j, t, ids, ord] of D.escalacoes) {
    const g = JOGO.get(j);
    if (!g) continue;
    g.escal.set(t, ids);
    if (ord) g.escOrd.add(t);
    ids.forEach(x => g.emCampo.add(x));
  }
  for (const [j, jog, t] of D.tecnicos) JOGO.get(j)?.tecs.set(t, jog);
  const golPorId = new Map();
  for (const [j, t, jog, min, contra, acr, idg] of D.gols) {
    const g = JOGO.get(j);
    if (!g) continue;
    const x = { id: idg, time: t, jog, min, contra: !!contra, acr: acr || 0, classif: false };
    g.gols.push(x);
    golPorId.set(idg, [x, g]);
  }
  for (const g of JOGOS) {
    if (!g.mm?.golClass || !golPorId.has(g.mm.golClass)) continue;
    const [x, jg] = golPorId.get(g.mm.golClass);
    x.classif = true;
    g.mm.golObj = x;
    g.mm.golJogo = jg;
  }
  for (const [id, j, drive, leg] of D.fotos) {
    const g = JOGO.get(j);
    if (!g || !drive) continue;
    const f = { id, jogo: g, drive, leg, pessoas: new Set() };
    g.fotos.push(f);
    S.fotos.set(id, f);
  }
  for (const [f, p] of D.foto_pessoa) S.fotos.get(f)?.pessoas.add(p);
  JOGOS.sort((a, b) => (a.data + (a.hora || "")).localeCompare(b.data + (b.hora || "")));

  const usados = new Set();
  JOGOS.forEach(g => { g.emCampo.forEach(x => usados.add(x)); g.gols.forEach(x => x.jog && usados.add(x.jog)); g.tecs.forEach(x => usados.add(x)); });
  const contagem = new Map();
  const rotulos = [];
  for (const id of usados) {
    const j = S.jogadores.get(id);
    if (!j) continue;
    let r = j.nome + (j.nasc ? ` (${dataBR(j.nasc)})` : "");
    contagem.set(r, (contagem.get(r) || 0) + 1);
    if (contagem.get(r) > 1) r += ` #${id}`;
    j.rotulo = r;
    rotuloParaJogador.set(r, id);
    rotulos.push(r);
  }
  rotulos.sort((a, b) => a.localeCompare(b, "pt-BR"));
  const dl = document.createElement("datalist");
  dl.id = "dl-jogadores";
  dl.innerHTML = rotulos.map(r => `<option value="${esc(r)}">`).join("");
  document.body.appendChild(dl);
}

function dataBR(s) {
  if (!s) return "";
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}
const nt = id => S.times.get(id)?.nome ?? "?";
const nomeJog = id => S.jogadores.get(id)?.nome ?? "?";
const nomePessoa = id => S.pessoas.get(id)?.nome ?? "?";
const dataJogo = g => `${pad(g.dia)}/${pad(g.mes)}/${g.ano}`;
const periodo = g => !g.hora ? "Sem horário" : (+g.hora.slice(0, 2) < 12 ? "Manhã" : +g.hora.slice(0, 2) < 18 ? "Tarde" : "Noite");
const fmtMin = x => x.min == null ? "?" : (x.acr ? `${x.min}+${x.acr}` : `${x.min}`) + "'";
const chaveMin = x => x.min == null ? 1e6 : x.min * 100 + (x.acr || 0);
const FAIXAS_GOL = [
  ["0'–15'", x => x.min <= 15],
  ["16'–30'", x => x.min >= 16 && x.min <= 30],
  ["31'–45'", x => x.min >= 31 && x.min <= 45 && !x.acr],
  ["45+", x => x.min === 45 && x.acr > 0],
  ["46'–60'", x => x.min >= 46 && x.min <= 60],
  ["61'–75'", x => x.min >= 61 && x.min <= 75],
  ["76'–90'", x => x.min >= 76 && x.min <= 90 && !x.acr],
  ["90+", x => x.min === 90 && x.acr > 0],
  ["Prorrogação", x => x.min > 90]
];
function bucketsMin(gran = "5") {
  if (gran === "tempos") return [
    ["1º tempo", x => x.min <= 45],
    ["2º tempo", x => x.min >= 46 && x.min <= 90],
    ["Prorrogação", x => x.min > 90]
  ];
  if (gran === "1") {
    const b = [];
    for (let m = 1; m <= 45; m++) b.push([String(m), x => (m === 1 ? x.min <= 1 : x.min === m) && !(x.min === 45 && x.acr > 0)]);
    b.push(["45+", x => x.min === 45 && x.acr > 0]);
    for (let m = 46; m <= 90; m++) b.push([String(m), x => x.min === m && !(x.min === 90 && x.acr > 0)]);
    b.push(["90+", x => x.min === 90 && x.acr > 0]);
    b.push(["Prorr.", x => x.min > 90]);
    return b;
  }
  const b = [];
  for (let a = 1; a <= 41; a += 5) b.push([`${a === 1 ? 0 : a}–${a + 4}`, x => x.min >= (a === 1 ? 0 : a) && x.min <= a + 4 && !(x.min === 45 && x.acr > 0)]);
  b.push(["45+", x => x.min === 45 && x.acr > 0]);
  for (let a = 46; a <= 86; a += 5) b.push([`${a}–${a + 4}`, x => x.min >= a && x.min <= a + 4 && !(x.min === 90 && x.acr > 0)]);
  b.push(["90+", x => x.min === 90 && x.acr > 0]);
  b.push(["Prorr.", x => x.min > 90]);
  return b;
}
const PERIODOS_GOL = {
  "1t": ["1º tempo, com acréscimos", x => x.min <= 45],
  "1ta": ["Acréscimos do 1º tempo", x => x.min === 45 && x.acr > 0],
  "2t": ["2º tempo, com acréscimos", x => x.min >= 46 && x.min <= 90],
  "2ta": ["Acréscimos do 2º tempo", x => x.min === 90 && x.acr > 0],
  "acr": ["Qualquer acréscimo", x => x.acr > 0],
  "normal": ["Tempo normal (sem prorrogação)", x => x.min <= 90],
  "prorr": ["Prorrogação", x => x.min > 90]
};
const cidadeTxt = c => !c ? "" : c.cidade + (c.pais === "Brasil" ? (c.estado ? `/${c.estado}` : "") : ` · ${c.pais}`);
const familiaresNoJogo = g => [...g.pres].filter(p => S.pessoas.get(p)?.familia).sort((a, b) => S.pessoas.get(b).lista - S.pessoas.get(a).lista);

function rel(g, R = F.ref) {
  if (g.m === R) return { lado: "M", pro: g.gm, contra: g.gv, adv: g.v };
  if (g.v === R) return { lado: "V", pro: g.gv, contra: g.gm, adv: g.m };
  return null;
}
function resultado(g, R = F.ref) {
  const r = rel(g, R);
  if (!r || r.pro == null || r.contra == null) return null;
  return r.pro > r.contra ? "V" : r.pro < r.contra ? "D" : "E";
}

const CRITERIOS = ["Vitória no jogo", "Placar agregado", "Gol fora de casa", "Vantagem da campanha", "Prorrogação", "Pênaltis"];
function comoDecidiu(g) {
  if (!g.mm || g.mm.classif == null) return null;
  if (g.mm.decisao === "Pênaltis" || g.mm.decisao === "Prorrogação") return g.mm.decisao;
  return g.mm.criterio || null;
}

const GOL_DEC = { resultado: "Gol que definiu o resultado", qualquer: "Gol da vitória ou da vaga", vaga: "Gol que decidiu a vaga" };
function golsDecisivos(g, tipo) {
  const L = [];
  if (tipo === "resultado" || tipo === "qualquer") {
    const a = analise(g);
    if (a?.decisivo && (tipo === "resultado" || resultado(g) !== "E")) L.push(a.decisivo.gol);
  }
  if (tipo === "vaga" || tipo === "qualquer") g.gols.forEach(x => { if (x.classif && !L.includes(x)) L.push(x); });
  return L;
}

function analise(g, R = F.ref) {
  if (g._cache && g._cache.R === R) return g._cache.a;
  const r = rel(g, R);
  let a = null;
  if (r) {
    const ok = g.gols.length === (g.gm ?? 0) + (g.gv ?? 0) && g.gols.every(x => x.min != null);
    const gs = [...g.gols].sort((x, y) => chaveMin(x) - chaveMin(y));
    let p = 0, c = 0, atras = false, frente = false;
    const seq = [];
    for (const x of gs) {
      const pro = x.time === R;
      if (pro) p++; else c++;
      seq.push({ min: x.min, acr: x.acr, pro, p, c, gol: x });
      if (p < c) atras = true;
      if (p > c) frente = true;
    }
    const res = resultado(g, R);
    let decisivo = null;
    if (ok && res === "V") {
      let n = 0;
      for (const s of seq) if (s.pro && ++n === r.contra + 1) { decisivo = s; break; }
    } else if (ok && res === "D") {
      let n = 0;
      for (const s of seq) if (!s.pro && ++n === r.pro + 1) { decisivo = s; break; }
    } else if (ok && res === "E" && seq.length) {
      decisivo = seq[seq.length - 1];
    }
    a = { ok, seq, decisivo, virada: ok && atras && res === "V", saiuAtras: ok && atras, sofreuVirada: ok && frente && res === "D" };
  }
  g._cache = { R, a };
  return a;
}

function golLadoOk(g, x) {
  if (F.golLado === "qualquer") return true;
  const r = rel(g);
  if (!r) return false;
  return F.golLado === "pro" ? x.time === F.ref : x.time !== F.ref;
}
function golMinOk(x) {
  if (F.minDe == null && F.minAte == null && !F.perGol) return true;
  if (x.min == null) return false;
  if (F.perGol && PERIODOS_GOL[F.perGol] && !PERIODOS_GOL[F.perGol][1](x)) return false;
  return (F.minDe == null || x.min >= F.minDe) && (F.minAte == null || x.min <= F.minAte);
}
function golsVisiveis(g) {
  return g.gols.filter(x => golLadoOk(g, x) && golMinOk(x) && (F.artilheiro == null || (x.jog === F.artilheiro && !x.contra)));
}

let textoCache = new Map();
const BUSCA_EM = [
  ["", "Tudo", "Buscar time, estádio, cidade, observação…"],
  ["time", "Time", "Nome do time"],
  ["estadio", "Estádio", "Nome ou apelido do estádio"],
  ["cidade", "Cidade do estádio", "Cidade, estado ou país"],
  ["camp", "Campeonato/fase", "Campeonato ou fase"],
  ["jogador", "Jogador/técnico", "Nome do jogador ou técnico"],
  ["obs", "Observação", "Texto da observação"]
];
function camposBusca(g, em) {
  const cid = g.est?.cidade;
  if (em === "time") return [nt(g.m), nt(g.v)];
  if (em === "estadio") return [g.est?.nome, g.est?.apelido];
  if (em === "cidade") return [cid?.cidade, cid?.estado, cid?.pais];
  if (em === "camp") return [g.camp, g.mm?.fase];
  if (em === "obs") return [g.obs];
  if (em === "jogador") return [...g.emCampo, ...g.tecs.values(), ...g.gols.map(x => x.jog)].map(nomeJog);
  return [nt(g.m), nt(g.v), g.est?.nome, g.est?.apelido, cid?.cidade, g.camp, g.obs, g.mm?.fase, dataJogo(g)];
}
function textoJogo(g, em = F.buscaEm || "") {
  const chave = g.id + "|" + em;
  if (!textoCache.has(chave)) textoCache.set(chave, norm(camposBusca(g, em).filter(Boolean).join(" | ")));
  return textoCache.get(chave);
}

function advsDe(g) {
  const r = rel(g);
  return r ? [r.adv] : [g.m, g.v];
}
function localTime(id) {
  const c = S.times.get(id)?.cidade;
  if (!c) return null;
  return c.pais && c.pais !== "Brasil" ? c.pais : (c.estado || null);
}

function passa(g) {
  if (F.pessoas.length) {
    if (F.modo === "todas" && !F.pessoas.every(p => g.pres.has(p))) return false;
    if (F.modo === "qualquer" && !F.pessoas.some(p => g.pres.has(p))) return false;
    if (F.modo === "so") {
      const fam = familiaresNoJogo(g);
      if (fam.length !== F.pessoas.length || !F.pessoas.every(p => g.pres.has(p))) return false;
    }
  }
  const r = rel(g);
  if (F.escopo === "ref" && !r) return false;
  if (F.escopo === "outros" && r) return false;
  if (F.escopo === "time" && F.time != null && g.m !== F.time && g.v !== F.time) return false;
  if (F.camps.length && !F.camps.includes(g.campId)) return false;
  if (F.mm === "sim" && !g.mm) return false;
  if (F.mm === "nao" && g.mm) return false;
  if (F.fase && g.mm?.fase !== F.fase) return false;
  if (F.penaltis && g.mm?.decisao !== "Pênaltis") return false;
  if (F.finais && !ehFinal(g)) return false;
  if (F.titulos && !deuTitulo(g)) return false;
  if (F.criterio && comoDecidiu(g) !== F.criterio) return false;
  if (F.classif) {
    if (!g.mm || g.mm.classif == null || !rel(g)) return false;
    if (F.classif === "sim" && g.mm.classif !== F.ref) return false;
    if (F.classif === "nao" && g.mm.classif === F.ref) return false;
  }
  if (F.estadio != null && g.est?.id !== F.estadio) return false;
  if (F.estadios?.length && !F.estadios.includes(g.est?.id)) return false;
  if (F.cidades?.length && !F.cidades.includes(g.est?.cidade?.id)) return false;
  if (F.paises?.length && !F.paises.includes(g.est?.cidade?.pais)) return false;
  if (F.arbitros?.length && !F.arbitros.includes(g.arb)) return false;
  if (F.advs?.length || F.advCidades?.length || F.advLocais?.length) {
    const av = advsDe(g);
    if (F.advs?.length && !av.some(x => F.advs.includes(x))) return false;
    if (F.advCidades?.length && !av.some(x => F.advCidades.includes(S.times.get(x)?.cidade?.id))) return false;
    if (F.advLocais?.length && !av.some(x => F.advLocais.includes(localTime(x)))) return false;
  }
  if (F.cidade != null && g.est?.cidade?.id !== F.cidade) return false;
  if (F.pais && g.est?.cidade?.pais !== F.pais) return false;
  if (F.mando && (!r || (F.mando === "casa" ? r.lado !== "M" : r.lado !== "V"))) return false;
  if (F.anoDe != null && g.ano < F.anoDe) return false;
  if (F.anoAte != null && g.ano > F.anoAte) return false;
  if (F.meses.length && !F.meses.includes(g.mes)) return false;
  if (F.dias.length && !F.dias.includes(g.dia)) return false;
  if (F.dows.length && !F.dows.includes(g.dow)) return false;
  if (F.periodo && periodo(g) !== F.periodo) return false;
  if (F.res.length) {
    const x = resultado(g);
    const classificou = F.res.includes("C") && g.mm?.classif != null && g.mm.classif === F.ref && !!rel(g);
    if (!classificou && (!x || !F.res.includes(x))) return false;
  }
  const precisaPlacar = [F.gpMin, F.gpMax, F.gcMin, F.gcMax, F.sdMin, F.sdMax].some(x => x != null);
  if (precisaPlacar) {
    if (!r || r.pro == null) return false;
    if (F.gpMin != null && r.pro < F.gpMin) return false;
    if (F.gpMax != null && r.pro > F.gpMax) return false;
    if (F.gcMin != null && r.contra < F.gcMin) return false;
    if (F.gcMax != null && r.contra > F.gcMax) return false;
    const sd = r.pro - r.contra;
    if (F.sdMin != null && sd < F.sdMin) return false;
    if (F.sdMax != null && sd > F.sdMax) return false;
  }
  const tg = (g.gm ?? 0) + (g.gv ?? 0);
  if (F.tgMin != null && tg < F.tgMin) return false;
  if (F.tgMax != null && tg > F.tgMax) return false;
  const filtroGol = F.minDe != null || F.minAte != null || F.golLado !== "qualquer" || !!F.perGol;
  if (F.golDec) {
    if (!golsDecisivos(g, F.golDec).some(x => golLadoOk(g, x) && golMinOk(x) && (F.artilheiro == null || (x.jog === F.artilheiro && !x.contra)))) return false;
  } else if (filtroGol || F.artilheiro != null) {
    if (!golsVisiveis(g).length) return false;
  }
  if (F.virada || F.saiuAtras || F.sofreuVirada) {
    const a = analise(g);
    if (!a) return false;
    if (F.virada && !a.virada) return false;
    if (F.saiuAtras && !a.saiuAtras) return false;
    if (F.sofreuVirada && !a.sofreuVirada) return false;
  }
  if (F.jogador != null && !g.emCampo.has(F.jogador)) return false;
  if (F.tecnico != null && ![...g.tecs.values()].includes(F.tecnico)) return false;
  if (F.arbitro != null && g.arb !== F.arbitro) return false;
  if (F.historico && !g.hist) return false;
  if (F.comFotos && !g.fotos.length) return false;
  if (F.pubMin != null && !(g.pub >= F.pubMin)) return false;
  if (F.texto && !textoJogo(g).includes(norm(F.texto))) return false;
  return true;
}
const filtrados = () => JOGOS.filter(passa);

function resumo(lista) {
  const o = { j: lista.length, V: 0, E: 0, D: 0, gp: 0, gc: 0, n: 0 };
  for (const g of lista) {
    const r = rel(g);
    const x = resultado(g);
    if (!x) continue;
    o.n++;
    o[x]++;
    o.gp += r.pro;
    o.gc += r.contra;
  }
  o.aprov = o.n ? (3 * o.V + o.E) / (3 * o.n) : null;
  return o;
}

function lerHash() {
  fecharGaveta();
  const p = new URLSearchParams(location.hash.slice(1));
  const aba = p.get("aba") || "lembrancas";
  estado.aba = ABAS[aba] ? aba : "lembrancas";
  estado.estAba = p.get("sub") || "resumo";
  const f = p.get("f");
  F = filtrosPadrao();
  let lido = {};
  if (f) {
    try { lido = JSON.parse(f) || {}; } catch (e) { lido = {}; }
    Object.assign(F, lido);
    if (lido.decisivo || lido.golClassif) F.golDec = lido.decisivo && lido.golClassif ? "qualquer" : lido.decisivo ? "resultado" : "vaga";
    delete F.decisivo;
    delete F.golClassif;
  }
  if (!lido.ref) F.ref = FLU;
  F.pessoas = F.pessoas.filter(p => S.pessoas.get(p)?.lista);
  renderTudo();
  const j = +p.get("jogo");
  if (j && JOGO.has(j)) abrirJogo(j, false);
  else fecharModal(false);
}

function hashAtual(extra = {}) {
  const p = new URLSearchParams();
  p.set("aba", estado.aba);
  if (estado.aba === "estatisticas" && estado.estAba && estado.estAba !== "resumo") p.set("sub", estado.estAba);
  const pad0 = filtrosPadrao();
  const dif = {};
  for (const k in F) if (JSON.stringify(F[k]) !== JSON.stringify(pad0[k])) dif[k] = F[k];
  if (Object.keys(dif).length && COM_FILTRO.has(estado.aba)) p.set("f", JSON.stringify(dif));
  for (const k in extra) p.set(k, extra[k]);
  return "#" + p.toString();
}
function salvarHash(extra) {
  history.replaceState(null, "", hashAtual(extra));
}

function irPara(aba) {
  estado.aba = aba;
  history.pushState(null, "", hashAtual());
  renderTudo();
  window.scrollTo({ top: 0 });
}

function aplicar() {
  salvarHash();
  renderBarra();
  renderAba();
}

function renderTudo() {
  $$("#abas a").forEach(a => a.classList.toggle("ativa", a.dataset.aba === estado.aba));
  renderBarra();
  renderAba();
}

const ABAS = {
  lembrancas: renderLembrancas, jogos: renderJogos, estatisticas: renderEstat, estadios: renderEstadios,
  jogadores: renderJogadores, galeria: renderGaleria, hall: renderHall
};
const COM_FILTRO = new Set(["jogos", "estatisticas", "estadios", "jogadores"]);

function renderAba() {
  ABAS[estado.aba]();
  encaixar($("#conteudo"));
}

function encaixar(raiz) {
  if (!raiz) return;
  for (const gr of raiz.querySelectorAll(".grade.g2, .grade.g3")) {
    if (!gr._itens) gr._itens = [...gr.children];
    const itens = gr._itens;
    gr.classList.remove("encaixada");
    gr.replaceChildren(...itens);
    const n = getComputedStyle(gr).gridTemplateColumns.split(" ").filter(Boolean).length;
    if (n < 2 || itens.length <= n) continue;
    const gap = parseFloat(getComputedStyle(gr).rowGap) || 0;
    const alturas = itens.map(el => el.getBoundingClientRect().height);
    const cols = Array.from({ length: n }, () => {
      const d = document.createElement("div");
      d.className = "encaixe-col";
      return d;
    });
    const soma = new Array(n).fill(0);
    itens.forEach((el, i) => {
      const k = soma.indexOf(Math.min(...soma));
      cols[k].appendChild(el);
      soma[k] += alturas[i] + gap;
    });
    gr.replaceChildren(...cols);
    gr.classList.add("encaixada");
  }
}
let esperaEncaixe = null;
window.addEventListener("resize", () => {
  clearTimeout(esperaEncaixe);
  esperaEncaixe = setTimeout(() => encaixar($("#conteudo")), 150);
});

function ini(p) {
  const pp = S.pessoas.get(p);
  if (pp?.lista && pp.foto) return `<span class="ini foto av-${p}" role="img" aria-label="${esc(pp.nome)}" title="${esc(pp.nome)}"></span>`;
  return `<span class="ini" title="${esc(pp?.nome)}" style="background:${pp?.cor || "#888"}">${esc((pp?.nome || "?").slice(0, 2))}</span>`;
}

function chipPessoa(p) {
  const lista = S.pessoas.get(p)?.lista;
  return `<span class="chip ${lista ? "" : "so-tag"}" style="cursor:default">${lista ? ini(p) + " " : ""}${esc(nomePessoa(p))}</span>`;
}

function badge(g, R = F.ref) {
  if (R == null) return '<span class="res oculto"></span>';
  const x = resultado(g, R);
  return `<span class="res ${x || "N"}" title="${x ? { V: "Vitória", E: "Empate", D: "Derrota" }[x] + " do " + esc(nt(R)) : "Sem o time de referência"}">${x || "·"}</span>`;
}

function timeDoJogador(g, id) {
  for (const [t, ids] of g.escal) if (ids.includes(id)) return t;
  for (const [t, x] of g.tecs) if (x === id) return t;
  const gol = g.gols.find(x => x.jog === id);
  if (gol) return gol.contra ? (gol.time === g.m ? g.v : g.m) : gol.time;
  return null;
}

function placarCurto(g) {
  return `${esc(nt(g.m))} ${num(g.gm)} × ${num(g.gv)} ${esc(nt(g.v))}`;
}

function tacaDaFinal(g) {
  const m = (g.mm?.fase || "").trim().match(/^final\s*\((ta[çc]a[^)]*)\)/i);
  return m ? m[1].trim() : "";
}

function ehFinal(g) {
  return /^final\b/i.test((g.mm?.fase || "").trim());
}

function campeoesDoJogo(g) {
  const cs = g.tit.map(t => t.campeao);
  if (ehFinal(g) && g.mm.classif != null && g.mm.tipo !== "Ida") cs.push(g.mm.classif);
  return cs;
}

function deuTitulo(g) {
  return campeoesDoJogo(g).length > 0;
}

function rotCampeao(g) {
  return tacaDaFinal(g) ? `Campeão da ${tacaDaFinal(g)}` : ehFinal(g) ? "Campeão" : "Classificado";
}

function rotTitulo(g) {
  return tacaDaFinal(g) ? `título da ${tacaDaFinal(g)}` : ehFinal(g) ? "título" : "vaga";
}

function notaPenaltis(g) {
  if (!g.mm || !g.mm.classif) return "";
  if (g.mm.decisao === "Pênaltis") return `${nt(g.mm.classif)} nos pênaltis`;
  if (g.mm.decisao === "Prorrogação") return `${nt(g.mm.classif)} na prorrogação`;
  const txt = { "Vitória no jogo": "vencendo o jogo", "Placar agregado": "no placar agregado", "Gol fora de casa": "pelo gol fora de casa", "Vantagem da campanha": "pela vantagem da campanha" }[g.mm.criterio];
  return txt ? `${nt(g.mm.classif)} ${txt}` : "";
}

function notaGolVaga(g) {
  const x = g.mm?.golObj;
  if (!x) return "";
  const quem = x.jog ? nomeJog(x.jog) + (x.contra ? " (contra)" : "") : "gol";
  return `Gol ${ehFinal(g) || tacaDaFinal(g) ? "do " : "da "}${rotTitulo(g)}: ${quem} aos ${fmtMin(x)}`;
}

function linhaJogo(g, R = F.ref) {
  const fam = familiaresNoJogo(g);
  const pen = notaPenaltis(g);
  return `<div class="linha-jogo" data-jogo="${g.id}">
    <div class="lj-data">${dataJogo(g)}<small>${DIAS[g.dow]}${g.hora ? " · " + esc(g.hora) : ""}</small></div>
    ${badge(g, R)}
    <div class="lj-placar"><span class="t m ${g.m === R ? "ref" : ""}">${esc(nt(g.m))}</span><span class="gols">${num(g.gm)} × ${num(g.gv)}</span><span class="t v ${g.v === R ? "ref" : ""}">${esc(nt(g.v))}</span></div>
    <div class="lj-info"><b>${esc([g.camp, g.mm?.fase].filter(Boolean).join(" · "))}</b><span>${esc(g.est ? g.est.curto + (g.est.cidade ? " · " + g.est.cidade.cidade : "") : "")}</span></div>
    <div class="lj-pres">${fam.map(ini).join("")}</div>
    <div class="lj-extra">${g.video ? `<a class="lj-video" href="${esc(g.video)}" target="_blank" rel="noopener" title="Ver os gols no YouTube">${ICO.play}</a>` : ""}${g.fotos.length ? `<span title="${g.fotos.length} foto(s)">${ICO.foto} ${g.fotos.length}</span>` : ""}${g.hist ? '<span class="estrela" title="Jogo histórico">★</span>' : ""}</div>
  </div>`;
}

function thumb(id, w) {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
}
function imgDrive(id, w, extra = "") {
  return `<img src="${thumb(id, w)}" data-drive="${esc(id)}" data-w="${w}" loading="lazy" referrerpolicy="no-referrer" alt="" onerror="falhaImg(this)" ${extra}>`;
}
window.falhaImg = function (img) {
  if (img.dataset.drive && !img.dataset.t) {
    img.dataset.t = "1";
    img.src = `https://lh3.googleusercontent.com/d/${img.dataset.drive}=w${img.dataset.w}`;
    return;
  }
  const d = document.createElement("div");
  d.className = "img-falha";
  d.innerHTML = img.dataset.drive ? `A foto não carregou.<br><a href="https://drive.google.com/file/d/${esc(img.dataset.drive)}/view" target="_blank" rel="noopener">Abrir no Drive</a>` : '<span class="sem-foto"></span>';
  img.replaceWith(d);
};

function renderBarra() {
  const b = $("#barra-filtros");
  if (!COM_FILTRO.has(estado.aba)) { b.hidden = true; return; }
  b.hidden = false;
  const refN = esc(nt(F.ref));
  const times = timesComJogos();
  const ativos = chipsAtivos();
  b.innerHTML = `<div class="barra-interna">
    <div class="linha-filtro">
      <span class="rotulo-mini">Quem foi</span>
      <select id="sel-pessoa" title="Adicionar pessoa ao filtro"><option value="">${F.pessoas.length ? "adicionar mais alguém…" : "escolher pessoa…"}</option>${FAMILIA.filter(p => !F.pessoas.includes(p.id)).map(p => `<option value="${p.id}">${esc(p.nome)} (${p.nJogos || 0})</option>`).join("")}</select>
      ${F.pessoas.map(id => `<button class="chip chip-ativo chip-pessoa" data-pessoa="${id}" title="Tirar do filtro">${ini(id)} ${esc(nomePessoa(id))} <span class="x">×</span></button>`).join("")}
      ${F.pessoas.length > 1 ? `<select id="sel-modo" title="Como combinar as pessoas">
        <option value="todas" ${F.modo === "todas" ? "selected" : ""}>todas juntas</option>
        <option value="qualquer" ${F.modo === "qualquer" ? "selected" : ""}>qualquer uma</option>
        <option value="so" ${F.modo === "so" ? "selected" : ""}>só elas (mais ninguém da família)</option></select>`
        : F.pessoas.length === 1 ? `<select id="sel-modo"><option value="todas" ${F.modo !== "so" ? "selected" : ""}>com ou sem outros</option><option value="so" ${F.modo === "so" ? "selected" : ""}>sozinho(a) da família</option></select>` : ""}
    </div>
    <div class="linha-filtro">
      <span class="rotulo-mini">Jogos</span>
      <div class="segmentado">
        <button data-escopo="todos" class="${F.escopo === "todos" ? "on" : ""}">Todos</button>
        <button data-escopo="ref" class="${F.escopo === "ref" ? "on" : ""}">${esc(nt(FLU))}</button>
        <button data-escopo="outros" class="${F.escopo === "outros" ? "on" : ""}">Sem o ${esc(nt(FLU))}</button>
        <button data-escopo="time" class="${F.escopo === "time" ? "on" : ""}">Um time…</button>
      </div>
      ${F.escopo === "time" ? `<select id="sel-time"><option value="">escolha o time</option>${times.map(t => `<option value="${t.id}" ${F.time === t.id ? "selected" : ""}>${esc(t.nome)} (${t.n})</option>`).join("")}</select>` : ""}
      <span class="busca-junta"><select id="busca-em" title="Onde buscar">${BUSCA_EM.map(([v, nome]) => `<option value="${v}" ${(F.buscaEm || "") === v ? "selected" : ""}>${nome}</option>`).join("")}</select><input type="search" id="busca" placeholder="${(BUSCA_EM.find(b => b[0] === (F.buscaEm || "")) || BUSCA_EM[0])[2]}" value="${esc(F.texto)}"></span>
      <button class="btn btn-filtros" id="abrir-gaveta">${ICO.filtro} Mais filtros ${ativos.length ? `<span class="n">${ativos.length}</span>` : ""}</button>
      ${ativos.length || F.pessoas.length || F.escopo !== "todos" ? `<button class="btn-link" id="limpar">limpar tudo</button>` : ""}
    </div>
    ${ativos.length ? `<div class="linha-filtro">${ativos.map((a, i) => `<span class="chip chip-ativo" data-tirar="${i}">${a[0]} <span class="x">×</span></span>`).join("")}</div>` : ""}
  </div>`;
  b._ativos = ativos;
}

function timesComJogos() {
  const n = new Map();
  for (const g of JOGOS) { n.set(g.m, (n.get(g.m) || 0) + 1); n.set(g.v, (n.get(g.v) || 0) + 1); }
  return [...n].map(([id, c]) => ({ id, nome: nt(id), n: c })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function chipsAtivos() {
  const P = filtrosPadrao();
  const L = [];
  const add = (txt, chaves) => L.push([txt, chaves]);
  if (F.camps.length) add(`Campeonato: <b>${F.camps.map(c => esc(S.camps.get(c))).join(", ")}</b>`, ["camps"]);
  if (F.mm) add(F.mm === "sim" ? "<b>Só mata-mata</b>" : "<b>Sem mata-mata</b>", ["mm"]);
  if (F.fase) add(`Fase: <b>${esc(F.fase)}</b>`, ["fase"]);
  if (F.penaltis) add("<b>Decidido nos pênaltis</b>", ["penaltis"]);
  if (F.criterio) add(`Vaga decidida por: <b>${esc(F.criterio.toLowerCase())}</b>`, ["criterio"]);
  if (F.finais) add("<b>Só finais</b>", ["finais"]);
  if (F.titulos) add("<b>Só jogos que deram título</b>", ["titulos"]);
  if (F.classif) add(F.classif === "sim" ? `<b>${esc(nt(F.ref))} classificou</b>` : `<b>${esc(nt(F.ref))} eliminado</b>`, ["classif"]);
  if (F.estadio != null) add(`Estádio: <b>${esc(S.estadios.get(F.estadio)?.curto)}</b>`, ["estadio"]);
  if (F.cidade != null) add(`Cidade: <b>${esc(S.cidades.get(F.cidade)?.cidade)}</b>`, ["cidade"]);
  if (F.pais) add(`País: <b>${esc(F.pais)}</b>`, ["pais"]);
  if (F.mando) add(F.mando === "casa" ? "<b>Como mandante</b>" : "<b>Como visitante</b>", ["mando"]);
  if (F.anoDe != null || F.anoAte != null) add(`Anos: <b>${F.anoDe ?? "…"}–${F.anoAte ?? "…"}</b>`, ["anoDe", "anoAte"]);
  if (F.meses.length) add(`Mês: <b>${F.meses.map(m => MESES_C[m - 1]).join(", ")}</b>`, ["meses"]);
  if (F.dias.length) add(`Dia: <b>${F.dias.join(", ")}</b>`, ["dias"]);
  if (F.dows.length) add(`<b>${F.dows.map(d => DIAS_C[d]).join(", ")}</b>`, ["dows"]);
  if (F.periodo) add(`Período: <b>${esc(F.periodo)}</b>`, ["periodo"]);
  if (F.res.length) add(`Resultado: <b>${F.res.map(r => ({ V: "vitória", E: "empate", D: "derrota", C: "classificação no mata-mata" }[r])).join(" ou ")}</b>`, ["res"]);
  const faixa = (a, b) => a != null && b != null ? (a === b ? `${a}` : `${a} a ${b}`) : a != null ? `${a}+` : `até ${b}`;
  if (F.gpMin != null || F.gpMax != null) add(`Gols pró: <b>${faixa(F.gpMin, F.gpMax)}</b>`, ["gpMin", "gpMax"]);
  if (F.gcMin != null || F.gcMax != null) add(`Gols contra: <b>${faixa(F.gcMin, F.gcMax)}</b>`, ["gcMin", "gcMax"]);
  if (F.sdMin != null || F.sdMax != null) add(`Saldo: <b>${faixa(F.sdMin, F.sdMax)}</b>`, ["sdMin", "sdMax"]);
  if (F.tgMin != null || F.tgMax != null) add(`Total de gols: <b>${faixa(F.tgMin, F.tgMax)}</b>`, ["tgMin", "tgMax"]);
  if (F.minDe != null || F.minAte != null || F.golLado !== "qualquer" || F.golDec || F.perGol) {
    const lado = { qualquer: "", pro: ` do ${esc(nt(F.ref))}`, contra: " do adversário" }[F.golLado];
    const min = F.minDe != null || F.minAte != null ? ` entre ${F.minDe ?? 0}' e ${F.minAte ?? "fim"}` : "";
    const per = F.perGol && PERIODOS_GOL[F.perGol] ? ` (${PERIODOS_GOL[F.perGol][0].toLowerCase()})` : "";
    const tipoGol = GOL_DEC[F.golDec] || "Gol";
    add(`<b>${tipoGol}${lado}${min}${per}</b>`, ["minDe", "minAte", "golLado", "golDec", "perGol"]);
  }
  if (F.virada) add("<b>Virada</b>", ["virada"]);
  if (F.saiuAtras) add("<b>Saiu atrás no placar</b>", ["saiuAtras"]);
  if (F.sofreuVirada) add("<b>Sofreu virada</b>", ["sofreuVirada"]);
  if (F.jogador != null) add(`Em campo: <b>${esc(nomeJog(F.jogador))}</b>`, ["jogador"]);
  if (F.artilheiro != null) add(`Gol de: <b>${esc(nomeJog(F.artilheiro))}</b>`, ["artilheiro"]);
  if (F.tecnico != null) add(`Técnico: <b>${esc(nomeJog(F.tecnico))}</b>`, ["tecnico"]);
  if (F.arbitro != null) add(`Árbitro: <b>${esc(S.arbs.get(F.arbitro))}</b>`, ["arbitro"]);
  const lst = (arr, fn) => arr.map(fn).map(x => esc(x)).join(", ");
  if (F.estadios?.length) add(`Estádio: <b>${lst(F.estadios, k => S.estadios.get(k)?.curto)}</b>`, ["estadios"]);
  if (F.cidades?.length) add(`Cidade: <b>${lst(F.cidades, k => S.cidades.get(k)?.cidade)}</b>`, ["cidades"]);
  if (F.paises?.length) add(`País: <b>${lst(F.paises, k => k)}</b>`, ["paises"]);
  if (F.arbitros?.length) add(`Árbitro: <b>${lst(F.arbitros, k => S.arbs.get(k))}</b>`, ["arbitros"]);
  if (F.advs?.length) add(`Adversário: <b>${lst(F.advs, nt)}</b>`, ["advs"]);
  if (F.advCidades?.length) add(`Cidade do adversário: <b>${lst(F.advCidades, k => S.cidades.get(k)?.cidade)}</b>`, ["advCidades"]);
  if (F.advLocais?.length) add(`Local do adversário: <b>${lst(F.advLocais, k => k)}</b>`, ["advLocais"]);
  if (F.historico) add("<b>★ Históricos</b>", ["historico"]);
  if (F.comFotos) add("<b>Com fotos</b>", ["comFotos"]);
  if (F.pubMin != null) add(`Público: <b>${milhar(F.pubMin)}+</b>`, ["pubMin"]);
  return L;
}

function opcoesSelect(lista, atual, vazio) {
  return `<option value="">${vazio}</option>` + lista.map(([v, t]) => `<option value="${esc(v)}" ${String(atual) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("");
}
function marcas(chave, itens, cls = "") {
  return `<div class="marcas ${cls}">${itens.map(([v, t]) => `<button class="chip verde ${F[chave].includes(v) ? "on" : ""}" data-fm="${chave}" data-v="${v}">${esc(t)}</button>`).join("")}</div>`;
}
function resumoMulti(chave, itens, vazio) {
  const sel = itens.filter(([v]) => F[chave].includes(v)).map(([, t]) => t);
  if (!sel.length) return vazio;
  if (sel.length <= 2) return sel.join(", ");
  return sel.length + " selecionados";
}
function multi(chave, itens, vazio) {
  return `<details class="multi" data-multi="${chave}" data-vazio="${esc(vazio)}">
    <summary>${esc(resumoMulti(chave, itens, vazio))}</summary>
    <div class="multi-lista">${itens.map(([v, t]) => `<label><input type="checkbox" data-fm="${chave}" data-v="${v}" data-t="${esc(t)}" ${F[chave].includes(v) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>
  </details>`;
}
function numInput(chave, ph) {
  return `<input type="number" data-f="${chave}" data-tipo="num" placeholder="${ph}" value="${F[chave] ?? ""}">`;
}
function check(chave, txt) {
  return `<label class="check"><input type="checkbox" data-f="${chave}" ${F[chave] ? "checked" : ""}> ${txt}</label>`;
}
function inputJog(chave, ph, dl = "dl-jogadores") {
  const v = F[chave] != null ? S.jogadores.get(F[chave])?.rotulo || "" : "";
  return `<input type="search" list="${dl}" data-fj="${chave}" placeholder="${ph}" value="${esc(v)}">`;
}

function multiSel(chave, opcoes, ph) {
  const sel = F[chave] || [];
  const nome = v => (opcoes.find(o => o[0] === v) || [v, v])[1];
  const tipo = opcoes.length && typeof opcoes[0][0] === "number" ? "num" : "str";
  return `<select data-fadd="${chave}" data-tipo="${tipo}"><option value="">${ph}</option>${opcoes.filter(([v]) => !sel.includes(v)).map(([v, txt]) => `<option value="${esc(v)}">${esc(txt)}</option>`).join("")}</select>
    ${sel.length ? `<div class="marcas" style="margin-top:6px">${sel.map(v => `<button class="chip chip-ativo" data-frem="${chave}" data-v="${esc(v)}" data-tipo="${tipo}">${esc(nome(v))} <span class="x">×</span></button>`).join("")}</div>` : ""}`;
}

function remontarGaveta() {
  const corpo = $("#gaveta-corpo");
  const topo = corpo ? corpo.scrollTop : 0;
  montarGaveta();
  if (corpo) corpo.scrollTop = topo;
}

function montarGaveta() {
  const usados = (fn) => [...new Set(JOGOS.map(fn).filter(x => x != null && x !== ""))];
  const camps = usados(g => g.campId).map(id => [id, S.camps.get(id)]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const ests = usados(g => g.est?.id).map(id => [id, S.estadios.get(id).curto]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const cids = usados(g => g.est?.cidade?.id).map(id => [id, cidadeTxt(S.cidades.get(id))]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const paises = usados(g => g.est?.cidade?.pais).sort().map(p => [p, p]);
  const fases = usados(g => g.mm?.fase).sort().map(p => [p, p]);
  const arbs = usados(g => g.arb).map(id => [id, S.arbs.get(id)]).sort((a, b) => (a[1] || "").localeCompare(b[1] || "", "pt-BR"));
  const times = timesComJogos().map(t => [t.id, t.nome]);
  const ordTxt = arr => arr.sort((a, b) => String(a[1]).localeCompare(String(b[1]), "pt-BR"));
  const advIds = new Set();
  JOGOS.forEach(g => advsDe(g).forEach(x => advIds.add(x)));
  const advOpc = ordTxt([...advIds].map(id => [id, nt(id)]));
  const advCids = ordTxt([...new Set([...advIds].map(id => S.times.get(id)?.cidade?.id).filter(x => x != null))].map(id => [id, cidadeTxt(S.cidades.get(id))]));
  const advLocs = ordTxt([...new Set([...advIds].map(localTime).filter(Boolean))].map(k => [k, k]));
  for (const [um, varios] of [["estadio", "estadios"], ["cidade", "cidades"], ["pais", "paises"], ["arbitro", "arbitros"]]) {
    if (!Array.isArray(F[varios])) F[varios] = [];
    if (F[um] != null && F[um] !== "") {
      if (!F[varios].includes(F[um])) F[varios] = [...F[varios], F[um]];
      F[um] = um === "pais" ? "" : null;
    }
  }
  if (!$("#dl-tecnicos")) {
    const ids = new Set();
    JOGOS.forEach(g => g.tecs.forEach(x => ids.add(x)));
    const dl = document.createElement("datalist");
    dl.id = "dl-tecnicos";
    dl.innerHTML = [...ids].map(id => S.jogadores.get(id)?.rotulo).filter(Boolean).sort().map(r => `<option value="${esc(r)}">`).join("");
    document.body.appendChild(dl);
  }
  const anos = JOGOS.map(g => g.ano);
  const refN = esc(nt(F.ref));
  $("#gaveta-corpo").innerHTML = `
    <div class="grupo-f">
      <h4>Resultado <small>(do ${refN})</small></h4>
      ${marcas("res", [["V", "Vitória"], ["E", "Empate"], ["D", "Derrota"], ["C", "Classificou no mata-mata"]])}
      <div class="dica">Marcar mais de um soma os jogos. Ex.: Vitória + Classificou = vitórias ou classificações, inclusive empates e derrotas que deram vaga.</div>
      <div class="par" style="margin-top:10px">
        <div class="campo">Gols pró (mín · máx)<div class="par">${numInput("gpMin", "mín")}${numInput("gpMax", "máx")}</div></div>
        <div class="campo">Gols contra (mín · máx)<div class="par">${numInput("gcMin", "mín")}${numInput("gcMax", "máx")}</div></div>
        <div class="campo">Saldo (mín · máx)<div class="par">${numInput("sdMin", "ex: 1")}${numInput("sdMax", "ex: 1")}</div></div>
        <div class="campo">Total de gols no jogo<div class="par">${numInput("tgMin", "mín")}${numInput("tgMax", "máx")}</div></div>
      </div>
      <div class="dica">Ex.: vitória por 1 gol de diferença = Vitória + saldo mín 1 e máx 1.</div>
      ${check("virada", "Foi de virada")}
      ${check("saiuAtras", "Saiu atrás no placar em algum momento")}
      ${check("sofreuVirada", "Sofreu virada")}
    </div>
    <div class="grupo-f">
      <h4>Gols e minutos</h4>
      <div class="campo">Gol de
        <select data-f="golLado"><option value="qualquer" ${F.golLado === "qualquer" ? "selected" : ""}>qualquer time</option><option value="pro" ${F.golLado === "pro" ? "selected" : ""}>${refN}</option><option value="contra" ${F.golLado === "contra" ? "selected" : ""}>adversário do ${refN}</option></select></div>
      <div class="campo">Minuto do gol (de · até)<div class="par">${numInput("minDe", "ex: 80")}${numInput("minAte", "ex: 90")}</div></div>
      <div class="campo">Período do gol<select data-f="perGol">${opcoesSelect(Object.entries(PERIODOS_GOL).map(([k, v]) => [k, v[0]]), F.perGol, "qualquer momento")}</select></div>
      <div class="campo">Gol decisivo<select data-f="golDec">${opcoesSelect([["resultado", "Definiu o resultado (vitória, derrota ou empate final)"], ["qualquer", "Gol da vitória ou da vaga no mata-mata"], ["vaga", "Decidiu a vaga no mata-mata (mesmo sem vencer)"]], F.golDec, "qualquer gol")}</select></div>
      <div class="campo" style="margin-top:8px">Gol marcado por${inputJog("artilheiro", "digite o nome do jogador")}</div>
      <div class="dica">Um gol aos 90+3 conta como minuto 90; use o período do gol para separar os acréscimos. Os minutos de 91 em diante são da prorrogação. Os gráficos de minutos nas Estatísticas seguem esses filtros.</div>
    </div>
    <div class="grupo-f">
      <h4>Quando</h4>
      <div class="campo">Anos (de · até)<div class="par"><input type="number" data-f="anoDe" data-tipo="num" placeholder="${Math.min(...anos)}" value="${F.anoDe ?? ""}"><input type="number" data-f="anoAte" data-tipo="num" placeholder="${Math.max(...anos)}" value="${F.anoAte ?? ""}"></div></div>
      <div class="campo">Mês</div>${marcas("meses", MESES_C.map((m, i) => [i + 1, m]))}
      <div class="campo" style="margin-top:10px">Dia do mês</div>${marcas("dias", Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]), "dias")}
      <div class="campo" style="margin-top:10px">Dia da semana</div>${marcas("dows", DIAS_C.map((d, i) => [i, d]))}
      <div class="campo" style="margin-top:10px">Período do dia<select data-f="periodo">${opcoesSelect([["Manhã", "Manhã (antes das 12h)"], ["Tarde", "Tarde (12h–17h59)"], ["Noite", "Noite (18h em diante)"], ["Sem horário", "Sem horário"]], F.periodo, "qualquer")}</select></div>
    </div>
    <div class="grupo-f">
      <h4>Competição</h4>
      <div class="campo">Campeonato${multi("camps", camps, "todos")}</div>
      <div class="par" style="margin-top:10px">
        <div class="campo">Mata-mata<select data-f="mm">${opcoesSelect([["sim", "Só mata-mata"], ["nao", "Sem mata-mata"]], F.mm, "todos")}</select></div>
        <div class="campo">Fase<select data-f="fase">${opcoesSelect(fases, F.fase, "qualquer")}</select></div>
      </div>
      <div class="campo">Classificação do ${refN} (jogos decisivos)<select data-f="classif">${opcoesSelect([["sim", "Classificou"], ["nao", "Foi eliminado"]], F.classif, "qualquer")}</select></div>
      <div class="campo">Como a vaga foi decidida<select data-f="criterio">${opcoesSelect(CRITERIOS.map(c => [c, c]), F.criterio, "qualquer")}</select></div>
      ${check("finais", "Só finais")}
      ${check("titulos", "Jogos que deram título")}
      ${check("penaltis", "Decidido nos pênaltis")}
    </div>
    <div class="grupo-f">
      <h4>Onde</h4>
      <div class="campo">Estádios${multiSel("estadios", ests, "adicionar estádio")}</div>
      <div class="campo">Cidades do estádio${multiSel("cidades", cids, "adicionar cidade")}</div>
      <div class="campo">Países${multiSel("paises", paises, "adicionar país")}</div>
      <div class="campo">Mando do ${refN}<select data-f="mando">${opcoesSelect([["casa", "Mandante"], ["fora", "Visitante"]], F.mando, "qualquer")}</select></div>
    </div>
    <div class="grupo-f">
      <h4>Adversário <small>— nos jogos sem o ${refN}, vale qualquer um dos dois times</small></h4>
      <div class="campo">Times${multiSel("advs", advOpc, "adicionar time")}</div>
      <div class="campo">Cidade do adversário${multiSel("advCidades", advCids, "adicionar cidade")}</div>
      <div class="campo">Estado ou país do adversário${multiSel("advLocais", advLocs, "adicionar estado ou país")}</div>
    </div>
    <div class="grupo-f">
      <h4>Em campo</h4>
      <div class="campo">Jogador em campo${inputJog("jogador", "digite o nome do jogador")}</div>
      <div class="campo">Técnico${inputJog("tecnico", "digite o nome do técnico", "dl-tecnicos")}</div>
      <div class="campo">Árbitros${multiSel("arbitros", arbs, "adicionar árbitro")}</div>
    </div>
    <div class="grupo-f">
      <h4>Outros</h4>
      ${check("historico", "★ Só jogos históricos")}
      ${check("comFotos", "Só jogos com fotos")}
      <div class="campo">Público mínimo${numInput("pubMin", "ex: 50000")}</div>
    </div>`;
}

function abrirGaveta() {
  montarGaveta();
  $("#gaveta").classList.add("aberta");
  $("#veu").classList.add("on");
}
function fecharGaveta() {
  $("#gaveta").classList.remove("aberta");
  $("#veu").classList.remove("on");
}

let espera = null;
function depois(fn, ms = 250) {
  clearTimeout(espera);
  espera = setTimeout(fn, ms);
}

function ligarEventos() {
  document.addEventListener("click", e => {
    const t = e.target;
    $$("details.multi[open]").forEach(d => { if (!d.contains(t)) d.open = false; });
    const fechaLb = t.closest("[data-fechar-lb]");
    if (fechaLb || t.id === "lightbox") { fecharLightbox(); return; }
    if (t.closest(".lb-ant")) { moverLb(-1); return; }
    if (t.closest(".lb-prox")) { moverLb(1); return; }
    if (t.closest("[data-fechar-gaveta]")) { fecharGaveta(); return; }
    if (t.closest("[data-fechar-modal]") || t.id === "modal") { fecharModal(); return; }
    if (t.closest("#abrir-gaveta")) { abrirGaveta(); return; }
    if (t.closest("#limpar") || t.closest("#limpar-gaveta")) {
      F = filtrosPadrao();
      aplicar();
      if ($("#gaveta").classList.contains("aberta")) montarGaveta();
      return;
    }
    const pes = t.closest("[data-pessoa]");
    if (pes) {
      const id = +pes.dataset.pessoa;
      F.pessoas = F.pessoas.includes(id) ? F.pessoas.filter(x => x !== id) : [...F.pessoas, id];
      if (F.pessoas.length < 2 && F.modo === "qualquer") F.modo = "todas";
      aplicar();
      return;
    }
    const esco = t.closest("[data-escopo]");
    if (esco) { F.escopo = esco.dataset.escopo; if (F.escopo !== "time") { F.time = null; F.ref = FLU; } aplicar(); return; }
    const tirar = t.closest("[data-tirar]");
    if (tirar) {
      const P = filtrosPadrao();
      const item = $("#barra-filtros")._ativos[+tirar.dataset.tirar];
      item[1].forEach(k => F[k] = P[k]);
      aplicar();
      return;
    }
    const frem = t.closest("[data-frem]");
    if (frem) {
      const k = frem.dataset.frem;
      const v = frem.dataset.tipo === "num" ? +frem.dataset.v : frem.dataset.v;
      F[k] = (F[k] || []).filter(x => x !== v);
      aplicar();
      remontarGaveta();
      return;
    }
    const fm = t.closest("[data-fm]");
    if (fm) {
      const k = fm.dataset.fm;
      const v = isNaN(+fm.dataset.v) ? fm.dataset.v : +fm.dataset.v;
      F[k] = F[k].includes(v) ? F[k].filter(x => x !== v) : [...F[k], v];
      fm.classList.toggle("on");
      const md = fm.closest(".multi");
      if (md) {
        const itens = [...md.querySelectorAll("input")].map(i => [isNaN(+i.dataset.v) ? i.dataset.v : +i.dataset.v, i.dataset.t]);
        md.querySelector("summary").textContent = resumoMulti(k, itens, md.dataset.vazio);
      }
      aplicar();
      return;
    }
    const aplicarEl = t.closest("[data-aplicar]");
    if (aplicarEl) {
      e.preventDefault();
      const patch = JSON.parse(aplicarEl.dataset.aplicar);
      if (!aplicarEl.dataset.manter) F = filtrosPadrao();
      Object.assign(F, patch);
      fecharModal(false);
      fecharLightbox();
      irPara(aplicarEl.dataset.aba || "jogos");
      return;
    }
    const capaB = t.closest("[data-capa]");
    if (capaB) { e.stopPropagation(); trocarCapa(+capaB.dataset.capa, +capaB.dataset.passo); return; }
    const expB = t.closest("[data-exportar]");
    if (expB) { e.stopPropagation(); exportarLembrancas(expB.dataset.exportar.split(",").map(Number), expB); return; }
    const foto = t.closest("[data-foto]");
    if (foto) {
      const ids = (foto.dataset.lista || foto.dataset.foto).split(",").map(Number);
      abrirLightbox(ids.map(i => S.fotos.get(i)).filter(Boolean), ids.indexOf(+foto.dataset.foto));
      return;
    }
    const jpes = t.closest("[data-jogpessoa]");
    if (jpes && estado.jogId != null) {
      const pid = +jpes.dataset.jogpessoa;
      estado.jogPessoas = !pid ? [] : estado.jogPessoas.includes(pid) ? estado.jogPessoas.filter(x => x !== pid) : [...estado.jogPessoas, pid];
      const topo = $("#modal").scrollTop;
      abrirJogador(estado.jogId, true);
      $("#modal").scrollTop = topo;
      return;
    }
    const jog = t.closest("[data-jogador]");
    if (jog) { e.stopPropagation(); abrirJogador(+jog.dataset.jogador); return; }
    const jg = t.closest("[data-jogo]");
    if (jg && !t.closest("a[target]")) { e.preventDefault(); fecharLightbox(); abrirJogo(+jg.dataset.jogo); return; }
    const ord = t.closest("[data-ordem]");
    if (ord) { estado.ordem = estado.ordem === "desc" ? "asc" : "desc"; renderAba(); return; }
    const th = t.closest("[data-col]");
    if (th) {
      const c = th.dataset.col;
      estado.expOrd = { col: c, asc: estado.expOrd.col === c ? !estado.expOrd.asc : c === "nome" };
      renderExplorador();
      return;
    }
    const dimLinha = t.closest("[data-dimk]");
    if (dimLinha) { aplicarDim(estado.dim, JSON.parse(dimLinha.dataset.dimk)); return; }
    const em = t.closest("[data-estmodo]");
    if (em) {
      const v = em.dataset.estmodo;
      if (v === "total") { F.estModo = "total"; estado.outroTime = false; }
      if (v === "flu") { F.estModo = "time"; F.ref = FLU; estado.outroTime = false; }
      if (v === "outro") { F.estModo = "time"; estado.outroTime = true; }
      aplicar();
      return;
    }
    const ea = t.closest("[data-estaba]");
    if (ea) { estado.estAba = ea.dataset.estaba; salvarHash(); renderAba(); return; }
    const gr = t.closest("[data-gran]");
    if (gr) { estado.granMin = gr.dataset.gran; renderAba(); return; }
    const lado = t.closest("[data-lado]");
    if (lado) { estado.lado = lado.dataset.lado; renderAba(); return; }
    if (t.closest("[data-gallimpar]")) { estado.galPessoas = []; renderAba(); return; }
    if (t.closest("[data-galso]")) { estado.galSo = !estado.galSo; renderAba(); return; }
    const gp = t.closest("[data-galpessoa]");
    if (gp) {
      const id = +gp.dataset.galpessoa;
      estado.galPessoas = estado.galPessoas.includes(id) ? estado.galPessoas.filter(x => x !== id) : [...estado.galPessoas, id];
      renderAba();
      return;
    }
  });

  document.addEventListener("change", e => {
    const t = e.target;
    if (t.id === "sel-modo") { F.modo = t.value; aplicar(); return; }
    if (t.dataset.fadd) {
      const k = t.dataset.fadd;
      if (t.value !== "") {
        const v = t.dataset.tipo === "num" ? +t.value : t.value;
        if (!(F[k] || []).includes(v)) F[k] = [...(F[k] || []), v];
      }
      aplicar();
      remontarGaveta();
      return;
    }
    if (t.id === "sel-pessoa") {
      const id = +t.value;
      if (id && !F.pessoas.includes(id)) F.pessoas = [...F.pessoas, id];
      aplicar();
      return;
    }
    if (t.id === "busca-em") { F.buscaEm = t.value; aplicar(); const b = $("#busca"); if (b) b.focus(); return; }
    if (t.id === "sel-time") { F.time = t.value ? +t.value : null; F.ref = F.time ?? FLU; aplicar(); return; }
    if (t.id === "sel-ref") { F.ref = t.value ? +t.value : FLU; aplicar(); return; }
    if (t.id === "sel-dim") { estado.dim = t.value; estado.expOrd = { col: null, asc: false }; renderExplorador(); return; }
    if (t.id === "gal-fam" || t.id === "gal-outros") {
      const id = +t.value;
      if (id && !estado.galPessoas.includes(id)) estado.galPessoas = [...estado.galPessoas, id];
      renderAba();
      return;
    }
    if (t.id === "gal-jogo") { estado.galJogo = t.value; renderAba(); return; }
    if (t.id === "gal-ano") { estado.galAno = t.value; renderAba(); return; }
    if (t.id === "sel-hall") { estado.hall = t.value; renderAba(); return; }
    if (t.id === "busca-jogador") {
      const id = rotuloParaJogador.get(t.value);
      if (id) { abrirJogador(id); t.value = ""; }
      return;
    }
    if (t.dataset.fj) {
      const id = rotuloParaJogador.get(t.value);
      F[t.dataset.fj] = id ?? null;
      if (!id) t.value = "";
      aplicar();
      return;
    }
    if (t.dataset.f) {
      const k = t.dataset.f;
      if (t.type === "checkbox") F[k] = t.checked;
      else if (t.type === "number") return;
      else if (t.dataset.tipo === "num") F[k] = t.value === "" ? (k === "ref" ? FLU : null) : +t.value;
      else F[k] = t.value;
      if (k === "ref") { if ($("#gaveta").classList.contains("aberta")) montarGaveta(); }
      aplicar();
    }
  });

  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "busca") { depois(() => { F.texto = t.value.trim(); salvarHash(); renderAba(); }); return; }
    if (t.dataset.f && t.type === "number") {
      depois(() => { F[t.dataset.f] = t.value === "" ? null : +t.value; aplicar(); }, 400);
    }
  });

  document.addEventListener("keydown", e => {
    if (!$("#lightbox").hidden) {
      if (e.key === "Escape") fecharLightbox();
      if (e.key === "ArrowLeft") moverLb(-1);
      if (e.key === "ArrowRight") moverLb(1);
      return;
    }
    if (e.key === "Escape") { fecharModal(); fecharGaveta(); }
  });

  $$("#abas a").forEach(a => a.addEventListener("click", e => { e.preventDefault(); irPara(a.dataset.aba); }));
  $(".marca").addEventListener("click", e => { e.preventDefault(); irPara("lembrancas"); });
  window.addEventListener("popstate", lerHash);
}

function renderJogos() {
  const lista = filtrados();
  const r = resumo(lista);
  const ord = estado.ordem === "desc" ? [...lista].reverse() : lista;
  $("#conteudo").innerHTML = `
    <div class="cabeca">
      <div><h1>Jogos</h1><p>${tituloQuem()}</p></div>
      <div class="ordenar">${modoTotal() ? `<span><b>${r.j}</b> jogo${r.j === 1 ? "" : "s"}</span>` : resumoTexto(r)} <button class="btn" data-ordem>${estado.ordem === "desc" ? "Mais recentes primeiro ↓" : "Mais antigos primeiro ↑"}</button></div>
    </div>
    ${lista.length ? `<div class="lista-jogos">${ord.map(g => linhaJogo(g, modoTotal() ? null : F.ref)).join("")}</div>` : `<div class="vazio">Nenhum jogo com esses filtros.</div>`}`;
}

function tituloQuem() {
  const nomes = F.pessoas.map(nomePessoa);
  let q = "Toda a família";
  if (nomes.length === 1) q = nomes[0] + (F.modo === "so" ? " (sem mais ninguém da família)" : "");
  if (nomes.length > 1) q = nomes.slice(0, -1).join(", ") + " e " + nomes.at(-1) + ({ todas: " — juntos", qualquer: " — qualquer um", so: " — só eles" }[F.modo]);
  const esc0 = { todos: "", ref: ` · jogos do ${nt(F.ref)}`, outros: ` · jogos sem o ${nt(F.ref)}`, time: F.time ? ` · jogos do ${nt(F.time)}` : "" }[F.escopo];
  return esc(q + esc0);
}

function resumoTexto(r) {
  return `<span><b>${r.j}</b> jogo${r.j === 1 ? "" : "s"}${r.n ? ` · <span class="vedd"><span class="v">${r.V}V</span><span class="e">${r.E}E</span><span class="d">${r.D}D</span></span> · ${pct(r.aprov)}` : ""}</span>`;
}

function barraL(nome, valor, max, extra = "", cls = "bg", attrs = "", pos = null) {
  const w = max ? (valor / max) * 100 : 0;
  return `<div class="barra-l ${pos != null ? "com-pos" : ""}">${pos != null ? `<span class="pos">${pos}º</span>` : ""}<span class="nm ${attrs ? "clic" : ""}" ${attrs} title="${esc(nome.replace(/<[^>]+>/g, ""))}">${nome}</span><div class="trilho"><span class="${cls}" style="width:${w}%"></span></div><span class="vl">${valor}${extra}</span></div>`;
}
function barraVED(nome, o, max, attrs = "", pos = null) {
  const t = o.V + o.E + o.D;
  const f = x => max ? (x / max) * 100 : 0;
  return `<div class="barra-l ${pos != null ? "com-pos" : ""}">${pos != null ? `<span class="pos">${pos}º</span>` : ""}<span class="nm ${attrs ? "clic" : ""}" ${attrs} title="${esc(nome.replace(/<[^>]+>/g, ""))}">${nome}</span><div class="trilho"><span class="bv" style="width:${f(o.V)}%"></span><span class="be" style="width:${f(o.E)}%"></span><span class="bd" style="width:${f(o.D)}%"></span>${o.outros ? `<span style="width:${f(o.outros)}%;background:#cfc7ba"></span>` : ""}</div><span class="vl">${t + (o.outros || 0)}</span></div>`;
}
function aplicarAttr(patch, aba = "jogos", manter = true) {
  return `data-aplicar='${esc(JSON.stringify(patch))}' data-aba="${aba}" ${manter ? 'data-manter="1"' : ""}`;
}

function posicoes(vals) {
  const p = [];
  vals.forEach((v, i) => p.push(i > 0 && v === vals[i - 1] ? p[i - 1] : i + 1));
  return p;
}
function contar(itens, fn) {
  const m = new Map();
  for (const o of itens) {
    for (const k of [].concat(fn(o))) {
      if (k == null) continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}
function agrupar(lista, fn) {
  const m = new Map();
  for (const g of lista) {
    for (const k of [].concat(fn(g))) {
      if (k == null) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(g);
    }
  }
  return [...m];
}
function listaRank(itens, rotulo, attrs, cls = "bg", vazio = "Nada aqui.") {
  if (!itens.length) return `<div class="vazio">${vazio}</div>`;
  const ps = posicoes(itens.map(x => x[1]));
  return `<div class="barras rolagem-lista">${itens.map(([k, n], i) => barraL(rotulo(k), n, itens[0][1], "", cls, attrs ? attrs(k) : "", ps[i])).join("")}</div>`;
}
function listaVED(grupos, rotulo, attrs, total, vazio = "Nada aqui.") {
  if (!grupos.length) return `<div class="vazio">${vazio}</div>`;
  const dados = grupos.map(([k, js]) => [k, resumoVED(js)]).sort((a, b) => b[1].t - a[1].t);
  const ps = posicoes(dados.map(d => d[1].t));
  const max = dados[0][1].t;
  return `<div class="barras rolagem-lista">${dados.map(([k, o], i) => total
    ? barraL(rotulo(k), o.t, max, "", "bg", attrs ? attrs(k) : "", ps[i])
    : barraVED(rotulo(k), o, max, attrs ? attrs(k) : "", ps[i])).join("")}</div>`;
}
function resumoVED(js) {
  const o = { V: 0, E: 0, D: 0, outros: 0 };
  for (const g of js) o[resultado(g) || "outros"]++;
  o.t = o.V + o.E + o.D + o.outros;
  return o;
}
const bloco = (titulo, html) => `<div><h2 class="h2b">${titulo}</h2><div class="cartao pad">${html}</div></div>`;
const rotJog = id => `${S.jogadores.get(id)?.hist ? '<span class="estrela">★</span> ' : ""}${esc(nomeJog(id))}`;
const attrJog = id => `data-jogador="${id}"`;

function modoTotal() {
  return F.escopo === "todos" || F.escopo === "outros" || (F.escopo === "time" && F.time == null);
}
function listaEstat() {
  const base = filtrados();
  return modoTotal() ? base : base.filter(g => rel(g));
}
function patchEst(p) {
  return p;
}

function renderEstat() {
  const total = modoTotal();
  const R = F.ref;
  const refN = esc(nt(R));
  const topo = `
    <div class="cabeca centro"><div><h1>Estatísticas</h1><p>${tituloQuem()}</p></div></div>`;
  const lista = listaEstat();
  if (!lista.length) {
    $("#conteudo").innerHTML = topo + `<div class="vazio">Nenhum jogo com esses filtros.</div>`;
    return;
  }
  const r = resumo(lista);
  const ests = new Set(lista.map(g => g.est?.id).filter(Boolean));
  const timesVistos = new Set(lista.flatMap(g => [g.m, g.v]));
  const advs = new Set(lista.map(g => rel(g)?.adv).filter(x => x != null));
  const pubs = lista.map(g => g.pub).filter(x => x);
  const somaPub = pubs.reduce((a, b) => a + b, 0);
  const nFotos = lista.reduce((s, g) => s + g.fotos.length, 0);
  const totalGols = lista.reduce((s, g) => s + (g.gm ?? 0) + (g.gv ?? 0), 0);
  const dec = x => x.toFixed(2).replace(".", ",");

  const gols = [];
  for (const g of lista) for (const x of golsVisiveis(g)) gols.push({ g, x, pro: x.time === R });
  const golsMin = gols.filter(o => o.x.min != null);
  const gran = estado.granMin;
  const contaB = bucketsMin(gran).map(([lb, fn]) => {
    const em = golsMin.filter(o => fn(o.x));
    return { lb, t: em.length, pro: em.filter(o => o.pro).length, contra: em.filter(o => !o.pro).length };
  });
  const maxB = Math.max(1, ...contaB.map(c => c.t));
  const mostraLb = lb => gran !== "1" || isNaN(+lb) || +lb % 5 === 0 || lb === "1";
  const graficoMin = `<div class="colunas ${gran === "tempos" ? "largas" : gran === "1" ? "densas minuto" : "densas"}">${contaB.map(c => {
    const pilha = total
      ? (c.t ? `<span style="flex:${c.t};background:var(--grena)"></span>` : "")
      : `${c.pro ? `<span style="flex:${c.pro};background:var(--v)"></span>` : ""}${c.contra ? `<span style="flex:${c.contra};background:var(--d)"></span>` : ""}`;
    return `<div class="coluna" title="${c.lb}: ${total ? c.t + " gols" : `${c.pro} do ${refN}, ${c.contra} contra`}"><div class="barra-area"><span class="n">${c.t ? (gran === "tempos" ? `${c.t} <span class="pct">${pct(c.t / Math.max(1, golsMin.length))}</span>` : c.t) : ""}</span><div class="pilha" style="height:${(c.t / maxB) * 100}%">${pilha}</div></div><span class="lb">${mostraLb(c.lb) ? c.lb : ""}</span></div>`;
  }).join("")}</div>
    <div class="legenda">${total ? "" : `<span><i style="background:var(--v)"></i>Gols do ${refN}</span><span><i style="background:var(--d)"></i>Gols contra o ${refN}</span>`}${golsMin.length < gols.length ? `<span>${gols.length - golsMin.length} gol(s) sem minuto registrado</span>` : ""}</div>
    <div class="rolagem" style="margin-top:14px"><table class="tab"><tr><th>Faixa</th>${FAIXAS_GOL.map(f => `<th class="num">${f[0]}</th>`).join("")}</tr>
    ${total
      ? `<tr><td>Gols</td>${FAIXAS_GOL.map(([, fn]) => `<td class="num">${golsMin.filter(o => fn(o.x)).length}</td>`).join("")}</tr>`
      : `<tr><td>Do ${refN}</td>${FAIXAS_GOL.map(([, fn]) => `<td class="num">${golsMin.filter(o => o.pro && fn(o.x)).length}</td>`).join("")}</tr>
         <tr><td>Contra</td>${FAIXAS_GOL.map(([, fn]) => `<td class="num">${golsMin.filter(o => !o.pro && fn(o.x)).length}</td>`).join("")}</tr>`}</table></div>`;

  const semContra = gols.filter(o => !o.x.contra && o.x.jog);
  const escalados = [];
  for (const g of lista) for (const [t, ids] of g.escal) for (const id of ids) escalados.push({ t, id });
  const tecnicos = [];
  for (const g of lista) for (const [t, id] of g.tecs) tecnicos.push({ t, id });
  const ordJ = arr => arr.sort((a, b) => b[1] - a[1] || nomeJog(a[0]).localeCompare(nomeJog(b[0]), "pt-BR"));

  const listasJog = total
    ? `<div class="secao grade g2">
        ${bloco("Artilheiros", listaRank(ordJ(contar(semContra, o => o.x.jog)), rotJog, attrJog, "bvd", "Nenhum gol aqui."))}
        ${bloco("Quem mais jogou", listaRank(ordJ(contar(escalados, o => o.id)), rotJog, attrJog, "bg", "Sem escalações registradas."))}
      </div>`
    : `<div class="secao grade g2">
        ${bloco(`Artilheiros do ${refN}`, listaRank(ordJ(contar(semContra.filter(o => o.pro), o => o.x.jog)), rotJog, attrJog, "bvd", `Sem gols do ${refN} aqui.`))}
        ${bloco("Artilheiros adversários", listaRank(ordJ(contar(semContra.filter(o => !o.pro), o => o.x.jog)), rotJog, attrJog, "bd", "Nenhum gol adversário aqui."))}
        ${bloco(`Quem mais jogou pelo ${refN}`, listaRank(ordJ(contar(escalados.filter(o => o.t === R), o => o.id)), rotJog, attrJog, "bg", "Sem escalações registradas."))}
        ${bloco("Adversários que mais enfrentaram", listaRank(ordJ(contar(escalados.filter(o => o.t !== R), o => o.id)), rotJog, attrJog, "bg", "Sem escalações registradas."))}
      </div>`;

  const porAno = new Map();
  for (const g of lista) {
    if (!porAno.has(g.ano)) porAno.set(g.ano, { V: 0, E: 0, D: 0, outros: 0 });
    porAno.get(g.ano)[(total ? null : resultado(g)) || "outros"]++;
  }
  const anos = [];
  const a0 = Math.min(...porAno.keys()), a1 = Math.max(...porAno.keys());
  for (let a = a0; a <= a1; a++) anos.push([a, porAno.get(a) || { V: 0, E: 0, D: 0, outros: 0 }]);
  const maxAno = Math.max(1, ...anos.map(([, o]) => o.V + o.E + o.D + o.outros));
  const graficoAnos = `<div class="colunas ${anos.length > 20 ? "densas" : ""}">${anos.map(([a, o]) => {
    const t = o.V + o.E + o.D + o.outros;
    const ap = o.V + o.E + o.D ? " · " + Math.round(((3 * o.V + o.E) / (3 * (o.V + o.E + o.D))) * 100) + "%" : "";
    const cor = total ? "var(--grena)" : "#cfc7ba";
    return `<div class="coluna" title="${a}: ${t} jogos${total ? "" : ` · ${o.V}V ${o.E}E ${o.D}D${ap}`}" ${t ? aplicarAttr(patchEst({ anoDe: a, anoAte: a })) : ""} style="cursor:${t ? "pointer" : "default"}"><div class="barra-area"><span class="n">${t || ""}</span><div class="pilha" style="height:${(t / maxAno) * 100}%">${o.V ? `<span style="flex:${o.V};background:var(--v)"></span>` : ""}${o.E ? `<span style="flex:${o.E};background:var(--e)"></span>` : ""}${o.D ? `<span style="flex:${o.D};background:var(--d)"></span>` : ""}${o.outros ? `<span style="flex:${o.outros};background:${cor}"></span>` : ""}</div></div><span class="lb">${a}</span></div>`;
  }).join("")}</div>
    <div class="legenda">${total ? "" : `<span><i style="background:var(--v)"></i>Vitórias</span><span><i style="background:var(--e)"></i>Empates</span><span><i style="background:var(--d)"></i>Derrotas</span>`}<span>Clique num ano para ver os jogos</span></div>`;

  const placar = g => {
    if (g.gm == null || g.gv == null) return null;
    if (total) return `${Math.max(g.gm, g.gv)} × ${Math.min(g.gm, g.gv)}`;
    const x = rel(g);
    return `${x.pro} × ${x.contra}`;
  };
  const attrPlacar = total ? null : k => { const [a, b] = k.split(" × ").map(Number); return aplicarAttr(patchEst({ gpMin: a, gpMax: a, gcMin: b, gcMax: b })); };

  const listasGrupo = `<div class="secao grade g3">
      ${bloco("Placares", listaVED(agrupar(lista, placar), k => k, attrPlacar, total))}
      ${bloco(total ? "Times mais vistos" : "Adversários", total
        ? listaVED(agrupar(lista, g => [g.m, g.v]), k => esc(nt(k)), k => aplicarAttr({ escopo: "time", time: k }), true)
        : listaVED(agrupar(lista, g => rel(g).adv), k => esc(nt(k)), k => aplicarAttr(patchEst({ escopo: "time", time: k })), false))}
      ${bloco("Estádios", listaVED(agrupar(lista, g => g.est?.id), k => esc(S.estadios.get(k)?.curto), k => aplicarAttr(patchEst({ estadio: k })), total))}
      ${bloco("Campeonatos", listaVED(agrupar(lista, g => g.campId), k => esc(S.camps.get(k)), k => aplicarAttr(patchEst({ camps: [k] })), total))}
      ${bloco("Árbitros", listaVED(agrupar(lista, g => g.arb), k => esc(S.arbs.get(k)), k => aplicarAttr(patchEst({ arbitro: k })), total))}
      ${bloco("Técnicos", listaRank(ordJ(contar(total ? tecnicos : tecnicos.filter(o => o.t === R), o => o.id)), rotJog, attrJog, "bg", "Sem técnicos registrados."))}
      ${bloco("Dias da semana", listaVED(agrupar(lista, g => g.dow), k => cap(DIAS[k]), k => aplicarAttr(patchEst({ dows: [k] })), total))}
      ${bloco("Meses", listaVED(agrupar(lista, g => g.mes), k => cap(MESES[k - 1]), k => aplicarAttr(patchEst({ meses: [k] })), total))}
      ${bloco("Dias do mês", listaVED(agrupar(lista, g => g.dia), k => `Dia ${k}`, k => aplicarAttr(patchEst({ dias: [k] })), total))}
    </div>`;

  const familia = FAMILIA.filter(p => !F.pessoas.includes(p.id)).map(p => {
    const js = lista.filter(g => g.pres.has(p.id));
    return { p, js, o: resumo(js) };
  }).filter(x => x.js.length).sort((a, b) => b.js.length - a.js.length);
  const juntoCom = F.pessoas.map(nomePessoa).map(esc).join(" e ");
  const psFam = posicoes(familia.map(x => x.js.length));
  const colJuntos = F.pessoas.length > 0;
  const thJuntos = colJuntos ? `<th class="num" title="Em quantos dos ${lista.length} jogos de ${juntoCom} essa pessoa também estava">% juntos</th>` : "";
  const tdJuntos = js => colJuntos ? `<td class="num">${(js.length / Math.max(1, lista.length) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</td>` : "";
  const tabelaFamilia = total
    ? `<table class="tab"><tr><th class="num">#</th><th>Pessoa</th><th class="num">Jogos</th>${thJuntos}<th class="num">Gols vistos</th><th class="num">Estádios</th><th class="num">Times vistos</th></tr>
      ${familia.map(({ p, js }, i) => `<tr class="clic" ${aplicarAttr({ pessoas: [p.id] }, "estatisticas")}><td class="num pos">${psFam[i]}º</td><td class="pessoa-td">${ini(p.id)} ${esc(p.nome)}</td><td class="num"><b>${js.length}</b></td>${tdJuntos(js)}<td class="num">${js.reduce((s, g) => s + (g.gm ?? 0) + (g.gv ?? 0), 0)}</td><td class="num">${new Set(js.map(g => g.est?.id).filter(Boolean)).size}</td><td class="num">${new Set(js.flatMap(g => [g.m, g.v])).size}</td></tr>`).join("")}</table>`
    : `<table class="tab"><tr><th class="num">#</th><th>Pessoa</th><th class="num">Jogos</th>${thJuntos}<th class="num">V</th><th class="num">E</th><th class="num">D</th><th class="num">Aprov.</th><th class="num">Gols pró</th><th class="num">Gols contra</th></tr>
      ${familia.map(({ p, js, o }, i) => `<tr class="clic" ${aplicarAttr({ pessoas: [p.id] }, "estatisticas")}><td class="num pos">${psFam[i]}º</td><td class="pessoa-td">${ini(p.id)} ${esc(p.nome)}</td><td class="num"><b>${js.length}</b></td>${tdJuntos(js)}<td class="num" style="color:var(--v)">${o.V}</td><td class="num" style="color:var(--e)">${o.E}</td><td class="num" style="color:var(--d)">${o.D}</td><td class="num"><b>${pct(o.aprov)}</b></td><td class="num">${o.gp}</td><td class="num">${o.gc}</td></tr>`).join("")}</table>`;
  const familiaAprov = total ? "" : (() => {
    const ord = familia.filter(x => x.o.n).sort((a, b) => b.o.aprov - a.o.aprov || b.js.length - a.js.length);
    const ps = posicoes(ord.map(x => Math.round(x.o.aprov * 1000)));
    return bloco(`Pé-quente: aproveitamento do ${refN} com cada um`, `<div class="barras rolagem-lista">${ord.map((x, i) => barraL(`${esc(x.p.nome)} <span class="meta">· ${x.o.n} jogos</span>`, Math.round(x.o.aprov * 100), 100, "%", "bvd", aplicarAttr({ pessoas: [x.p.id] }, "estatisticas"), ps[i])).join("")}</div>`);
  })();

  const kpis = total
    ? `<div class="kpi destaque"><div class="val">${r.j}</div><div class="nome">Jogos</div></div>
       <div class="kpi"><div class="val">${totalGols}</div><div class="nome">Gols</div><div class="sub">${dec(totalGols / r.j)} por jogo</div></div>
       <div class="kpi"><div class="val">${timesVistos.size}</div><div class="nome">Times vistos</div></div>
       <div class="kpi"><div class="val">${ests.size}</div><div class="nome">Estádios</div></div>
       <div class="kpi"><div class="val">${new Set(lista.map(g => g.campId)).size}</div><div class="nome">Campeonatos</div></div>
       <div class="kpi"><div class="val">${lista.filter(g => g.mm).length}</div><div class="nome">Mata-matas</div></div>
       <div class="kpi"><div class="val">${pubs.length ? milhar(Math.round(somaPub / pubs.length)) : "–"}</div><div class="nome">Público médio</div><div class="sub">${milhar(somaPub)} no total</div></div>
       <div class="kpi"><div class="val">${nFotos}</div><div class="nome">Fotos</div></div>`
    : `<div class="kpi destaque"><div class="val">${r.j}</div><div class="nome">Jogos</div></div>
       <div class="kpi"><div class="val" style="color:var(--v)">${r.V}</div><div class="nome">Vitórias</div><div class="sub">${r.n ? pct(r.V / r.n) : "–"} dos jogos</div></div>
       <div class="kpi"><div class="val" style="color:var(--e)">${r.E}</div><div class="nome">Empates</div></div>
       <div class="kpi"><div class="val" style="color:var(--d)">${r.D}</div><div class="nome">Derrotas</div></div>
       <div class="kpi"><div class="val">${pct(r.aprov)}</div><div class="nome">Aproveitamento</div><div class="sub">pontos ganhos / possíveis</div></div>
       <div class="kpi"><div class="val">${r.gp}</div><div class="nome">Gols pró</div><div class="sub">${r.n ? dec(r.gp / r.n) : "–"} por jogo</div></div>
       <div class="kpi"><div class="val">${r.gc}</div><div class="nome">Gols contra</div><div class="sub">${r.n ? dec(r.gc / r.n) : "–"} por jogo</div></div>
       <div class="kpi"><div class="val">${r.gp - r.gc > 0 ? "+" : ""}${r.gp - r.gc}</div><div class="nome">Saldo</div></div>
       <div class="kpi"><div class="val">${advs.size}</div><div class="nome">Adversários</div></div>
       <div class="kpi"><div class="val">${ests.size}</div><div class="nome">Estádios</div></div>
       <div class="kpi"><div class="val">${pubs.length ? milhar(Math.round(somaPub / pubs.length)) : "–"}</div><div class="nome">Público médio</div><div class="sub">${milhar(somaPub)} no total</div></div>
       <div class="kpi"><div class="val">${nFotos}</div><div class="nome">Fotos</div></div>`;

  const top3 = (arr, rot, attrs, cls) => arr.length ? listaRank(arr.slice(0, 3), rot, attrs, cls) : `<div class="vazio">Nada aqui.</div>`;
  const artBase = total ? semContra : semContra.filter(o => o.pro);
  const jogBase = total ? escalados : escalados.filter(o => o.t === R);
  const estTop = agrupar(lista, g => g.est?.id).map(([k, js]) => [k, js.length]).sort((a, b) => b[1] - a[1]);
  const graficoGranMin = `<div class="segmentado">
        <button data-gran="5" class="${estado.granMin === "5" ? "on" : ""}">De 5 em 5</button>
        <button data-gran="tempos" class="${estado.granMin === "tempos" ? "on" : ""}">Por tempo</button>
        <button data-gran="1" class="${estado.granMin === "1" ? "on" : ""}">Minuto a minuto</button>
      </div>`;
  const tecsLista = arr => listaRank(ordJ(contar(arr, o => o.id)), rotJog, attrJog, "bg", "Sem técnicos registrados.");
  const tabelaFam = bloco(F.pessoas.length ? `Quem mais foi junto com ${juntoCom}` : total ? "A família na arquibancada" : `A família nos jogos do ${refN}`,
    familia.length ? `<div class="rolagem rolagem-lista">${tabelaFamilia}</div>` : `<div class="vazio">Ninguém mais da família estava nesses jogos.</div>`);

  const ABAS_EST = [
    ["resumo", "Resumo", () => `
      <div class="kpis">${kpis}</div>
      <div class="secao"><h2>Ao longo dos anos</h2><div class="cartao pad">${graficoAnos}</div></div>
      <div class="secao grade g3">
        ${bloco(total ? "Artilheiros" : `Artilheiros do ${refN}`, top3(ordJ(contar(artBase, o => o.x.jog)), rotJog, attrJog, "bvd"))}
        ${bloco(total ? "Quem mais jogou" : `Quem mais jogou pelo ${refN}`, top3(ordJ(contar(jogBase, o => o.id)), rotJog, attrJog, "bg"))}
        ${bloco("Estádios", top3(estTop, k => esc(S.estadios.get(k)?.curto), k => aplicarAttr(patchEst({ estadio: k })), "bg"))}
      </div>`],
    ["gols", "Gols, placares e campeonatos", () => `
      <div class="secao"><h2>Gols minuto a minuto <small>${gols.length} gols${F.artilheiro != null ? " de " + esc(nomeJog(F.artilheiro)) : ""}</small><span style="margin-left:auto">${graficoGranMin}</span></h2><div class="cartao pad">${graficoMin}</div></div>
      <div class="secao grade g3">
        ${bloco("Placares", listaVED(agrupar(lista, placar), k => k, attrPlacar, total))}
        ${bloco("Gols por jogo", listaVED(agrupar(lista, g => g.gm == null ? null : (g.gm ?? 0) + (g.gv ?? 0)), k => `${k} gol${k === 1 ? "" : "s"}`, k => aplicarAttr(patchEst({ tgMin: k, tgMax: k })), total))}
        ${bloco("Campeonatos", listaVED(agrupar(lista, g => g.campId), k => esc(S.camps.get(k)), k => aplicarAttr(patchEst({ camps: [k] })), total))}
      </div>`],
    ["jogadores", "Jogadores, técnicos e árbitros", () => `
      ${listasJog}
      <div class="secao grade g2">
        ${total ? bloco("Técnicos", tecsLista(tecnicos)) : bloco(`Técnicos do ${refN}`, tecsLista(tecnicos.filter(o => o.t === R))) + bloco("Técnicos adversários", tecsLista(tecnicos.filter(o => o.t !== R)))}
        ${bloco("Árbitros", listaVED(agrupar(lista, g => g.arb), k => esc(S.arbs.get(k)), k => aplicarAttr(patchEst({ arbitro: k })), total))}
      </div>`],
    ["lugares", "Adversários e lugares", () => `
      <div class="secao grade g2">
        ${bloco(total ? "Times mais vistos" : "Adversários", total
          ? listaVED(agrupar(lista, g => [g.m, g.v]), k => esc(nt(k)), k => aplicarAttr({ escopo: "time", time: k }), true)
          : listaVED(agrupar(lista, g => rel(g).adv), k => esc(nt(k)), k => aplicarAttr(patchEst({ escopo: "time", time: k })), false))}
        ${bloco("Estádios", listaVED(agrupar(lista, g => g.est?.id), k => esc(S.estadios.get(k)?.curto), k => aplicarAttr(patchEst({ estadio: k })), total))}
        ${bloco("Cidades dos estádios", listaVED(agrupar(lista, g => g.est?.cidade?.id), k => esc(cidadeTxt(S.cidades.get(k))), k => aplicarAttr(patchEst({ cidade: k })), total))}
        ${bloco(total ? "Cidades dos times" : "Cidades dos adversários", listaVED(agrupar(lista, g => total ? [...new Set([S.times.get(g.m)?.cidade?.id, S.times.get(g.v)?.cidade?.id].filter(x => x != null))] : S.times.get(rel(g).adv)?.cidade?.id ?? null), k => esc(cidadeTxt(S.cidades.get(k))), null, total))}
      </div>`],
    ["calendario", "Calendário", () => `
      <div class="secao"><h2>Ao longo dos anos</h2><div class="cartao pad">${graficoAnos}</div></div>
      <div class="secao grade g3">
        ${bloco("Meses", listaVED(agrupar(lista, g => g.mes), k => cap(MESES[k - 1]), k => aplicarAttr(patchEst({ meses: [k] })), total))}
        ${bloco("Dias do mês", listaVED(agrupar(lista, g => g.dia), k => `Dia ${k}`, k => aplicarAttr(patchEst({ dias: [k] })), total))}
        ${bloco("Dias da semana", listaVED(agrupar(lista, g => g.dow), k => cap(DIAS[k]), k => aplicarAttr(patchEst({ dows: [k] })), total))}
        ${bloco("Período do dia", listaVED(agrupar(lista, g => periodo(g)), k => esc(k), k => aplicarAttr(patchEst({ periodo: k })), total))}
        ${bloco("Horário", listaVED(agrupar(lista, g => g.hora || null), k => esc(k), null, total))}
        ${bloco("Décadas", listaVED(agrupar(lista, g => Math.floor(g.ano / 10) * 10), k => `Anos ${k}`, k => aplicarAttr(patchEst({ anoDe: k, anoAte: k + 9 })), total))}
      </div>`],
    ["matamata", "Mata-mata", () => secaoMataMata(lista, total) || `<div class="vazio">Nenhum jogo de mata-mata com esses filtros.</div>`],
    ["familia", "Família", () => `<div class="secao">${tabelaFam}</div>`],
    ["curiosidades", "Curiosidades", () => `<div class="secao">${curiosidades(lista, total)}</div>`],
    ["explorador", "Personalizar", () => `<div class="secao" id="explorador"></div>`]
  ];
  if (!ABAS_EST.some(a => a[0] === estado.estAba)) estado.estAba = "resumo";
  const atual = ABAS_EST.find(a => a[0] === estado.estAba);
  $("#conteudo").innerHTML = topo + `
    <nav class="sub-abas" aria-label="Seções das estatísticas">${ABAS_EST.map(([k, nome], i) => `${i === 4 ? `<span class="quebra"></span>` : ""}<button data-estaba="${k}" class="${k === estado.estAba ? "on" : ""}">${nome}</button>`).join("")}</nav>
    <div class="est-painel">${atual[2]()}</div>`;
  if (estado.estAba === "explorador") renderExplorador();
}

function tabelaTimesDec(js, vazio) {
  if (!js.length) return `<div class="vazio">${vazio}</div>`;
  const m = new Map();
  for (const g of js) {
    for (const t of [g.m, g.v]) {
      if (!m.has(t)) m.set(t, { n: 0, c: 0 });
      const o = m.get(t);
      o.n++;
      if (g.mm.classif === t) o.c++;
    }
  }
  const linhas = [...m].sort((a, b) => b[1].c - a[1].c || (a[1].n - a[1].c) - (b[1].n - b[1].c) || nt(a[0]).localeCompare(nt(b[0]), "pt-BR"));
  const ps = posicoes(linhas.map(([, o]) => o.c));
  return `<div class="rolagem-lista"><table class="tab compacta">
    <tr><th class="num">#</th><th>Time</th><th class="num" title="Decisões disputadas">Disput.</th><th class="num" title="Classificou">Class.</th><th class="num" title="Eliminado">Elim.</th></tr>
    ${linhas.map(([t, o], i) => `<tr class="clic" ${aplicarAttr({ escopo: "time", time: t, mm: "sim" })}><td class="num pos">${ps[i]}º</td><td>${esc(nt(t))}</td><td class="num">${o.n}</td><td class="num" style="color:var(--v)"><b>${o.c}</b></td><td class="num" style="color:var(--d)">${o.n - o.c}</td></tr>`).join("")}
  </table></div>`;
}

function secaoMataMata(lista, total) {
  const R = F.ref;
  const refN = esc(nt(R));
  const mm = lista.filter(g => g.mm);
  if (!mm.length) return "";
  const dec = mm.filter(g => g.mm.classif != null);
  const como = g => comoDecidiu(g) || "Não informado";
  const pens = dec.filter(g => g.mm.decisao === "Pênaltis");
  const kpi = (v, n, sub = "", attrs = "") => `<div class="kpi" ${attrs} ${attrs ? 'style="cursor:pointer"' : ""}><div class="val">${v}</div><div class="nome">${n}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  const tagCl = g => total
    ? `<span class="tag-lado outro">${esc(nt(g.mm.classif))}</span>`
    : g.mm.classif === R ? `<span class="tag-lado pelo">Classificou</span>` : `<span class="tag-lado contra">Eliminado</span>`;
  const tabelaDec = (js, vazio) => js.length ? `<div class="rolagem-lista"><table class="tab">
      <tr><th>Data</th><th>Competição</th><th>Jogo</th><th>Decisão</th><th>${total ? "Classificado" : ""}</th></tr>
      ${[...js].reverse().map(g => `<tr class="clic" data-jogo="${g.id}"><td style="white-space:nowrap">${dataJogo(g)}</td><td class="meta">${esc(g.camp)}<br>${esc(g.mm.fase)}</td><td>${placarCurto(g)}</td><td class="meta">${como(g)}</td><td>${tagCl(g)}</td></tr>`).join("")}
    </table></div>` : `<div class="vazio">${vazio}</div>`;
  if (total) {
    return `<div class="secao"><h2>Mata-mata <small>${mm.length} jogos de mata-mata, ${dec.length} decisivos</small></h2>
      <div class="kpis">
        ${kpi(mm.length, "Jogos de mata-mata", "", aplicarAttr({ mm: "sim" }))}
        ${kpi(dec.length, "Jogos decisivos", "volta ou jogo único")}
        ${kpi(mm.filter(ehFinal).length, "Jogos de final", "", aplicarAttr({ finais: true }))}
        ${kpi(lista.filter(deuTitulo).length, "Jogos que deram título", "finais e jogos sem final", aplicarAttr({ titulos: true }))}
        ${kpi(pens.length, "Decididos nos pênaltis", "", aplicarAttr({ penaltis: true }))}
        ${kpi(dec.filter(g => g.mm.decisao === "Prorrogação").length, "Decididos na prorrogação")}
      </div>
      <div class="grade g2" style="margin-top:20px">
        ${bloco(`Classificações em jogos decisivos <small class="meta">por time</small>`, tabelaTimesDec(dec, "Nenhum jogo decisivo aqui."))}
        ${bloco(`Classificações nos pênaltis <small class="meta">por time</small>`, tabelaTimesDec(pens, "Nenhuma disputa de pênaltis aqui."))}
      </div>
      <div class="grade g2" style="margin-top:24px">
        ${bloco(`Disputas de pênaltis <small class="meta">${pens.length}</small>`, tabelaDec(pens, "Nenhuma disputa de pênaltis aqui."))}
        ${bloco(`Todas as decisões <small class="meta">${dec.length}</small>`, tabelaDec(dec, "Nenhum jogo decisivo aqui."))}
      </div></div>`;
  }
  const cls = dec.filter(g => g.mm.classif === R);
  const finaisDec = dec.filter(ehFinal);
  const finaisGanhas = finaisDec.filter(g => g.mm.classif === R);
  const pensGanhos = pens.filter(g => g.mm.classif === R);
  const grupoTab = (fn, rotulo, attrs) => {
    const linhas = agrupar(dec, fn).map(([k, js]) => [k, js.length, js.filter(g => g.mm.classif === R).length])
      .sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    if (!linhas.length) return `<div class="vazio">Nada aqui.</div>`;
    const ps = posicoes(linhas.map(l => l[1]));
    return `<div class="rolagem-lista"><table class="tab compacta">
      <tr><th class="num">#</th><th></th><th class="num" title="Decisões">Dec.</th><th class="num" title="Classificou">Class.</th><th class="num" title="Eliminado">Elim.</th><th class="num">%</th></tr>
      ${linhas.map(([k, n, c], i) => `<tr class="clic" ${attrs(k)}><td class="num pos">${ps[i]}º</td><td>${rotulo(k)}</td><td class="num"><b>${n}</b></td><td class="num" style="color:var(--v)">${c}</td><td class="num" style="color:var(--d)">${n - c}</td><td class="num">${pct(c / n)}</td></tr>`).join("")}
    </table></div>`;
  };
  return `<div class="secao"><h2>Mata-mata <small>${mm.length} jogos de mata-mata do ${refN}, ${dec.length} decisivos (volta ou jogo único)</small></h2>
    <div class="kpis">
      ${kpi(dec.length, "Decisões vistas", `${mm.length - dec.length} jogos de ida`, aplicarAttr({ classif: "" , mm: "sim" }))}
      ${kpi(`<span style="color:var(--v)">${cls.length}</span>`, "Classificações", "", aplicarAttr({ classif: "sim" }))}
      ${kpi(`<span style="color:var(--d)">${dec.length - cls.length}</span>`, "Eliminações", "", aplicarAttr({ classif: "nao" }))}
      ${kpi(dec.length ? pct(cls.length / dec.length) : "–", "Aproveitamento", "classificações / decisões")}
      ${kpi(`${finaisGanhas.length}<span style="font-size:18px;color:var(--fraco)"> de ${finaisDec.length}</span>`, "Finais vencidas", "jogo decisivo da final", aplicarAttr({ finais: true, classif: "sim" }))}
      ${kpi(lista.filter(g => campeoesDoJogo(g).includes(R)).length, "Títulos vistos", "jogos em que foi campeão", aplicarAttr({ titulos: true }))}
      ${kpi(`${pensGanhos.length}<span style="font-size:18px;color:var(--fraco)"> de ${pens.length}</span>`, "Pênaltis vencidos", "", aplicarAttr({ penaltis: true }))}
    </div>
    <div class="grade g3" style="margin-top:20px">
      ${bloco("Por fase", grupoTab(g => g.mm.fase, k => esc(k), k => aplicarAttr({ fase: k })))}
      ${bloco("Por campeonato", grupoTab(g => g.campId, k => esc(S.camps.get(k)), k => aplicarAttr({ camps: [k], mm: "sim" })))}
      ${bloco("Por adversário", grupoTab(g => rel(g).adv, k => esc(nt(k)), k => aplicarAttr({ escopo: "time", time: k, mm: "sim" })))}
      ${bloco("Como a vaga foi decidida", grupoTab(g => comoDecidiu(g) || "Não informado", k => esc(k), k => k === "Não informado" ? "" : aplicarAttr({ criterio: k })))}
    </div>
    <div class="grade g2" style="margin-top:24px">
      ${bloco(`Pênaltis por adversário <small class="meta">${pensGanhos.length} de ${pens.length}</small>`, pens.length ? (() => {
        const linhas = agrupar(pens, g => rel(g).adv).map(([k, js]) => [k, js.length, js.filter(g => g.mm.classif === R).length]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
        const ps = posicoes(linhas.map(l => l[1]));
        return `<div class="rolagem-lista"><table class="tab compacta"><tr><th class="num">#</th><th>Adversário</th><th class="num">Disputas</th><th class="num">Venceu</th><th class="num">Perdeu</th><th class="num">%</th></tr>
          ${linhas.map(([k, n, c], i) => `<tr class="clic" ${aplicarAttr({ escopo: "time", time: k, penaltis: true })}><td class="num pos">${ps[i]}º</td><td>${esc(nt(k))}</td><td class="num">${n}</td><td class="num" style="color:var(--v)"><b>${c}</b></td><td class="num" style="color:var(--d)">${n - c}</td><td class="num">${pct(c / n)}</td></tr>`).join("")}</table></div>`;
      })() : `<div class="vazio">Nenhuma disputa de pênaltis aqui.</div>`)}
      ${bloco(`Quem eliminou o ${refN} <small class="meta">${dec.length - cls.length} eliminações</small>`, (() => {
        const el = dec.filter(g => g.mm.classif !== R);
        if (!el.length) return `<div class="vazio">O ${refN} não foi eliminado em nenhuma decisão aqui.</div>`;
        const linhas = agrupar(el, g => g.mm.classif).map(([k, js]) => [k, js.length]).sort((a, b) => b[1] - a[1]);
        return listaRank(linhas, k => esc(nt(k)), k => aplicarAttr({ escopo: "time", time: k, classif: "nao" }), "bd");
      })())}
    </div>
    <div class="grade g2" style="margin-top:24px">
      ${bloco(`Disputas de pênaltis <small class="meta">${pensGanhos.length} vencida${pensGanhos.length === 1 ? "" : "s"}, ${pens.length - pensGanhos.length} perdida${pens.length - pensGanhos.length === 1 ? "" : "s"}</small>`, tabelaDec(pens, "Nenhuma disputa de pênaltis aqui."))}
      ${bloco(`Todas as decisões <small class="meta">${dec.length}</small>`, tabelaDec(dec, "Nenhum jogo decisivo aqui."))}
    </div></div>`;
}

function curiosidades(lista, total) {
  const R = F.ref;
  const refN = esc(nt(R));
  const itens = [];
  const sub = txt => `<span class="meta" style="font-size:13px;font-weight:400;display:block">${txt}</span>`;
  const card = (titulo, g, txt) => itens.push(`<div class="cartao pad" ${g ? `data-jogo="${g.id}" style="cursor:pointer"` : ""}><div class="rotulo-mini">${titulo}</div><div style="font-size:22px;font-weight:700;margin:4px 0">${txt}</div>${g ? `<div class="meta">${placarCurto(g)} · ${dataJogo(g)}</div>` : ""}</div>`);
  const cardFiltro = (titulo, patch, txt) => itens.push(`<div class="cartao pad" ${aplicarAttr(patchEst(patch))} style="cursor:pointer"><div class="rotulo-mini">${titulo}</div><div style="font-size:22px;font-weight:700;margin:4px 0">${txt}</div><div class="meta">clique para ver</div></div>`);
  const tg = g => (g.gm ?? 0) + (g.gv ?? 0);
  if (total) {
    const gol = [...lista].filter(g => g.gm != null).sort((a, b) => Math.abs(b.gm - b.gv) - Math.abs(a.gm - a.gv))[0];
    if (gol) card("Maior goleada", gol, `${Math.max(gol.gm, gol.gv)} × ${Math.min(gol.gm, gol.gv)}`);
    const emp = lista.filter(g => g.gm != null && g.gm === g.gv).length;
    itens.push(`<div class="cartao pad"><div class="rotulo-mini">Empates</div><div style="font-size:22px;font-weight:700;margin:4px 0">${emp} de ${lista.length} jogos</div></div>`);
    const zero = lista.filter(g => g.gm === 0 && g.gv === 0).length;
    if (zero) cardFiltro("Jogos sem gols", { tgMin: 0, tgMax: 0 }, `${zero} jogo${zero === 1 ? "" : "s"}`);
  } else {
    const comRes = lista.filter(g => resultado(g));
    const sd = g => { const x = rel(g); return x.pro - x.contra; };
    const vit = comRes.filter(g => resultado(g) === "V").sort((a, b) => sd(b) - sd(a) || rel(b).pro - rel(a).pro)[0];
    if (vit) card("Maior vitória", vit, `${rel(vit).pro} × ${rel(vit).contra}`);
    const der = comRes.filter(g => resultado(g) === "D").sort((a, b) => sd(a) - sd(b))[0];
    if (der) card("Derrota mais dura", der, `${rel(der).pro} × ${rel(der).contra}`);
    const seq = cond => {
      let best = 0, cur = 0, ini0 = null, bi = null, bf = null;
      for (const g of comRes) {
        if (cond(resultado(g))) { if (!cur) ini0 = g; cur++; if (cur > best) { best = cur; bi = ini0; bf = g; } } else cur = 0;
      }
      return { best, bi, bf };
    };
    for (const [titulo, cond] of [["Maior sequência invicta", x => x !== "D"], ["Mais vitórias seguidas", x => x === "V"], ["Maior jejum de vitórias", x => x !== "V"], ["Mais derrotas seguidas", x => x === "D"]]) {
      const s = seq(cond);
      if (s.best) card(titulo, null, `${s.best} jogo${s.best === 1 ? "" : "s"} ${sub(`${dataJogo(s.bi)} a ${dataJogo(s.bf)}`)}`);
    }
    const viradas = comRes.filter(g => analise(g)?.virada).length;
    if (viradas) cardFiltro(`Viradas do ${refN}`, { virada: true }, `${viradas} jogo${viradas > 1 ? "s" : ""}`);
    const sofreu = comRes.filter(g => analise(g)?.sofreuVirada).length;
    if (sofreu) cardFiltro("Viradas sofridas", { sofreuVirada: true }, `${sofreu} jogo${sofreu > 1 ? "s" : ""}`);
    const nosAcr = comRes.filter(g => { const a = analise(g); return a?.decisivo && a.decisivo.pro && a.decisivo.acr > 0 && resultado(g) === "V"; }).length;
    if (nosAcr) cardFiltro("Vitórias com gol decisivo nos acréscimos", { golDec: "resultado", golLado: "pro", perGol: "acr", res: ["V"] }, `${nosAcr} jogo${nosAcr > 1 ? "s" : ""}`);
    const tardios = comRes.filter(g => { const a = analise(g); return a?.decisivo && a.decisivo.pro && a.decisivo.min >= 85 && resultado(g) === "V"; }).length;
    if (tardios) cardFiltro("Vitórias com gol decisivo do 85' em diante", { golDec: "resultado", golLado: "pro", minDe: 85, res: ["V"] }, `${tardios} jogo${tardios > 1 ? "s" : ""}`);
    const acrDec = lista.filter(g => golsDecisivos(g, "qualquer").some(x => x.time === R && x.acr > 0)).length;
    if (acrDec) cardFiltro("Gols nos acréscimos que deram vitória ou vaga", { golDec: "qualquer", golLado: "pro", perGol: "acr" }, `${acrDec} jogo${acrDec > 1 ? "s" : ""}`);
    const pens = lista.filter(g => g.mm?.decisao === "Pênaltis");
    if (pens.length) cardFiltro("Disputas de pênaltis", { penaltis: true }, `${pens.filter(g => g.mm.classif === R).length} de ${pens.length} vencidas`);
  }
  const mais = [...lista].sort((a, b) => tg(b) - tg(a))[0];
  if (mais) card("Jogo com mais gols", mais, `${tg(mais)} gols`);
  const pub = [...lista].filter(g => g.pub).sort((a, b) => b.pub - a.pub)[0];
  if (pub) card("Maior público", pub, milhar(pub.pub));
  let tardio = null, tardioP = null, nAcr = 0;
  for (const g of lista) for (const x of golsVisiveis(g)) {
    if (x.min == null) continue;
    if (x.acr > 0) nAcr++;
    if (x.min <= 90 && (!tardio || chaveMin(x) > chaveMin(tardio.x))) tardio = { g, x };
    if (x.min > 90 && (!tardioP || chaveMin(x) > chaveMin(tardioP.x))) tardioP = { g, x };
  }
  const autor = x => `${fmtMin(x)}, ${esc(x.jog ? nomeJog(x.jog) : "?")}${x.contra ? " (contra)" : ""}`;
  if (tardio) card("Gol mais tardio no tempo normal", tardio.g, autor(tardio.x));
  if (tardioP) card("Gol mais tardio na prorrogação", tardioP.g, autor(tardioP.x));
  if (nAcr) cardFiltro("Gols nos acréscimos", { perGol: "acr" }, `${nAcr} gol${nAcr > 1 ? "s" : ""}`);
  if (lista.length) {
    card("Primeiro jogo", lista[0], DIAS[lista[0].dow]);
    card("Último jogo", lista.at(-1), DIAS[lista.at(-1).dow]);
  }
  return `<div class="grade gauto">${itens.join("")}</div>`;
}

const FAIXAS_PUB = [[0, 5000, "até 5 mil"], [5000, 10000, "5 a 10 mil"], [10000, 20000, "10 a 20 mil"], [20000, 30000, "20 a 30 mil"], [30000, 40000, "30 a 40 mil"], [40000, 50000, "40 a 50 mil"], [50000, 60000, "50 a 60 mil"], [60000, 80000, "60 a 80 mil"], [80000, 1e9, "mais de 80 mil"]];
const DIMS_TIME = new Set(["adv", "mando", "resultado", "placar", "tecref", "tecadv", "classif"]);

function dims() {
  const refN = nt(F.ref);
  const todas = {
    ano: ["Ano", g => g.ano, k => k, true],
    decada: ["Década", g => Math.floor(g.ano / 10) * 10, k => `Anos ${k}`, true],
    mes: ["Mês", g => g.mes, k => cap(MESES[k - 1]), true],
    dia: ["Dia do mês", g => g.dia, k => `Dia ${k}`, true],
    dow: ["Dia da semana", g => g.dow, k => cap(DIAS[k]), true],
    periodo: ["Período do dia", g => periodo(g), k => k],
    hora: ["Horário", g => g.hora || "—", k => k === "—" ? "Sem horário" : k, true],
    estadio: ["Estádio", g => g.est?.id ?? 0, k => S.estadios.get(k)?.curto || "Sem estádio"],
    cidade: ["Cidade", g => g.est?.cidade?.id ?? 0, k => cidadeTxt(S.cidades.get(k)) || "?"],
    pais: ["País", g => g.est?.cidade?.pais || "?", k => k],
    camp: ["Campeonato", g => g.campId ?? 0, k => S.camps.get(k) || "?"],
    times: ["Time (mandante ou visitante)", g => [g.m, g.v], k => nt(k)],
    adv: [`Adversário do ${refN}`, g => rel(g)?.adv ?? -1, k => k === -1 ? "—" : nt(k)],
    mando: [`Mando do ${refN}`, g => { const r = rel(g); return r ? (r.lado === "M" ? "Mandante" : "Visitante") : "—"; }, k => k],
    fase: ["Fase (mata-mata)", g => g.mm?.fase || "Não é mata-mata", k => k],
    classif: [`Classificação do ${refN} em mata-mata`, g => g.mm?.classif != null && rel(g) ? (g.mm.classif === F.ref ? "Classificou" : "Eliminado") : "—", k => k === "—" ? "Não é jogo decisivo" : k],
    criterio: ["Como a vaga foi decidida", g => g.mm?.classif != null ? (comoDecidiu(g) || "Não informado") : "—", k => k === "—" ? "Não é jogo decisivo" : k],
    resultado: ["Resultado", g => resultado(g) || "—", k => ({ V: "Vitória", E: "Empate", D: "Derrota" }[k] || "—")],
    placar: [`Placar (${refN} primeiro)`, g => { const r = rel(g); return r && r.pro != null ? `${r.pro} × ${r.contra}` : "—"; }, k => k],
    totalgols: ["Total de gols no jogo", g => (g.gm ?? 0) + (g.gv ?? 0), k => `${k} gol${k === 1 ? "" : "s"}`, true],
    pessoa: ["Pessoa da família presente", g => familiaresNoJogo(g).filter(p => S.pessoas.get(p).lista), k => nomePessoa(k)],
    qtd: ["Nº de familiares no jogo", g => familiaresNoJogo(g).length, k => `${k} pessoa${k === 1 ? "" : "s"}`, true],
    arb: ["Árbitro", g => g.arb ?? 0, k => S.arbs.get(k) || "Sem árbitro"],
    tecref: [`Técnico do ${refN}`, g => g.tecs.get(F.ref) ?? 0, k => k ? nomeJog(k) : "—"],
    tecadv: ["Técnico adversário", g => { const r = rel(g); return r ? g.tecs.get(r.adv) ?? 0 : 0; }, k => k ? nomeJog(k) : "—"],
    publico: ["Faixa de público", g => g.pub ? FAIXAS_PUB.findIndex(([a, b]) => g.pub >= a && g.pub < b) : -1, k => k === -1 ? "Sem público" : FAIXAS_PUB[k][2], true],
    fotos: ["Tem fotos?", g => g.fotos.length ? "Com fotos" : "Sem fotos", k => k]
  };
  if (modoTotal()) for (const k of DIMS_TIME) delete todas[k];
  return todas;
}

function renderExplorador() {
  const el = $("#explorador");
  if (!el) return;
  const total = modoTotal();
  const D = dims();
  if (!D[estado.dim]) estado.dim = "dia";
  const [nomeD, fn, rot, ordinal] = D[estado.dim];
  const lista = listaEstat();
  let linhas = agrupar(lista, fn).map(([k, js]) => {
    const o = resumo(js);
    const gols = js.reduce((s, g) => s + (g.gm ?? 0) + (g.gv ?? 0), 0);
    return { k, nome: String(rot(k)), jogos: js.length, V: o.V, E: o.E, D: o.D, aprov: o.aprov ?? -1, gp: o.gp, gc: o.gc, gols, media: gols / js.length };
  });
  linhas.sort((a, b) => b.jogos - a.jogos);
  const ps = posicoes(linhas.map(l => l.jogos));
  linhas.forEach((l, i) => l.pos = ps[i]);
  const { col, asc } = estado.expOrd;
  if (col) {
    linhas.sort((a, b) => {
      const x = a[col], y = b[col];
      const c = typeof x === "string" ? x.localeCompare(y, "pt-BR", { numeric: true }) : x - y;
      return asc ? c : -c;
    });
  } else if (ordinal) linhas.sort((a, b) => (typeof a.k === "number" ? a.k - b.k : String(a.k).localeCompare(String(b.k))));
  const max = Math.max(1, ...linhas.map(l => l.jogos));
  const th = (c, t, n = true) => `<th class="${n ? "num" : ""} ${col === c ? "ord" + (asc ? " asc" : "") : ""}" data-col="${c}">${t}</th>`;
  const barra = l => total
    ? `<div class="trilho"><span class="bg" style="width:${(l.jogos / max) * 100}%"></span></div>`
    : `<div class="trilho"><span class="bv" style="width:${(l.V / max) * 100}%"></span><span class="be" style="width:${(l.E / max) * 100}%"></span><span class="bd" style="width:${(l.D / max) * 100}%"></span></div>`;
  el.innerHTML = `<h2>Personalizar <small>agrupe os jogos filtrados por qualquer coisa · # = colocação por nº de jogos · clique numa linha para ver os jogos</small></h2>
    <div class="cartao pad">
      <div class="explorador-topo"><label class="ordenar">Agrupar por <select id="sel-dim">${Object.entries(D).map(([k, d]) => `<option value="${k}" ${k === estado.dim ? "selected" : ""}>${esc(d[0])}</option>`).join("")}</select></label>
      <span class="meta">${linhas.length} grupo${linhas.length === 1 ? "" : "s"}</span></div>
      <div class="rolagem rolagem-y"><table class="tab">
        <tr>${th("pos", "#")}${th("nome", esc(nomeD), false)}${th("jogos", "Jogos")}<th style="width:22%"></th>${total ? th("gols", "Gols") + th("media", "Gols/jogo") : th("V", "V") + th("E", "E") + th("D", "D") + th("aprov", "Aprov.") + th("gp", "Gols pró") + th("gc", "Gols contra")}</tr>
        ${linhas.map(l => `<tr class="clic" data-dimk='${esc(JSON.stringify(l.k))}'><td class="num pos">${l.pos}º</td><td>${esc(l.nome)}</td><td class="num"><b>${l.jogos}</b></td><td>${barra(l)}</td>${total
    ? `<td class="num">${l.gols}</td><td class="num">${l.media.toFixed(2).replace(".", ",")}</td>`
    : `<td class="num" style="color:var(--v)">${l.V}</td><td class="num" style="color:var(--e)">${l.E}</td><td class="num" style="color:var(--d)">${l.D}</td><td class="num">${l.aprov < 0 ? "–" : pct(l.aprov)}</td><td class="num">${l.gp}</td><td class="num">${l.gc}</td>`}</tr>`).join("")}
      </table></div>
    </div>`;
}

function aplicarDim(dim, k) {
  const P = {
    ano: () => ({ anoDe: k, anoAte: k }), decada: () => ({ anoDe: k, anoAte: k + 9 }), mes: () => ({ meses: [k] }), dia: () => ({ dias: [k] }),
    dow: () => ({ dows: [k] }), periodo: () => ({ periodo: k }), estadio: () => k ? { estadio: k } : null, cidade: () => k ? { cidade: k } : null,
    pais: () => k !== "?" ? { pais: k } : null, camp: () => k ? { camps: [k] } : null, adv: () => k !== -1 ? { escopo: "time", time: k } : null,
    times: () => ({ escopo: "time", time: k }),
    mando: () => k === "Mandante" ? { mando: "casa" } : k === "Visitante" ? { mando: "fora" } : null,
    fase: () => k === "Não é mata-mata" ? { mm: "nao" } : { fase: k },
    classif: () => k === "Classificou" ? { classif: "sim" } : k === "Eliminado" ? { classif: "nao" } : null,
    criterio: () => CRITERIOS.includes(k) ? { criterio: k } : null, resultado: () => k !== "—" ? { res: [k] } : null,
    placar: () => { if (k === "—") return null; const [a, b] = k.split(" × ").map(Number); return { gpMin: a, gpMax: a, gcMin: b, gcMax: b }; },
    totalgols: () => ({ tgMin: k, tgMax: k }), pessoa: () => ({ pessoas: [...new Set([...F.pessoas, k])] }),
    arb: () => k ? { arbitro: k } : null, tecref: () => k ? { tecnico: k } : null, tecadv: () => k ? { tecnico: k } : null,
    publico: () => k >= 0 ? { pubMin: FAIXAS_PUB[k][0] } : null, fotos: () => k === "Com fotos" ? { comFotos: true } : null, qtd: () => null, hora: () => null
  }[dim];
  const patch = P ? P() : null;
  if (!patch) return;
  Object.assign(F, patchEst(patch));
  irPara("jogos");
}

function renderEstadios() {
  const lista = filtrados();
  const m = new Map();
  for (const g of lista) {
    if (!g.est) continue;
    if (!m.has(g.est.id)) m.set(g.est.id, []);
    m.get(g.est.id).push(g);
  }
  const ests = [...m].map(([id, js]) => ({ e: S.estadios.get(id), js, o: resumo(js) })).sort((a, b) => b.js.length - a.js.length || a.e.curto.localeCompare(b.e.curto));
  const ps = posicoes(ests.map(x => x.js.length));
  const cidades = new Set(ests.map(x => x.e.cidade?.id));
  const paises = new Set(ests.map(x => x.e.cidade?.pais));
  const quem = FAMILIA.filter(p => lista.some(g => g.pres.has(p.id)));
  $("#conteudo").innerHTML = `
    <div class="cabeca"><div><h1>Estádios</h1><p>${tituloQuem()}</p></div>
      <div class="ordenar"><b>${ests.length}</b> estádios · <b>${cidades.size}</b> cidades · <b>${paises.size}</b> país${paises.size === 1 ? "" : "es"}</div></div>
    ${ests.length ? `<div class="grade gauto">${ests.map(({ e, js, o }, i) => {
    const fam = quem.map(p => [p, js.filter(g => g.pres.has(p.id)).length]).filter(x => x[1]);
    return `<div class="cartao estadio-card" ${aplicarAttr({ estadio: e.id })}>
        <div class="estadio-topo"><div><span class="pos-badge">${ps[i]}º</span><h3>${esc(e.curto)}</h3><div class="meta">${e.apelido && e.apelido !== e.nome ? esc(e.nome) + "<br>" : ""}${esc(cidadeTxt(e.cidade))}</div></div><div class="num">${js.length}</div></div>
        ${o.n && !modoTotal() ? `<div class="vedd"><span class="v">${o.V}V</span><span class="e">${o.E}E</span><span class="d">${o.D}D</span><span style="color:var(--suave);font-weight:500">${pct(o.aprov)} do ${esc(nt(F.ref))}</span></div>` : ""}
        <div class="meta">1ª vez: ${dataJogo(js[0])}${js.length > 1 ? ` · última: ${dataJogo(js.at(-1))}` : ""}</div>
        <div class="pessoas-lista">${fam.map(([p, n]) => `<span class="chip" style="cursor:default;padding:2px 8px 2px 3px;font-size:12px">${ini(p.id)} ${n}</span>`).join("")}</div>
      </div>`;
  }).join("")}</div>
    <div class="secao"><h2>Quem foi a cada estádio</h2><div class="cartao pad rolagem rolagem-y"><table class="tab">
      <tr><th class="num">#</th><th>Estádio</th>${quem.map(p => `<th class="num">${esc(p.nome)}</th>`).join("")}<th class="num">Total</th></tr>
      ${ests.map(({ e, js }, i) => `<tr class="clic" ${aplicarAttr({ estadio: e.id })}><td class="num pos">${ps[i]}º</td><td>${esc(e.curto)}</td>${quem.map(p => { const n = js.filter(g => g.pres.has(p.id)).length; return `<td class="num" style="${n ? "font-weight:700" : "color:#c9c0b2"}">${n || "·"}</td>`; }).join("")}<td class="num"><b>${js.length}</b></td></tr>`).join("")}
      <tr><td></td><td><b>Estádios diferentes</b></td>${quem.map(p => `<td class="num"><b>${ests.filter(x => x.js.some(g => g.pres.has(p.id))).length}</b></td>`).join("")}<td class="num"><b>${ests.length}</b></td></tr>
    </table></div></div>` : `<div class="vazio">Nenhum estádio com esses filtros.</div>`}`;
}

function renderJogadores() {
  const lista = filtrados();
  const R = F.ref;
  const refN = esc(nt(R));
  $("#conteudo").innerHTML = `
    <div class="cabeca"><div><h1>Jogadores</h1><p>${tituloQuem()} · ${lista.length} jogos</p></div>
      <div class="linha-filtro"><input type="search" id="busca-jogador" list="dl-jogadores" placeholder="Procurar jogador ou técnico" style="width:280px"></div></div>
    ${tabelasExtrasJogadores(lista, R, refN)}`;
}

function tabelasExtrasJogadores(lista, R, refN) {
  const porJog = new Map();
  for (const g of lista) {
    const temRef = g.m === R || g.v === R;
    for (const [t, ids] of g.escal) {
      for (const id of ids) {
        if (!porJog.has(id)) porJog.set(id, { times: new Map(), pelo: 0, contra: 0, contraTimes: new Map() });
        const o = porJog.get(id);
        o.times.set(t, (o.times.get(t) || 0) + 1);
        if (t === R) o.pelo++;
        else if (temRef) { o.contra++; o.contraTimes.set(t, (o.contraTimes.get(t) || 0) + 1); }
      }
    }
  }
  const nomesTimes = m => [...m].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(nt(t))} (${n})`).join(", ");
  const total = o => [...o.times.values()].reduce((a, b) => a + b, 0);
  const varios = [...porJog].filter(([, o]) => o.times.size > 1)
    .sort((a, b) => b[1].times.size - a[1].times.size || total(b[1]) - total(a[1]) || nomeJog(a[0]).localeCompare(nomeJog(b[0]), "pt-BR"));
  const psV = posicoes(varios.map(([, o]) => o.times.size));
  const ambos = [...porJog].filter(([, o]) => o.pelo && o.contra)
    .sort((a, b) => (b[1].pelo + b[1].contra) - (a[1].pelo + a[1].contra) || b[1].contra - a[1].contra || nomeJog(a[0]).localeCompare(nomeJog(b[0]), "pt-BR"));
  const psA = posicoes(ambos.map(([, o]) => o.pelo + o.contra));
  const tabV = varios.length ? `<div class="rolagem-lista"><table class="tab">
      <tr><th class="num">#</th><th>Jogador</th><th class="num">Times</th><th>Por quais times (jogos)</th></tr>
      ${varios.map(([id, o], i) => `<tr class="clic" data-jogador="${id}"><td class="num pos">${psV[i]}º</td><td>${rotJog(id)}</td><td class="num"><b>${o.times.size}</b></td><td class="meta">${nomesTimes(o.times)}</td></tr>`).join("")}
    </table></div>` : `<div class="vazio">Ninguém foi visto por mais de um time aqui.</div>`;
  const tabA = ambos.length ? `<div class="rolagem-lista"><table class="tab">
      <tr><th class="num">#</th><th>Jogador</th><th class="num">Pelo ${refN}</th><th class="num">Contra</th><th>Contra o ${refN} por</th></tr>
      ${ambos.map(([id, o], i) => `<tr class="clic" data-jogador="${id}"><td class="num pos">${psA[i]}º</td><td>${rotJog(id)}</td><td class="num" style="color:var(--v)"><b>${o.pelo}</b></td><td class="num" style="color:var(--d)"><b>${o.contra}</b></td><td class="meta">${nomesTimes(o.contraTimes)}</td></tr>`).join("")}
    </table></div>` : `<div class="vazio">Nenhum jogador foi visto jogando pelo e contra o ${refN} aqui.</div>`;
  return `<div class="grade g2">
      ${bloco(`Por mais times diferentes <small class="meta">${varios.length}</small>`, tabV)}
      ${bloco(`Pelo e contra o ${refN} <small class="meta">${ambos.length}</small>`, tabA)}
    </div>
`;
}

let RANK_GLOBAL = null;
function rankGlobal() {
  if (RANK_GLOBAL) return RANK_GLOBAL;
  const campo = new Map(), gols = new Map(), tec = new Map();
  for (const g of JOGOS) {
    g.emCampo.forEach(id => campo.set(id, (campo.get(id) || 0) + 1));
    g.tecs.forEach(id => tec.set(id, (tec.get(id) || 0) + 1));
    g.gols.forEach(x => { if (x.jog && !x.contra) gols.set(x.jog, (gols.get(x.jog) || 0) + 1); });
  }
  const pos = m => {
    const arr = [...m].sort((a, b) => b[1] - a[1]);
    const ps = posicoes(arr.map(x => x[1]));
    const r = new Map();
    arr.forEach(([k], i) => r.set(k, ps[i]));
    return r;
  };
  RANK_GLOBAL = { campo: pos(campo), gols: pos(gols), tec: pos(tec) };
  return RANK_GLOBAL;
}

let RANK_PESSOAS = new Map();
function rankDe(pessoas) {
  if (!pessoas.length) return rankGlobal();
  const chave = [...pessoas].sort((a, b) => a - b).join(",");
  if (RANK_PESSOAS.has(chave)) return RANK_PESSOAS.get(chave);
  const campo = new Map(), gols = new Map(), tec = new Map();
  for (const g of JOGOS) {
    if (!pessoas.every(p => g.pres.has(p))) continue;
    g.emCampo.forEach(i => campo.set(i, (campo.get(i) || 0) + 1));
    g.tecs.forEach(i => tec.set(i, (tec.get(i) || 0) + 1));
    g.gols.forEach(x => { if (x.jog && !x.contra) gols.set(x.jog, (gols.get(x.jog) || 0) + 1); });
  }
  const pos = m => {
    const arr = [...m].sort((a, b) => b[1] - a[1]);
    const ps = posicoes(arr.map(x => x[1]));
    const r = new Map();
    arr.forEach(([k], i) => r.set(k, ps[i]));
    return r;
  };
  const r = { campo: pos(campo), gols: pos(gols), tec: pos(tec) };
  RANK_PESSOAS.set(chave, r);
  return r;
}

function abrirJogador(id, manterPessoas = false) {
  const j = S.jogadores.get(id);
  if (!j) return;
  if (!manterPessoas || estado.jogId !== id) estado.jogPessoas = [];
  estado.jogId = id;
  const sel = estado.jogPessoas;
  const jsTodos = JOGOS.filter(g => g.emCampo.has(id) || [...g.tecs.values()].includes(id) || g.gols.some(x => x.jog === id));
  const js = sel.length ? jsTodos.filter(g => sel.every(p => g.pres.has(p))) : jsTodos;
  const quemViu = sel.length ? sel.map(nomePessoa).map(esc).join(" e ") : "a família";
  const verbo = sel.length > 1 ? "viram" : "viu";
  const porQuem = sel.length ? "por " + quemViu : "pela família";
  const comoTec = js.filter(g => [...g.tecs.values()].includes(id)).length;
  const gols = [];
  for (const g of js) for (const x of g.gols) if (x.jog === id) gols.push({ g, x });
  const golsPro = gols.filter(o => !o.x.contra);
  const times = new Map();
  for (const g of js) {
    for (const [t, ids] of g.escal) if (ids.includes(id)) times.set(t, (times.get(t) || 0) + 1);
    for (const [t, x] of g.tecs) if (x === id) times.set(t, (times.get(t) || 0) + 1);
  }
  const fam = FAMILIA.map(p => [p, jsTodos.filter(g => g.pres.has(p.id)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const porF = FAIXAS_GOL.map(([, fn]) => golsPro.filter(o => o.x.min != null && fn(o.x)).length);
  const maxF = Math.max(1, ...porF);
  const rg = rankDe(sel);
  const REF = F.ref;
  const refN = esc(nt(REF));
  const timeEm = new Map(js.map(g => [g.id, timeDoJogador(g, id)]));
  const lado = g => { const t = timeEm.get(g.id); return t === REF ? "pelo" : (g.m === REF || g.v === REF) ? "contra" : "outro"; };
  const grupos = { pelo: [], contra: [], outro: [] };
  js.forEach(g => grupos[lado(g)].push(g));
  const golsDe = k => golsPro.filter(o => lado(o.g) === k).length;
  const timesDe = k => [...new Set(grupos[k].map(g => timeEm.get(g.id)).filter(t => t != null))].map(nt).map(esc).join(", ");
  const resumoLado = k => { const o = { V: 0, E: 0, D: 0 }; grupos[k].forEach(g => { const x = resultado(g, timeEm.get(g.id)); if (x) o[x]++; }); return o; };
  const cardLado = (k, titulo, cls) => {
    if (!grupos[k].length) return "";
    const o = resumoLado(k);
    const ng = golsDe(k);
    return `<div class="lado-card ${cls}"><div class="rotulo-mini">${titulo}</div><div><b>${grupos[k].length}</b> jogo${grupos[k].length === 1 ? "" : "s"}${ng ? ` · <b>${ng}</b> gol${ng === 1 ? "" : "s"}` : ""}</div><div class="meta">${timesDe(k)} · <span class="vedd" style="gap:6px"><span class="v">${o.V}V</span><span class="e">${o.E}E</span><span class="d">${o.D}D</span></span></div></div>`;
  };
  const idade = j.nasc ? `${dataBR(j.nasc)}` : "";
  $("#modal-corpo").innerHTML = `
    <div class="perfil">
      <div class="img">${j.foto ? (j.foto.includes("drive.google.com") ? imgDrive(j.foto.match(/\/d\/([\w-]+)/)?.[1] || j.foto, 400) : `<img src="${esc(j.foto)}" referrerpolicy="no-referrer" alt="" onerror="falhaImg(this)">`) : `<span class="iniciais">${esc(j.nome.split(" ").filter(Boolean).slice(0, 2).map(x => x[0]).join(""))}</span>`}</div>
      <div>
        <h2>${j.hist ? '<span class="estrela">★</span> ' : ""}${esc(j.nome)}</h2>
        <p class="meta">${idade ? "Nascido em " + idade + " · " : ""}${[...times].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(nt(t))} (${n})`).join(", ")}</p>
        ${j.desc ? `<p>${esc(j.desc)}</p>` : ""}
        <div class="kpis" style="margin:12px 0">
          <div class="kpi"><div class="val">${js.length}</div><div class="nome">Jogos vistos</div>${rg.campo.get(id) ? `<div class="sub">${rg.campo.get(id)}º que ${quemViu} mais ${verbo} jogar</div>` : ""}</div>
          ${golsPro.length ? `<div class="kpi"><div class="val">${golsPro.length}</div><div class="nome">Gols vistos</div><div class="sub">${rg.gols.get(id)}º artilheiro visto ${porQuem}${gols.length - golsPro.length ? ` · +${gols.length - golsPro.length} contra` : ""}</div></div>` : ""}
          ${comoTec ? `<div class="kpi"><div class="val">${comoTec}</div><div class="nome">Jogos como técnico</div><div class="sub">${rg.tec.get(id)}º técnico mais visto ${porQuem}</div></div>` : ""}
        </div>
        <div class="lados">${cardLado("pelo", `Pelo ${refN}`, "pelo")}${cardLado("contra", `Contra o ${refN}`, "contra")}${cardLado("outro", `Outros jogos`, "outro")}</div>
        <div class="pessoas-lista filtro-pessoas">${fam.map(([p, n]) => `<button class="chip ${sel.includes(p.id) ? "on" : ""}" data-jogpessoa="${p.id}" title="${sel.includes(p.id) ? "Tirar do filtro" : "Ver só os jogos com " + esc(p.nome)}">${ini(p.id)} ${esc(p.nome)} · ${n}</button>`).join("")}${sel.length ? `<button class="btn-link" data-jogpessoa="0">ver todos</button>` : ""}</div>
        <p class="dica" style="margin:6px 0 0">${sel.length ? `Mostrando só os jogos em que ${quemViu} ${sel.length > 1 ? "estavam juntos" : "estava"}.` : "Clique num nome para ver os números só dos jogos com essa pessoa."}</p>
        <div class="linha-filtro" style="margin-top:12px">
          <button class="btn" ${aplicarAttr({ jogador: id }, "jogos", false)}>Jogos com ele em campo</button>
          ${golsPro.length ? `<button class="btn" ${aplicarAttr({ artilheiro: id }, "jogos", false)}>Jogos com gol dele</button><button class="btn" ${aplicarAttr({ artilheiro: id }, "estatisticas", false)}>Estatísticas dos gols dele</button>` : ""}
          ${comoTec ? `<button class="btn" ${aplicarAttr({ tecnico: id }, "jogos", false)}>Jogos como técnico</button>` : ""}
        </div>
      </div>
    </div>
    <div class="modal-corpo">
      ${golsPro.length ? (() => {
    const porJogo = new Map();
    for (const o of golsPro) {
      if (!porJogo.has(o.g.id)) porJogo.set(o.g.id, { g: o.g, mins: [] });
      porJogo.get(o.g.id).mins.push(o.x);
    }
    const linhas = [...porJogo.values()].reverse();
    const cb = bucketsMin().map(([lb, fn]) => ({ lb, n: golsPro.filter(o => o.x.min != null && fn(o.x)).length }));
    const mb = Math.max(1, ...cb.map(c => c.n));
    const semMin = golsPro.filter(o => o.x.min == null).length;
    return `<div><h3>Minutos dos gols</h3>
      <div class="grade g2" style="align-items:start">
        <div class="barras">${FAIXAS_GOL.map((f, i) => barraL(f[0], porF[i], maxF, "", "bvd")).join("")}${semMin ? `<div class="meta">${semMin} gol(s) sem minuto registrado</div>` : ""}</div>
        <div class="colunas densas" style="height:170px">${cb.map(c => `<div class="coluna" title="${c.lb}: ${c.n} gol(s)"><div class="barra-area"><span class="n">${c.n || ""}</span><div class="pilha" style="height:${(c.n / mb) * 100}%">${c.n ? `<span style="flex:1;background:var(--verde)"></span>` : ""}</div></div><span class="lb">${c.lb}</span></div>`).join("")}</div>
      </div></div>
      <div><h3>Gols jogo a jogo <small class="meta" style="font-weight:500">${golsPro.length} gols em ${linhas.length} jogos</small></h3>
        <div class="rolagem-lista" style="max-height:340px"><table class="tab">
          <tr><th>Data</th><th></th><th>Jogo</th><th>Por</th><th>Minutos</th></tr>
          ${linhas.map(({ g, mins }) => `<tr class="clic" data-jogo="${g.id}"><td style="white-space:nowrap">${dataJogo(g)}</td><td>${badge(g, timeEm.get(g.id))}</td><td>${placarCurto(g)}</td><td><span class="tag-lado ${lado(g)}">${esc(nt(timeEm.get(g.id)))}${lado(g) === "contra" ? ` · contra o ${refN}` : ""}</span></td><td><div class="mins">${mins.map(m => `<span class="min-chip">${m.min == null ? "sem minuto" : fmtMin(m)}</span>`).join("")}${mins.length > 1 ? `<span class="meta" style="margin-left:4px">${mins.length} gols</span>` : ""}</div></td></tr>`).join("")}
        </table></div></div>`;
  })() : ""}
      <div><h3>Jogos que ${quemViu} ${verbo} <small class="meta" style="font-weight:500">${js.length} · o V/E/D é do time em que ele jogou</small></h3><div>
        ${[["pelo", `Pelo ${refN}`], ["contra", `Contra o ${refN}`], ["outro", "Outros jogos"]].filter(([k]) => grupos[k].length).map(([k, t]) => `<div class="sub-lado ${k}">${t} <span class="meta">· ${grupos[k].length}${k !== "pelo" && timesDe(k) ? " · pelo " + timesDe(k) : ""}</span></div><div class="lista-jogos rolagem-lista" style="max-height:330px">${[...grupos[k]].reverse().map(g => linhaJogo(g, timeEm.get(g.id))).join("")}</div>`).join("")}
      </div></div>
    </div>`;
  $("#modal-corpo").scrollTop = 0;
  mostrarModal("jogador");
}

function mostrarModal(tipo) {
  const m = $("#modal");
  m.hidden = false;
  m.dataset.tipo = tipo;
  m.scrollTop = 0;
  document.body.style.overflow = "hidden";
}
function fecharModal(mexerHash = true) {
  const m = $("#modal");
  if (m.hidden) return;
  m.hidden = true;
  document.body.style.overflow = "";
  if (mexerHash) salvarHash();
}

function linkificar(t) {
  return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

function abrirJogo(id, mexerHash = true) {
  const g = JOGO.get(id);
  if (!g) return;
  const mm = g.mm;
  const pen = notaPenaltis(g);
  const fam = familiaresNoJogo(g);
  const naFoto = new Set();
  g.fotos.forEach(f => f.pessoas.forEach(p => { if (!S.pessoas.get(p)?.familia) naFoto.add(p); }));
  const golsDe = t => g.gols.filter(x => x.time === t);
  const golHtml = x => `<span><span class="minuto">${fmtMin(x)}</span> <span class="${x.jog ? "nome-jog" : ""}" ${x.jog ? `data-jogador="${x.jog}"` : ""}>${esc(x.jog ? nomeJog(x.jog) : "?")}</span>${x.contra ? " (contra)" : ""}${x.classif ? ` <span class="tag-vaga" title="Gol que decidiu ${ehFinal(g) || tacaDaFinal(g) ? "o " : "a "}${rotTitulo(g)}">gol ${ehFinal(g) || tacaDaFinal(g) ? "do " : "da "}${rotTitulo(g)}</span>` : ""}</span>`;
  const goleadores = new Map();
  g.gols.forEach(x => { if (x.jog && !x.contra) goleadores.set(x.jog, (goleadores.get(x.jog) || 0) + 1); });
  const escal = t => {
    const ids = [...(g.escal.get(t) || [])];
    if (!g.escOrd.has(t)) ids.sort((a, b) => nomeJog(a).localeCompare(nomeJog(b), "pt-BR"));
    const tec = g.tecs.get(t);
    return `<div><h3>${esc(nt(t))}</h3>${ids.length ? `<ul>${ids.map(i => `<li><span class="nome-jog" data-jogador="${i}">${S.jogadores.get(i)?.hist ? '<span class="estrela">★</span> ' : ""}${esc(nomeJog(i))}</span>${goleadores.get(i) ? '<span class="gol-ico" title="gol"></span>'.repeat(goleadores.get(i)) : ""}</li>`).join("")}</ul>` : `<p class="meta">Escalação não registrada.</p>`}
      ${tec ? `<p class="meta" style="margin-top:8px">Técnico: <span class="nome-jog" data-jogador="${tec}">${esc(nomeJog(tec))}</span></p>` : ""}</div>`;
  };
  const fotosIds = g.fotos.map(f => f.id).join(",");
  const a = analise(g);
  const marcas = [];
  if (a?.virada) marcas.push(`Virada do ${esc(nt(F.ref))}`);
  if (a?.decisivo && resultado(g) !== "E") marcas.push(`Gol decisivo aos ${fmtMin(a.decisivo)}`);
  if (notaGolVaga(g)) marcas.push(esc(notaGolVaga(g)));
  $("#modal-corpo").innerHTML = `
    <div class="placar-modal">
      <div class="camp">${esc(g.camp)}${mm ? " · " + esc(mm.fase) + (mm.tipo ? ` (${mm.tipo === "Único" ? "jogo único" : "jogo de " + mm.tipo.toLowerCase()})` : "") : ""}</div>
      <div class="linha"><div class="tm">${esc(nt(g.m))}</div><div class="gg">${num(g.gm)} × ${num(g.gv)}</div><div class="tm">${esc(nt(g.v))}</div></div>
      <div class="quando">${cap(DIAS[g.dow])}, ${g.dia} de ${MESES[g.mes - 1]} de ${g.ano}${g.hora ? " · " + esc(g.hora) : ""}${g.est ? " · " + esc(g.est.curto) : ""}</div>
      ${pen ? `<div class="pen">${rotCampeao(g)}: ${esc(pen)}</div>` : ""}
      ${g.tit.map(t => `<div class="pen">🏆 ${esc(nt(t.campeao))} campeão: ${esc(t.titulo)}</div>`).join("")}
      ${g.hist ? `<div class="pen">★ Jogo histórico</div>` : ""}
      ${marcas.length ? `<div class="pen">${marcas.join(" · ")}</div>` : ""}
    </div>
    <div class="modal-corpo">
      <div><h3>Quem estava lá</h3><div class="pessoas-lista">${fam.length ? fam.map(chipPessoa).join("") : '<span class="meta">Ninguém registrado.</span>'}
        ${naFoto.size ? `<span class="meta" style="align-self:center">· nas fotos também: ${[...naFoto].map(nomePessoa).map(esc).join(", ")}</span>` : ""}</div></div>
      ${g.fotos.length ? `<div><h3>Fotos (${g.fotos.length})</h3><div class="fotos-jogo">${g.fotos.map(f => `<div data-foto="${f.id}" data-lista="${fotosIds}">${imgDrive(f.drive, 400)}</div>`).join("")}</div></div>` : ""}
      ${g.video ? `<div><a class="btn-video" href="${esc(g.video)}" target="_blank" rel="noopener">${ICO.play} Ver os gols no YouTube</a></div>` : ""}
      ${g.gols.length ? `<div><h3>Gols</h3><div class="linha-gols"><div class="col">${golsDe(g.m).map(golHtml).join("") || '<span class="meta">—</span>'}</div><div class="col dir">${golsDe(g.v).map(golHtml).join("") || '<span class="meta">—</span>'}</div></div></div>` : ""}
      <div><h3>Ficha</h3><div class="ficha">
        <div><span>Data</span>${cap(DIAS[g.dow])}, ${dataJogo(g)}</div>
        <div><span>Horário</span>${esc(g.hora || "–")}</div>
        <div><span>Estádio</span>${g.est ? `<a href="#" ${aplicarAttr({ estadio: g.est.id }, "jogos", false)}>${esc(g.est.nome)}</a>` : "–"}</div>
        <div><span>Cidade</span>${esc(cidadeTxt(g.est?.cidade) || "–")}</div>
        <div><span>Público</span>${milhar(g.pub)}</div>
        <div><span>Árbitro</span>${g.arb ? `<a href="#" ${aplicarAttr({ arbitro: g.arb }, "jogos", false)}>${esc(S.arbs.get(g.arb))}</a>` : "–"}</div>
        <div><span>Campeonato</span>${esc(g.camp || "–")}</div>
        ${mm ? `<div><span>Fase</span>${esc(mm.fase)}${mm.decisao ? " · " + esc(mm.decisao) : ""}</div>` : ""}
        ${comoDecidiu(g) ? `<div><span>${ehFinal(g) || tacaDaFinal(g) ? "Título" + (tacaDaFinal(g) ? " da " + tacaDaFinal(g) : "") + " decidido" : "Vaga decidida"} por</span><a href="#" ${aplicarAttr({ criterio: comoDecidiu(g) }, "jogos", false)}>${esc(comoDecidiu(g))}</a></div>` : ""}
      </div></div>
      ${g.obs ? `<div class="obs">${linkificar(g.obs)}</div>` : ""}
      ${g.escal.size || g.tecs.size ? `<div class="escalacoes">${escal(g.m)}${escal(g.v)}</div>` : ""}
    </div>`;
  mostrarModal("jogo");
  if (mexerHash) salvarHash({ jogo: id });
}

function abrirLightbox(lista, idx) {
  lbLista = lista;
  lbIdx = Math.max(0, idx);
  $("#lightbox").hidden = false;
  mostrarLb();
}
function mostrarLb() {
  const f = lbLista[lbIdx];
  if (!f) return;
  const img = $("#lb-img");
  delete img.dataset.t;
  img.dataset.drive = f.drive;
  img.dataset.w = 1600;
  img.onerror = () => {
    if (!img.dataset.t) { img.dataset.t = "1"; img.src = `https://lh3.googleusercontent.com/d/${f.drive}=w1600`; }
  };
  img.referrerPolicy = "no-referrer";
  img.src = thumb(f.drive, 1600);
  const g = f.jogo;
  const pessoas = [...f.pessoas].map(nomePessoa);
  $("#lb-legenda").innerHTML = `${f.leg ? `<b>${esc(f.leg)}</b><br>` : ""}${placarCurto(g)} · ${dataJogo(g)}${pessoas.length ? `<br>${esc(pessoas.join(", "))}` : ""}
    <br><a href="#" data-jogo="${g.id}">ver o jogo</a> · <a href="https://drive.google.com/file/d/${esc(f.drive)}/view" target="_blank" rel="noopener">abrir no Drive</a> · ${lbIdx + 1}/${lbLista.length}`;
  $(".lb-ant").style.visibility = lbLista.length > 1 ? "visible" : "hidden";
  $(".lb-prox").style.visibility = lbLista.length > 1 ? "visible" : "hidden";
}
function moverLb(d) {
  if (!lbLista.length) return;
  lbIdx = (lbIdx + d + lbLista.length) % lbLista.length;
  mostrarLb();
}
function fecharLightbox() {
  $("#lightbox").hidden = true;
}

function renderGaleria() {
  const todas = [...S.fotos.values()].sort((a, b) => (b.jogo.data + b.id).localeCompare(a.jogo.data + a.id) || b.id - a.id);
  const pessoasComFoto = [...S.pessoas.values()].filter(p => todas.some(f => f.pessoas.has(p.id)));
  pessoasComFoto.sort((a, b) => (b.familia - a.familia) || a.nome.localeCompare(b.nome));
  const jogosComFoto = [...new Set(todas.map(f => f.jogo))];
  const anos = [...new Set(todas.map(f => f.jogo.ano))].sort((a, b) => b - a);
  const fotos = todas.filter(f =>
    estado.galPessoas.every(p => f.pessoas.has(p)) &&
    (!estado.galSo || !estado.galPessoas.length || f.pessoas.size === estado.galPessoas.length) &&
    (!estado.galJogo || f.jogo.id === +estado.galJogo) &&
    (!estado.galAno || f.jogo.ano === +estado.galAno));
  const ids = fotos.map(f => f.id).join(",");
  $("#conteudo").innerHTML = `
    <div class="cabeca"><div><h1>Galeria</h1><p>${fotos.length} de ${todas.length} fotos</p></div></div>
    <div class="cartao pad" style="margin-bottom:16px;display:flex;flex-direction:column;gap:10px">
      <div class="linha-filtro"><span class="rotulo-mini">Quem está na foto</span>
        <select id="gal-fam"><option value="">Família…</option>${pessoasComFoto.filter(p => p.familia && !estado.galPessoas.includes(p.id)).map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}</select>
        <select id="gal-outros"><option value="">Outras pessoas…</option>${pessoasComFoto.filter(p => !p.familia && !estado.galPessoas.includes(p.id)).map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}</select>
        ${estado.galPessoas.map(id => `<button class="chip chip-ativo" data-galpessoa="${id}" title="Tirar do filtro">${esc(nomePessoa(id))} <span class="x">×</span></button>`).join("")}
        ${estado.galPessoas.length ? `<button class="chip ${estado.galSo ? "on" : ""}" data-galso title="Mostrar só as fotos em que aparecem apenas as pessoas escolhidas">Só esses</button>` : ""}
        ${estado.galPessoas.length > 1 ? `<button class="btn-link" data-gallimpar>limpar</button>` : ""}</div>
      <div class="linha-filtro"><span class="rotulo-mini">Jogo</span><select id="gal-jogo" style="max-width:420px"><option value="">todos os jogos</option>${jogosComFoto.map(g => `<option value="${g.id}" ${+estado.galJogo === g.id ? "selected" : ""}>${dataJogo(g)} · ${placarCurto(g)} (${g.fotos.length})</option>`).join("")}</select>
      <span class="rotulo-mini" style="margin-left:10px">Ano</span><select id="gal-ano"><option value="">todos</option>${anos.map(a => `<option ${+estado.galAno === a ? "selected" : ""}>${a}</option>`).join("")}</select>
      ${estado.galPessoas.length ? `<span class="meta">${estado.galSo ? `fotos só com ${estado.galPessoas.length > 1 ? "essas pessoas" : "essa pessoa"}, sem mais ninguém marcado` : estado.galPessoas.length > 1 ? "fotos com todas as pessoas escolhidas juntas" : ""}</span>` : ""}</div>
    </div>
    ${fotos.length ? `<div class="galeria">${fotos.map(f => `<figure data-foto="${f.id}" data-lista="${ids}">${imgDrive(f.drive, 400)}<figcaption><b>${dataJogo(f.jogo)}</b>${esc(nt(f.jogo.m))} ${num(f.jogo.gm)}×${num(f.jogo.gv)} ${esc(nt(f.jogo.v))}</figcaption></figure>`).join("")}</div>` : `<div class="vazio">Nenhuma foto com esses filtros.</div>`}`;
}

function renderHall() {
  const pid = estado.hall ? +estado.hall : null;
  const temP = g => pid == null ? familiaresNoJogo(g).length > 0 : g.pres.has(pid);
  const quem = pid == null ? "a família" : nomePessoa(pid);
  const jh = JOGOS.filter(g => g.hist && temP(g));
  const jogs = new Map();
  for (const g of JOGOS) {
    if (!temP(g)) continue;
    for (const id of g.emCampo) if (S.jogadores.get(id)?.hist) { if (!jogs.has(id)) jogs.set(id, []); jogs.get(id).push(g); }
  }
  const lj = [...jogs].sort((a, b) => b[1].length - a[1].length || nomeJog(a[0]).localeCompare(nomeJog(b[0])));
  const psH = posicoes(lj.map(x => x[1].length));
  const outrosDe = js => {
    const s = new Set();
    js.forEach(g => familiaresNoJogo(g).forEach(p => { if (p !== pid) s.add(p); }));
    return [...s].map(nomePessoa);
  };
  $("#conteudo").innerHTML = `
    <div class="cabeca"><div><h1>Hall da Fama</h1><p>Os jogos e os craques que ${esc(quem)} viu de perto</p></div>
      <label class="ordenar">De quem? <select id="sel-hall"><option value="">Família toda</option>${FAMILIA.map(p => `<option value="${p.id}" ${pid === p.id ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select></label></div>
    <div class="hall">
      <div><h2 class="h2b" style="font-size:21px">Jogos históricos <small class="meta" style="font-size:14px;text-transform:none">${jh.length}</small></h2>
        <div class="lista-jogos rolagem-lista hall-caixa">${jh.length ? [...jh].reverse().map(g => {
    const emCampo = [...g.emCampo].filter(i => S.jogadores.get(i)?.hist).map(nomeJog);
    const outros = outrosDe([g]);
    return `<div class="cartao hall-item" data-jogo="${g.id}" style="cursor:pointer">
            <div class="img">${g.fotos.length ? imgDrive(g.fotos[0].drive, 300) : '<span class="sem-foto"></span>'}</div>
            <div><h3>${placarCurto(g)}</h3><p class="meta">${dataJogo(g)} · ${esc(g.camp)}${g.est ? " · " + esc(g.est.curto) : ""}</p>
            ${g.obs ? `<p>${esc(g.obs)}</p>` : ""}
            ${emCampo.length ? `<p><b>Em campo:</b> ${esc(emCampo.join(", "))}</p>` : ""}
            <p><b>${pid == null ? "Estavam lá" : "Também viram"}:</b> ${esc((pid == null ? familiaresNoJogo(g).map(nomePessoa) : outros).join(", ") || "ninguém mais")}</p></div></div>`;
  }).join("") : `<div class="vazio">${esc(cap(quem))} ainda não tem jogos históricos.</div>`}</div></div>
      <div><h2 class="h2b" style="font-size:21px">Jogadores históricos <small class="meta" style="font-size:14px;text-transform:none">${lj.length}</small></h2>
        <div class="lista-jogos rolagem-lista hall-caixa">${lj.length ? lj.map(([id, js], iH) => {
    const j = S.jogadores.get(id);
    return `<div class="cartao hall-item">
            <div class="img" data-jogador="${id}" style="cursor:pointer">${j.foto ? `<img src="${esc(j.foto)}" referrerpolicy="no-referrer" alt="" loading="lazy" onerror="falhaImg(this)">` : `<span class="iniciais" style="font-size:36px">${esc(j.nome.split(" ").filter(Boolean).slice(0, 2).map(x => x[0]).join(""))}</span>`}</div>
            <div><h3 class="nome-jog" data-jogador="${id}"><span class="pos">${psH[iH]}º</span> ${esc(j.nome)}</h3><p class="meta">${esc(cap(quem))} viu ${js.length === 1 ? "1 jogo" : js.length + " jogos"} dele${(() => { const c = js.filter(g => (g.m === FLU || g.v === FLU) && timeDoJogador(g, id) !== FLU).length; return c ? ` · <span class="tag-lado contra">${c} contra o ${esc(nt(FLU))}</span>` : ""; })()}</p>
            ${j.desc ? `<p>${esc(j.desc)}</p>` : ""}
            ${pid != null ? `<p><b>Também viram:</b> ${esc(outrosDe(JOGOS.filter(g => [...g.emCampo].includes(id))).join(", ") || "ninguém mais")}</p>` : ""}
            <details><summary>Jogos</summary><ul>${js.map(g => `<li data-jogo="${g.id}">${dataJogo(g)} — ${placarCurto(g)}</li>`).join("")}</ul></details></div></div>`;
  }).join("") : `<div class="vazio">${esc(cap(quem))} ainda não viu nenhum jogador histórico em campo.</div>`}</div></div>
    </div>`;
}

let CAPAS = {};
try { CAPAS = JSON.parse(localStorage.getItem("capas") || "{}"); } catch (e) { CAPAS = {}; }
function capaDe(g) {
  return g.fotos.find(f => f.id === CAPAS[g.id]) || g.fotos[0];
}
function trocarCapa(id, passo) {
  const g = JOGO.get(id);
  const i = g.fotos.indexOf(capaDe(g));
  CAPAS[id] = g.fotos[(i + passo + g.fotos.length) % g.fotos.length].id;
  try { localStorage.setItem("capas", JSON.stringify(CAPAS)); } catch (e) { }
  renderAba();
}

function carregarImg(drive) {
  return new Promise(res => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = `https://lh3.googleusercontent.com/d/${drive}=w1600`;
  });
}

function quebrar(ctx, txt, larg) {
  const pal = txt.split(" ");
  const linhas = [];
  let atual = "";
  for (const p of pal) {
    const t = atual ? atual + " " + p : p;
    if (ctx.measureText(t).width > larg && atual) { linhas.push(atual); atual = p; }
    else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function escreverLinhas(ctx, txt, x, y, larg, alt, max) {
  let linhas = quebrar(ctx, txt, larg);
  if (linhas.length > max) {
    linhas = linhas.slice(0, max);
    let u = linhas[max - 1];
    while (ctx.measureText(u + "…").width > larg && u.length) u = u.slice(0, -1);
    linhas[max - 1] = u + "…";
  }
  linhas.forEach((l, i) => ctx.fillText(l, x, y + i * alt));
  return y + linhas.length * alt;
}

async function desenharLembranca(g) {
  await document.fonts.ready;
  const W = 1080, H = 1350, FH = 720, M = 64;
  const fonte = (peso, tam) => `${peso} ${tam}px "Schibsted Grotesk", system-ui, sans-serif`;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const capa = g.fotos.length ? capaDe(g) : null;
  const img = capa ? await carregarImg(capa.drive) : null;
  if (img) {
    const esc2 = Math.max(W / img.naturalWidth, FH / img.naturalHeight);
    const w = img.naturalWidth * esc2, h = img.naturalHeight * esc2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, FH);
    ctx.clip();
    if (img.naturalHeight > img.naturalWidth) {
      if (typeof ctx.filter === "string") {
        ctx.filter = "blur(40px)";
        ctx.drawImage(img, (W - w * 1.2) / 2, (FH - h * 1.2) / 2, w * 1.2, h * 1.2);
        ctx.filter = "none";
        ctx.fillStyle = "rgba(0, 0, 0, .35)";
      } else {
        ctx.fillStyle = "#0e4b33";
      }
      ctx.fillRect(0, 0, W, FH);
      const w2 = img.naturalWidth * FH / img.naturalHeight;
      ctx.drawImage(img, (W - w2) / 2, 0, w2, FH);
    } else {
      ctx.drawImage(img, (W - w) / 2, (FH - h) * 0.3, w, h);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = "#0e4b33";
    ctx.fillRect(0, 0, W, FH);
    const cores = ["#8c1d3f", "#ffffff", "#3fa877"];
    cores.forEach((cor, i) => { ctx.fillStyle = cor; ctx.fillRect(W / 2 - 99 + i * 66, FH / 2 - 72, 66, 144); });
  }

  const anos = new Date().getFullYear() - g.ano;
  let y = FH + 78;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#8c1d3f";
  ctx.font = fonte(600, 30);
  ctx.fillText(`Há ${anos} ano${anos === 1 ? "" : "s"} · ${DIAS[g.dow]}, ${dataJogo(g)}`, M, y);

  y += 84;
  let tam = 64;
  const placar = `${nt(g.m)}  ${num(g.gm)} × ${num(g.gv)}  ${nt(g.v)}`;
  ctx.font = fonte(800, tam);
  while (ctx.measureText(placar).width > W - 2 * M && tam > 36) { tam -= 2; ctx.font = fonte(800, tam); }
  const p1 = `${nt(g.m)}  `, p2 = `${num(g.gm)} × ${num(g.gv)}`, p3 = `  ${nt(g.v)}`;
  let x = M;
  ctx.fillStyle = "#15201b"; ctx.fillText(p1, x, y); x += ctx.measureText(p1).width;
  ctx.fillStyle = "#8c1d3f"; ctx.fillText(p2, x, y); x += ctx.measureText(p2).width;
  ctx.fillStyle = "#15201b"; ctx.fillText(p3, x, y);

  y += 58;
  ctx.fillStyle = "#66706b";
  ctx.font = fonte(400, 29);
  const meta = [g.camp, g.mm?.fase, g.est ? g.est.curto + (g.est.cidade ? ", " + g.est.cidade.cidade : "") : "", g.pub ? milhar(g.pub) + " pessoas" : ""].filter(Boolean).join(" · ");
  y = escreverLinhas(ctx, meta, M, y, W - 2 * M, 40, 2);
  if (notaPenaltis(g)) y = escreverLinhas(ctx, rotCampeao(g) + ": " + notaPenaltis(g), M, y, W - 2 * M, 40, 1);

  const gols = g.gols.filter(z => z.jog).map(z => `${nomeJog(z.jog)} ${fmtMin(z)}${z.contra ? " (contra)" : ""}`);
  if (gols.length) {
    y += 14;
    ctx.fillStyle = "#15201b";
    ctx.font = fonte(400, 29);
    y = escreverLinhas(ctx, "Gols: " + gols.join(", "), M, y, W - 2 * M, 40, 3);
  }

  const fam = familiaresNoJogo(g).map(nomePessoa);
  if (fam.length) {
    y += 14;
    ctx.fillStyle = "#0e4b33";
    ctx.font = fonte(600, 29);
    escreverLinhas(ctx, "Na arquibancada: " + fam.join(", "), M, y, W - 2 * M, 40, Math.max(1, Math.floor((H - 110 - y) / 40)));
  }

  const cores = ["#8c1d3f", "#ffffff", "#3fa877"];
  ctx.fillStyle = "#0e4b33";
  ctx.fillRect(0, H - 76, W, 76);
  cores.forEach((cor, i) => { ctx.fillStyle = cor; ctx.fillRect(M + i * 12, H - 52, 10, 28); });
  ctx.fillStyle = "#ffffff";
  ctx.font = fonte(800, 28);
  ctx.fillText("Arquibancada da Família", M + 52, H - 28);

  return { blob: await new Promise(r => c.toBlob(r, "image/png")), semFoto: capa && !img };
}

function nomeArquivo(g) {
  const s = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return `lembranca_${g.ano}-${pad(g.mes)}-${pad(g.dia)}_${s(nt(g.m))}-x-${s(nt(g.v))}.png`;
}

async function exportarLembrancas(ids, botao) {
  const txt = botao.innerHTML;
  botao.disabled = true;
  botao.textContent = "Gerando...";
  const arquivos = [];
  let falhas = 0;
  for (const id of ids) {
    const g = JOGO.get(id);
    const r = await desenharLembranca(g);
    if (r.semFoto) falhas++;
    arquivos.push(new File([r.blob], nomeArquivo(g), { type: "image/png" }));
  }
  botao.disabled = false;
  botao.innerHTML = txt;
  const celular = matchMedia("(pointer: coarse)").matches;
  if (celular && navigator.canShare && navigator.canShare({ files: arquivos })) {
    try { await navigator.share({ files: arquivos }); } catch (e) { }
  } else {
    for (const f of arquivos) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      await new Promise(r => setTimeout(r, 400));
    }
  }
  if (falhas) alert(falhas === 1 ? "A foto não carregou, então a imagem saiu sem ela." : `${falhas} fotos não carregaram, então essas imagens saíram sem foto.`);
}

function renderLembrancas() {
  const hoje = new Date();
  const d = hoje.getDate(), m = hoje.getMonth() + 1, a = hoje.getFullYear();
  const md = `${pad(m)}-${pad(d)}`;
  const doDia = JOGOS.filter(g => g.data.slice(5) === md && g.ano < a).sort((x, y) => y.ano - x.ano);
  const proximas = [];
  for (let k = 1; k <= 366 && proximas.length < 4; k++) {
    const dt = new Date(a, m - 1, d + k);
    const s = `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    const js = JOGOS.filter(g => g.data.slice(5) === s && g.ano < dt.getFullYear());
    if (js.length) proximas.push({ k, dt, js });
  }
  const estsTodos = new Set(JOGOS.filter(g => familiaresNoJogo(g).length).map(g => g.est?.id).filter(Boolean));
  const ultimo = JOGOS.at(-1);
  const memoria = g => {
    const anos = a - g.ano;
    const fam = familiaresNoJogo(g);
    const fotosIds = g.fotos.map(f => f.id).join(",");
    const capa = g.fotos.length ? capaDe(g) : null;
    const outras = g.fotos.filter(f => f !== capa);
    const gols = g.gols.filter(x => x.jog).map(x => `${nomeJog(x.jog)} ${fmtMin(x)}${x.contra ? " (contra)" : ""}`);
    return `<div class="cartao lembranca" data-jogo="${g.id}">
      <div class="foto-grande ${capa ? "" : "sem"}" ${capa ? `data-foto="${capa.id}" data-lista="${fotosIds}"` : ""}>${capa ? imgDrive(capa.drive, 1000) : ""}${g.fotos.length > 1 ? `<button class="troca-foto ant" data-capa="${g.id}" data-passo="-1" title="Foto anterior">‹</button><button class="troca-foto prox" data-capa="${g.id}" data-passo="1" title="Próxima foto">›</button><span class="conta-foto">${g.fotos.indexOf(capa) + 1}/${g.fotos.length}</span>` : ""}</div>
      <div class="texto">
        <div class="ha-anos">Há ${anos} ano${anos === 1 ? "" : "s"} · ${DIAS[g.dow]}, ${dataJogo(g)}</div>
        <div class="placar-grande">${esc(nt(g.m))}<span class="g">${num(g.gm)} × ${num(g.gv)}</span>${esc(nt(g.v))}</div>
        <div class="meta">${esc(g.camp)}${g.mm ? " · " + esc(g.mm.fase) : ""}${g.est ? " · " + esc(g.est.curto) + (g.est.cidade ? ", " + esc(g.est.cidade.cidade) : "") : ""}${g.pub ? " · " + milhar(g.pub) + " pessoas" : ""}</div>
        ${notaPenaltis(g) ? `<div class="meta">${rotCampeao(g)}: ${esc(notaPenaltis(g))}</div>` : ""}
        ${gols.length ? `<div class="meta">Gols: ${esc(gols.join(", "))}</div>` : ""}
        ${g.video ? `<div><a class="btn-video" href="${esc(g.video)}" target="_blank" rel="noopener">${ICO.play} Ver os gols no YouTube</a></div>` : ""}
        ${g.obs ? `<div class="obs">${linkificar(g.obs)}</div>` : ""}
        <div class="pessoas-lista">${fam.map(chipPessoa).join("")}</div>
        ${outras.length ? `<div class="miniaturas">${outras.slice(0, 6).map(f => `<span data-foto="${f.id}" data-lista="${fotosIds}">${imgDrive(f.drive, 200)}</span>`).join("")}${outras.length > 6 ? `<span class="meta" style="align-self:center">+${outras.length - 6}</span>` : ""}</div>` : ""}
        <div><button class="btn" data-exportar="${g.id}">${ICO.baixar} Exportar lembrança</button></div>
      </div>
    </div>`;
  };
  $("#conteudo").innerHTML = `
    <section class="heroi">
      <div class="heroi-dia"><span class="faixa" aria-hidden="true"><i></i><i></i><i></i></span><span class="num">${d}</span></div>
      <div class="heroi-texto">
        <h1>${d} de ${MESES[m - 1]}</h1>
        <p>${doDia.length ? `A família já esteve na arquibancada neste dia ${doDia.length === 1 ? "uma vez" : doDia.length + " vezes"}, em anos diferentes.` : `Nenhum jogo da família caiu num ${d} de ${MESES[m - 1]}. As próximas lembranças estão logo abaixo.`}</p>
        <p class="totais">${JOGOS.length} jogos em ${estsTodos.size} estádios desde ${JOGOS[0]?.ano ?? ""}, com ${S.fotos.size} fotos.${ultimo ? ` Último jogo: <a data-jogo="${ultimo.id}">${placarCurto(ultimo)}</a>, em ${dataJogo(ultimo)}.` : ""}</p>
      </div>
    </section>
    ${doDia.length ? `<div class="secao"><h2>Lembranças de hoje${doDia.length > 1 ? ` <button class="btn" data-exportar="${doDia.map(g => g.id).join(",")}" style="margin-left:auto">${ICO.baixar} Exportar todas</button>` : ""}</h2><div class="grade" style="gap:18px">${doDia.map(memoria).join("")}</div></div>` : ""}
    ${proximas.length ? `<div class="secao"><h2>Próximas lembranças</h2><div class="grade g2">${proximas.map(p => `
      <div class="cartao pad"><div class="ha-anos">${p.k === 1 ? "Amanhã" : `Em ${p.k} dias`} · ${p.dt.getDate()} de ${MESES[p.dt.getMonth()]}</div>
        <div class="lista-jogos" style="margin-top:8px">${p.js.map(linhaMini).join("")}</div></div>`).join("")}</div></div>` : ""}`;
}

function linhaMini(g) {
  return `<div class="nome-jog" data-jogo="${g.id}" style="display:flex;gap:8px;align-items:center;padding:4px 0">${badge(g)} <b>${g.ano}</b> · ${placarCurto(g)}${g.fotos.length ? ` <span class="meta">${ICO.foto} ${g.fotos.length}</span>` : ""}</div>`;
}

iniciar();
