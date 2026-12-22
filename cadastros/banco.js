let SQL = null;
let db = null;
let arquivo = null;
let modificado = 0;
let versao = 0;

function guardados(modo, acao) {
  return new Promise((ok, erro) => {
    const pedido = indexedDB.open("cadastros-arquibancada", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("itens");
    pedido.onerror = () => erro(pedido.error);
    pedido.onsuccess = () => {
      const r = acao(pedido.result.transaction("itens", modo).objectStore("itens"));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    };
  });
}

function lerGuardado(chave) {
  return guardados("readonly", s => s.get(chave));
}

function guardar(chave, valor) {
  return guardados("readwrite", s => s.put(valor, chave));
}

async function carregarBanco() {
  const f = await arquivo.getFile();
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 15)) !== "SQLite format 3") {
    throw new Error("Esse arquivo não é um banco SQLite.");
  }
  if (bytes[18] === 2) {
    throw new Error("O banco está em modo WAL. No DB Browser, troque o Journal Mode para Delete e tente de novo.");
  }
  const novo = new SQL.Database(bytes);
  const r = novo.exec("SELECT COUNT(*) FROM sqlite_master WHERE name IN ('jogos_completos', 'presenca', 'tecnico_jogo', 'jogos_mata_mata')");
  if (r[0].values[0][0] !== 4) {
    novo.close();
    throw new Error("Esse banco não é o do Futebol e Família (faltam tabelas).");
  }
  novo.run("PRAGMA foreign_keys = ON");
  if (db) db.close();
  db = novo;
  modificado = f.lastModified;
  versao++;
}

async function recarregarSeMudou() {
  const f = await arquivo.getFile();
  if (f.lastModified !== modificado) {
    await carregarBanco();
    return true;
  }
  return false;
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

function gravar(acao) {
  return navigator.locks.request("banco-arquibancada", async () => {
    await recarregarSeMudou();
    let resultado;
    db.run("BEGIN");
    try {
      resultado = acao();
      db.run("COMMIT");
    } catch (e) {
      try { db.run("ROLLBACK"); } catch (_) {}
      throw e;
    }
    try {
      const bytes = db.export();
      db.run("PRAGMA foreign_keys = ON");
      const f = await arquivo.getFile();
      if (f.lastModified !== modificado) {
        throw new Error("O banco mudou enquanto eu salvava. Tente de novo.");
      }
      const saida = await arquivo.createWritable();
      try {
        await saida.write(bytes);
        await saida.close();
      } catch (e) {
        try { await saida.abort(); } catch (_) {}
        throw e;
      }
      modificado = (await arquivo.getFile()).lastModified;
      versao++;
    } catch (e) {
      try { await carregarBanco(); } catch (_) {}
      throw new Error("Nada foi salvo. Não consegui gravar no arquivo do banco (veja se ele está aberto no DB Browser). " + e.message);
    }
    return resultado;
  });
}
