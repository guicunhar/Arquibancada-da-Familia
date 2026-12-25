const REPO = "https://api.github.com/repos/guicunhar/arquibancada-da-familia";
const RAMO = "banco";
const CAMINHO = "proj_futebol_familia.db";
let SQL = null;
let db = null;
let shaBanco = "";
let bytesBanco = null;
let versao = 0;
let motivo = "Cadastro";
let ultimaConferida = 0;

function chaveGithub() {
  return localStorage.getItem("chave_github") || "";
}

async function github(caminho, opcoes = {}) {
  let r;
  try {
    r = await fetch(REPO + caminho, { cache: "no-store", ...opcoes, headers: { Accept: "application/vnd.github+json",
      ...opcoes.headers, Authorization: "Bearer " + chaveGithub() } });
  } catch (_) {
    const e = new Error("Sem conexão com o GitHub. Confira a internet e tente de novo.");
    e.rede = true;
    throw e;
  }
  if (r.ok) return r;
  const corpo = await r.json().catch(() => ({}));
  const e = new Error(
    r.status === 401 ? "A chave do GitHub está errada ou venceu. Entre de novo com uma chave nova." :
    r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0" ? "O GitHub pediu uma pausa. Tente de novo mais tarde." :
    r.status === 403 ? "A chave do GitHub não tem permissão de escrita (Contents: Read and write) neste repositório." :
    "O GitHub respondeu com erro " + r.status + (corpo.message ? ": " + corpo.message : "") + ".");
  e.status = r.status;
  throw e;
}

function paraBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

async function shaGit(bytes) {
  const cabeca = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const tudo = new Uint8Array(cabeca.length + bytes.length);
  tudo.set(cabeca);
  tudo.set(bytes, cabeca.length);
  const h = await crypto.subtle.digest("SHA-1", tudo);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function shaNoGithub() {
  let r;
  try {
    r = await (await github("/git/trees/" + RAMO)).json();
  } catch (e) {
    if (e.status === 404) throw new Error("O banco ainda não está no GitHub. Rode o scripts/sincronizar.bat no computador e tente de novo.");
    throw e;
  }
  const item = r.tree.find(t => t.path === CAMINHO);
  if (!item) throw new Error("Não achei o " + CAMINHO + " no GitHub.");
  return item.sha;
}

async function carregarBanco(sha) {
  const alvo = sha || await shaNoGithub();
  const r = await github("/git/blobs/" + alvo, { cache: "force-cache", headers: { Accept: "application/vnd.github.raw+json" } });
  const bytes = new Uint8Array(await r.arrayBuffer());
  const novo = new SQL.Database(bytes);
  novo.run("PRAGMA foreign_keys = ON");
  novo.exec("SELECT COUNT(*) FROM jogos_completos");
  if (db) db.close();
  db = novo;
  bytesBanco = bytes;
  shaBanco = alvo;
  versao++;
}

async function recarregarSeMudou() {
  const sha = await shaNoGithub();
  ultimaConferida = Date.now();
  if (sha === shaBanco) return false;
  await carregarBanco(sha);
  return true;
}

function consulta(sql, params = []) {
  const st = db.prepare(sql);
  const linhas = [];
  try {
    st.bind(params);
    while (st.step()) linhas.push(st.getAsObject());
  } finally {
    st.free();
  }
  return linhas;
}

function executar(sql, params = []) {
  db.run(sql, params);
  return db.exec("SELECT last_insert_rowid()")[0].values[0][0];
}

function desfazer() {
  db.close();
  db = new SQL.Database(bytesBanco);
  db.run("PRAGMA foreign_keys = ON");
}

async function enviarBanco(bytes, esperado) {
  try {
    await github("/contents/" + CAMINHO, { method: "PUT", body: JSON.stringify({ message: motivo + " (cadastros)",
      content: paraBase64(bytes), sha: shaBanco, branch: RAMO }) });
    return true;
  } catch (e) {
    if (e.status === 409 || e.status === 422) return false;
    if ((e.rede || e.status >= 500) && await shaNoGithub().catch(() => "") === esperado) return true;
    throw e;
  }
}

function gravar(acao) {
  return navigator.locks.request("banco-arquibancada", async () => {
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      let resultado;
      db.run("BEGIN");
      try {
        resultado = acao();
        db.run("COMMIT");
      } catch (e) {
        try { db.run("ROLLBACK"); } catch (_) {}
        throw e;
      }
      const bytes = db.export();
      db.run("PRAGMA foreign_keys = ON");
      const novo = await shaGit(bytes);
      let foi;
      try {
        foi = await enviarBanco(bytes, novo);
      } catch (e) {
        desfazer();
        throw new Error("Nada foi salvo. " + e.message);
      }
      if (foi) {
        shaBanco = novo;
        bytesBanco = bytes;
        versao++;
        return resultado;
      }
      desfazer();
      await new Promise(ok => setTimeout(ok, 400));
      await recarregarSeMudou();
    }
    throw new Error("Nada foi salvo: o banco está mudando em outro aparelho. Tente de novo.");
  });
}

function dadosDoSite() {
  const linhas = sql => (db.exec(sql)[0] || { values: [] }).values;
  const escalacoes = [];
  let ultima = null;
  const temOrdem = linhas("PRAGMA table_info(jogador_jogo)").some(r => r[1] === "ordem");
  linhas(temOrdem
    ? "SELECT id_jogo, id_time, id_jogador, ordem FROM jogador_jogo ORDER BY id_jogo, id_time, ordem IS NULL, ordem, id_jogador"
    : "SELECT id_jogo, id_time, id_jogador, NULL FROM jogador_jogo ORDER BY id_jogo, id_time, id_jogador").forEach(([j, t, p, o]) => {
    if (!ultima || ultima[0] !== j || ultima[1] !== t) escalacoes.push(ultima = [j, t, [], 0]);
    ultima[2].push(p);
    if (o !== null) ultima[3] = 1;
  });
  return {
    gerado: new Date().toLocaleString("sv-SE").slice(0, 16),
    pessoas: linhas("SELECT id_pessoa, nome, familia, lista, foto FROM pessoa ORDER BY nome"),
    cidades: linhas("SELECT id_cidade, cidade, estado, pais FROM cidades"),
    times: linhas("SELECT id_time, time, id_cidade FROM times"),
    estadios: linhas("SELECT id_estadio, estadio, apelido, id_cidade FROM estadios"),
    campeonatos: linhas("SELECT id_campeonato, campeonato FROM campeonatos"),
    arbitros: linhas("SELECT id_arbitro, nome FROM arbitros"),
    jogos: linhas(`SELECT id_jogo, data, horario, id_mandante, gols_mandante, gols_visitante, id_visitante, id_estadio, id_campeonato,
                   id_arbitro, publico, historico, observacao, video FROM jogos ORDER BY data, horario`),
    mata_mata: linhas("SELECT id_jogo, fase, tipo_jogo, tipo_decisao, id_classificado, criterio, id_gol_classificacao FROM jogos_mata_mata"),
    jogadores: linhas(`SELECT id_jogador, nome, data_nascimento, historico, foto, descricao FROM jogador_tecnico
                       WHERE historico = 1 OR id_jogador IN (SELECT id_jogador FROM jogador_jogo)
                       OR id_jogador IN (SELECT id_jogador FROM tecnico_jogo) OR id_jogador IN (SELECT id_jogador FROM gols)`),
    escalacoes,
    tecnicos: linhas("SELECT id_jogo, id_jogador, id_time FROM tecnico_jogo"),
    gols: linhas(`SELECT id_jogo, id_time, id_jogador, minuto, contra, acrescimo, id_gol FROM gols
                  ORDER BY id_jogo, minuto IS NULL, minuto, COALESCE(acrescimo, 0), id_gol`),
    presenca: linhas("SELECT id_jogo, id_pessoa FROM presenca"),
    titulos: linhas("SELECT name FROM sqlite_master WHERE name = 'jogo_titulo'").length ? linhas("SELECT id_jogo, id_campeao, titulo FROM jogo_titulo") : [],
    fotos: linhas("SELECT id_foto, id_jogo, drive_id, legenda FROM foto ORDER BY id_jogo, id_foto").map(([f, j, d, l]) => [f, j, d ? driveId(d) : null, l]),
    foto_pessoa: linhas("SELECT id_foto, id_pessoa FROM foto_pessoa")
  };
}

async function publicarSite() {
  await navigator.locks.request("banco-arquibancada", recarregarSeMudou);
  const dados = dadosDoSite();
  const pasta = await (await github("/git/trees/main:site")).json();
  const sha = pasta.tree.find(t => t.path === "dados.json").sha;
  await github("/contents/site/dados.json", { method: "PUT", body: JSON.stringify({ message: "Atualiza dados do site (pela página de cadastros)",
    content: paraBase64(new TextEncoder().encode(JSON.stringify(dados))), sha, branch: "main" }) });
  return `Publicado com ${dados.jogos.length} jogos. O site atualiza em 1 ou 2 minutos.`;
}
