const SQL_PEND = `
    SELECT j.id_jogo, j.data, j.horario, m.time AS mandante, v.time AS visitante, j.gols_mandante AS gm, j.gols_visitante AS gv,
           j.id_estadio, j.id_campeonato, j.id_arbitro, j.publico,
           (SELECT COUNT(*) FROM jogador_jogo x WHERE x.id_jogo = j.id_jogo AND x.id_time = j.id_mandante) AS esc_m,
           (SELECT COUNT(*) FROM jogador_jogo x WHERE x.id_jogo = j.id_jogo AND x.id_time = j.id_visitante) AS esc_v,
           (SELECT COUNT(*) FROM jogador_jogo x WHERE x.id_jogo = j.id_jogo AND x.id_time IS NULL) AS esc_sem_time,
           (SELECT COUNT(*) FROM tecnico_jogo t WHERE t.id_jogo = j.id_jogo AND t.id_time = j.id_mandante) AS tec_m,
           (SELECT COUNT(*) FROM tecnico_jogo t WHERE t.id_jogo = j.id_jogo AND t.id_time = j.id_visitante) AS tec_v,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.id_time = j.id_mandante) AS gols_m,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.id_time = j.id_visitante) AS gols_v,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.id_jogador IS NULL AND g.contra = 0) AS gols_sem_autor,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.id_jogador IS NULL AND g.contra = 1) AS contra_sem_autor,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.minuto IS NULL) AS gols_sem_minuto,
           (SELECT COUNT(*) FROM gols g WHERE g.id_jogo = j.id_jogo AND g.id_jogador IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM jogador_jogo x WHERE x.id_jogo = g.id_jogo AND x.id_jogador = g.id_jogador)) AS autor_fora,
           (SELECT COUNT(*) FROM jogador_jogo x JOIN jogador_tecnico p ON p.id_jogador = x.id_jogador
               WHERE x.id_jogo = j.id_jogo AND p.data_nascimento IS NULL) AS sem_nasc,
           (SELECT COUNT(*) FROM foto f WHERE f.id_jogo = j.id_jogo) AS fotos,
           (SELECT COUNT(*) FROM foto f WHERE f.id_jogo = j.id_jogo
               AND NOT EXISTS (SELECT 1 FROM foto_pessoa fp WHERE fp.id_foto = f.id_foto)) AS fotos_sem_pessoa,
           (SELECT COUNT(*) FROM presenca pr WHERE pr.id_jogo = j.id_jogo) AS presencas,
           mm.fase, mm.tipo_decisao, mm.id_classificado, mm.criterio, mm.id_gol_classificacao
    FROM jogos j
    LEFT JOIN jogos_mata_mata mm ON mm.id_jogo = j.id_jogo
    JOIN times m ON m.id_time = j.id_mandante
    JOIN times v ON v.id_time = j.id_visitante
`;

const CRITERIOS = ["Vitória no jogo", "Placar agregado", "Gol fora de casa", "Vantagem da campanha"];
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
let jogoAtual = null;

const dataBr = d => d ? d.split("-").reverse().join("/") : "sem data";
const gols = g => g === null ? "-" : g;
const placar = r => `${r.mandante} ${gols(r.gols_mandante)} x ${gols(r.gols_visitante)} ${r.visitante}`;
const minutoGol = g => (g.minuto === null ? "?" : g.minuto + (g.acrescimo ? "+" + g.acrescimo : "")) + "'";

const pessoas = () => consulta("SELECT id_pessoa AS id, nome FROM pessoa ORDER BY nome");
const familia = () => consulta("SELECT id_pessoa AS id, nome FROM pessoa WHERE familia = 1 ORDER BY lista DESC, nome");
const times = () => consulta("SELECT id_time AS id, time AS nome FROM times ORDER BY time");
const cidades = () => consulta("SELECT id_cidade AS id, cidade || ' (' || IFNULL(estado, pais) || ')' AS nome FROM cidades ORDER BY cidade");
const estadios = () => consulta("SELECT id_estadio AS id, IFNULL(apelido, estadio) AS nome FROM estadios ORDER BY 2");
const campeonatos = () => consulta("SELECT id_campeonato AS id, campeonato AS nome FROM campeonatos ORDER BY campeonato");
const jogos = () => consulta("SELECT * FROM jogos_completos ORDER BY data DESC").map(r => ({ id: r.id_jogo, nome: `${dataBr(r.data)} · ${placar(r)}` }));

function jogadores(idTime = null) {
  const vistos = new Set();
  return consulta(`SELECT j.id_jogador AS id, j.nome, j.data_nascimento, j.historico,
                   j.id_jogador IN (SELECT id_jogador FROM jogador_jogo WHERE id_time = ?) AS do_time
                   FROM jogador_tecnico j ORDER BY do_time DESC, j.nome`, [idTime]).map(r => {
    let nome = r.nome + (r.data_nascimento ? ` (${dataBr(r.data_nascimento)})` : "");
    if (vistos.has(nome)) nome += ` #${r.id}`;
    vistos.add(nome);
    return { id: r.id, nome, historico: r.historico };
  });
}

function doisTimes(idJogo) {
  return consulta(`SELECT m.id_time AS idm, m.time AS m, v.id_time AS idv, v.time AS v FROM jogos j
                   JOIN times m ON m.id_time = j.id_mandante JOIN times v ON v.id_time = j.id_visitante
                   WHERE j.id_jogo = ?`, [idJogo])[0];
}

function escolherJogo(aoMudar, opcoes = jogos) {
  const c = combo({ opcoes, texto: "Busque por time, data ou placar", aoMudar: () => {
    if (c.valor) jogoAtual = c.valor;
    aoMudar();
  } });
  return c;
}

function acompanharJogo(c, desenhar) {
  const tela = { sujo: false, visto: 0 };
  tela.mostrar = () => {
    if (tela.sujo) return;
    if (c.valor === jogoAtual && tela.visto === versao) return;
    c.definir(jogoAtual);
    tela.visto = versao;
    desenhar();
  };
  return tela;
}

function escolherLado(rotulo) {
  const s = el("select");
  const no = campo(rotulo, s);
  no.hidden = true;
  return {
    no,
    get valor() { return Number(s.value); },
    atualizar(idJogo) {
      no.hidden = !idJogo;
      if (!idJogo) return;
      const d = doisTimes(idJogo);
      s.replaceChildren(el("option", { value: d.idm }, d.m), el("option", { value: d.idv }, d.v));
    }
  };
}

const ehFinal = fase => /^final\b/i.test((fase || "").trim());

function telaJogo(no) {
  const mandante = combo({ opcoes: times, texto: "Escolha o time", aoMudar: mudouTime });
  const visitante = combo({ opcoes: times, texto: "Escolha o time", aoMudar: mudouTime });
  const gm = el("input", { type: "number", min: 0, step: 1, value: 0, classe: "gols" });
  const gv = el("input", { type: "number", min: 0, step: 1, value: 0, classe: "gols" });
  const hoje = () => new Date().toLocaleDateString("sv-SE");
  const data = el("input", { type: "date", min: "1950-01-01", value: hoje() });
  const hora = el("input", { type: "time" });
  const estadio = combo({ opcoes: estadios, texto: "Escolha o estádio" });
  const camp = combo({ opcoes: campeonatos, texto: "Escolha o campeonato" });
  const quem = combo({ opcoes: familia, multi: true, texto: "Escolha as pessoas" });
  const observacao = el("textarea", { rows: 3, placeholder: "Ex.: Rodada dupla, título, primeiro jogo de alguém" });
  const historico = marcar("Jogo histórico");
  const mata = marcar("Jogo de mata-mata", false, mudouMata);
  const fase = el("input", { type: "text", placeholder: "Ex.: Semifinal, Final, Final (Taça Guanabara)", oninput: mudouMata });
  const tipo = el("select", {}, ["Ida", "Volta", "Único"].map(t => el("option", {}, t)));
  const decisao = el("select", { onchange: mudouMata }, ["", "Tempo Normal", "Prorrogação", "Pênaltis"].map(t => el("option", { value: t }, t || "Em branco")));
  const classificado = el("select");
  const criterio = el("select", {}, ["", ...CRITERIOS].map(t => el("option", { value: t }, t || "Escolha o critério")));
  const campoCriterio = campo("Como a vaga foi decidida", criterio);
  const campoClassificado = campo("Classificado", classificado, "c3");
  const blocoMata = el("div", {}, linha(campo("Fase", fase, "c3"), campo("Tipo de jogo", tipo, "c3"),
    campo("Decidido em", decisao, "c3"), campoClassificado, campoCriterio));

  function mudouTime() {
    const antes = classificado.value;
    classificado.replaceChildren(el("option", { value: "" }, "A definir"),
      ...[mandante, visitante].filter(t => t.valor).map(t => el("option", { value: t.valor }, t.nome)));
    if ([...classificado.options].some(o => o.value === antes)) classificado.value = antes;
  }
  function mudouMata() {
    blocoMata.hidden = !mata.entrada.checked;
    campoCriterio.hidden = decisao.value !== "Tempo Normal";
    campoCriterio.querySelector("label").textContent = ehFinal(fase.value) ? "Como o título foi decidido" : "Como a vaga foi decidida";
    campoClassificado.querySelector("label").textContent = ehFinal(fase.value) ? "Campeão" : "Classificado";
  }
  function numero(campoGol) {
    const n = Number(campoGol.value);
    if (campoGol.value === "" || !Number.isInteger(n) || n < 0) throw new Error("Confira o número de gols.");
    return n;
  }

  const salvar = acao("Salvar jogo", async area => {
    const m = mandante.valor, v = visitante.valor;
    if (!m || !v) throw new Error("Escolha o mandante e o visitante.");
    if (m === v) throw new Error("Mandante e visitante precisam ser times diferentes.");
    if (!data.value) throw new Error("Preencha a data.");
    const a = numero(gm), b = numero(gv);
    const novo = await gravar(() => {
      const igual = consulta("SELECT id_jogo FROM jogos WHERE data = ? AND id_mandante = ? AND id_visitante = ?", [data.value, m, v]);
      if (igual.length) throw new Error(`Esse jogo já está cadastrado (id ${igual[0].id_jogo}).`);
      const id = executar(`INSERT INTO jogos (id_mandante, gols_mandante, gols_visitante, id_visitante, id_estadio, data, horario, id_campeonato, historico, observacao)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m, a, b, v, estadio.valor, data.value, hora.value || null, camp.valor, historico.entrada.checked ? 1 : 0, observacao.value.trim() || null]);
      quem.valor.forEach(p => executar("INSERT INTO presenca (id_jogo, id_pessoa) VALUES (?, ?)", [id, p]));
      if (mata.entrada.checked) {
        executar(`INSERT INTO jogos_mata_mata (id_jogo, fase, tipo_jogo, tipo_decisao, id_classificado, criterio) VALUES (?, ?, ?, ?, ?, ?)`,
          [id, fase.value.trim() || null, tipo.value, decisao.value || null, Number(classificado.value) || null,
           decisao.value === "Tempo Normal" ? criterio.value || null : null]);
      }
      return id;
    });
    jogoAtual = novo;
    avisar(area, "ok", el("p", {}, `Jogo salvo: ${mandante.nome} ${a} x ${b} ${visitante.nome} (id ${novo}).`),
      el("a", { href: "#escalacao" }, "Escalação"), el("a", { href: "#gols" }, "Gols"), el("a", { href: "#foto" }, "Foto"), el("a", { href: "#partida" }, "Conferir"));
    [mandante, visitante, estadio, camp].forEach(c => c.definir(null));
    quem.definir([]);
    gm.value = gv.value = 0;
    data.value = hoje();
    hora.value = observacao.value = fase.value = decisao.value = criterio.value = "";
    tipo.value = "Ida";
    historico.entrada.checked = mata.entrada.checked = false;
    mudouTime();
    mudouMata();
  });

  no.append(
    linha(campo("Mandante", mandante, "c4"), campo("Gols", gm, "c2 curto"), campo("Gols", gv, "c2 curto"), campo("Visitante", visitante, "c4")),
    linha(campo("Data", data, "c3 curto"), campo("Horário", hora, "c2 curto"), campo("Estádio", estadio, "c3"), campo("Campeonato", camp, "c4")),
    linha(campo("Quem foi ao jogo", quem)), linha(campo("Observação", observacao)), historico.no, mata.no, blocoMata, salvar.no);
  mudouTime();
  mudouMata();
}

function telaEscalacao(no) {
  const corpo = el("div");
  let lados = [];
  const jogo = escolherJogo(() => { tela.sujo = false; tela.visto = versao; desenhar(); });
  const tela = acompanharJogo(jogo, desenhar);

  function desenhar() {
    corpo.replaceChildren();
    const idJ = jogo.valor;
    if (!idJ) return;
    const d = doisTimes(idJ);
    const sem = consulta("SELECT COUNT(*) AS n FROM jogador_jogo WHERE id_jogo = ? AND id_time IS NULL", [idJ])[0].n;
    if (sem) corpo.append(el("div", { classe: "aviso nota" }, `${sem} jogador(es) deste jogo estão sem time. Marque-os no time certo abaixo e salve.`));
    lados = [[d.idm, d.m], [d.idv, d.v]].map(([id, nome]) => {
      const conta = el("p", { classe: "dica" });
      const contar = () => { conta.textContent = `${jog.valor.length} jogador(es)`; };
      const jog = combo({ opcoes: () => jogadores(id), multi: true, aoMudar: () => { tela.sujo = true; contar(); } });
      const tec = combo({ opcoes: () => jogadores(id), texto: "Escolha o técnico", aoMudar: () => { tela.sujo = true; } });
      const atuais = consulta("SELECT id_jogador AS id FROM jogador_jogo WHERE id_jogo = ? AND id_time = ?", [idJ, id]).map(r => r.id);
      const tecAtual = consulta("SELECT id_jogador AS id FROM tecnico_jogo WHERE id_jogo = ? AND id_time = ?", [idJ, id]).map(r => r.id)[0];
      jog.definir(atuais);
      tec.definir(tecAtual);
      contar();
      corpo.append(el("h2", {}, nome), linha(campo("Técnico", tec, "c6")), linha(campo("Jogadores (titulares e quem entrou)", jog)), conta);
      return { id, nome, jog, tec, atuais, tecAtual };
    });
    corpo.append(el("p", { classe: "dica" }, "Quem já jogou pelo time aparece primeiro. Se alguém não aparecer, cadastre em Jogador / Técnico e volte: o que você marcou aqui continua."));
    const salvar = acao("Salvar escalação", async () => {
      const [a, b] = lados;
      const doB = new Set(b.jog.valor);
      if (a.jog.valor.some(i => doB.has(i)) || (a.tec.valor && a.tec.valor === b.tec.valor)) {
        throw new Error("A mesma pessoa foi marcada nos dois times.");
      }
      await gravar(() => lados.forEach(l => {
        const novos = l.jog.valor;
        l.atuais.filter(i => !novos.includes(i)).forEach(i =>
          executar("DELETE FROM jogador_jogo WHERE id_jogo = ? AND id_jogador = ? AND id_time = ?", [idJ, i, l.id]));
        novos.forEach(i => executar("INSERT OR REPLACE INTO jogador_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)", [idJ, i, l.id]));
        if (l.tec.valor) executar("INSERT OR REPLACE INTO tecnico_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)", [idJ, l.tec.valor, l.id]);
        else if (l.tecAtual) executar("DELETE FROM tecnico_jogo WHERE id_jogo = ? AND id_time = ?", [idJ, l.id]);
      }));
      lados.forEach(l => { l.atuais = l.jog.valor; l.tecAtual = l.tec.valor; });
      tela.sujo = false;
      tela.visto = versao;
      return `Escalação salva: ${lados.map(l => `${l.nome} ${l.atuais.length}`).join(", ")} jogador(es).`;
    });
    corpo.append(salvar.no);
  }

  no.append(linha(campo("Jogo", jogo)), corpo);
  return tela;
}

function jogadoresDoJogo(idJogo, idTime) {
  const emCampo = new Set(consulta("SELECT id_jogador AS id FROM jogador_jogo WHERE id_jogo = ? AND id_time = ?", [idJogo, idTime]).map(r => r.id));
  const todos = jogadores(idTime);
  return [...todos.filter(j => emCampo.has(j.id)), ...todos.filter(j => !emCampo.has(j.id))];
}

function inteiro(entrada, nome, minimo, maximo) {
  if (entrada.validity.badInput) throw new Error(`${nome}: digite só números.`);
  if (entrada.value === "") return null;
  const n = Number(entrada.value);
  if (!Number.isInteger(n) || n < minimo || n > maximo) throw new Error(`${nome}: use um número de ${minimo} a ${maximo}.`);
  return n;
}

function telaGols(no) {
  const corpo = el("div");
  let lados = [];
  let tirados = [];
  const jogo = escolherJogo(() => { tela.sujo = false; tela.visto = versao; desenhar(); });
  const tela = acompanharJogo(jogo, desenhar);
  const sujar = () => { tela.sujo = true; };

  function linhaGol(lado, outro, g) {
    const contra = marcar("Contra", Boolean(g.contra), sujar);
    const autor = combo({ opcoes: () => jogadoresDoJogo(jogo.valor, contra.entrada.checked ? outro.id : lado.id), texto: "Em branco se não souber", aoMudar: sujar });
    autor.definir(g.id_jogador);
    const minuto = el("input", { type: "number", min: 1, max: 120, inputMode: "numeric", value: g.minuto ?? "", oninput: sujar });
    const acrescimo = el("input", { type: "number", min: 0, max: 30, inputMode: "numeric", value: g.acrescimo || "", oninput: sujar });
    const item = { id: g.id_gol, contra, autor, minuto, acrescimo };
    item.no = el("div", { classe: "gol" }, linha(campo("Autor", autor, "c6"), campo("Minuto", minuto, "c2 curto"), campo("Acréscimo", acrescimo, "c2 curto"),
      el("div", { classe: "campo c2 gol-fim" }, contra.no, el("button", { type: "button", classe: "btn-link", onclick: () => {
        if (item.id) tirados.push(item.id);
        lado.itens = lado.itens.filter(x => x !== item);
        item.no.remove();
        sujar();
        lado.contar();
      } }, "Tirar"))));
    return item;
  }

  function desenhar() {
    corpo.replaceChildren();
    tirados = [];
    const idJ = jogo.valor;
    if (!idJ) return;
    const d = doisTimes(idJ);
    const p = consulta("SELECT gols_mandante, gols_visitante FROM jogos WHERE id_jogo = ?", [idJ])[0];
    lados = [{ id: d.idm, nome: d.m, placar: p.gols_mandante }, { id: d.idv, nome: d.v, placar: p.gols_visitante }];
    corpo.append(el("p", { classe: "dica" }, "Gol nos acréscimos: minuto 45 ou 90 e o resto em Acréscimo (90+6 é 90 e 6). Acima de 90, só gol de prorrogação. Gol contra entra no time que ganhou o gol."));
    lados.forEach((lado, i) => {
      const outro = lados[1 - i];
      const conta = el("small");
      const lista = el("div");
      lado.contar = () => { conta.textContent = ` ${lado.itens.length} de ${gols(lado.placar)} gol(s) do placar`; };
      lado.itens = consulta("SELECT * FROM gols WHERE id_jogo = ? AND id_time = ? ORDER BY minuto IS NULL, minuto, COALESCE(acrescimo, 0), id_gol", [idJ, lado.id])
        .map(g => linhaGol(lado, outro, g));
      lista.append(...lado.itens.map(x => x.no));
      lado.contar();
      corpo.append(el("h2", {}, lado.nome, conta), lista, el("button", { type: "button", classe: "btn", onclick: () => {
        const item = linhaGol(lado, outro, {});
        lado.itens.push(item);
        lista.append(item.no);
        sujar();
        lado.contar();
        item.autor.entrada.focus();
      } }, `Adicionar gol do ${lado.nome}`));
    });
    corpo.append(salvar.no);
  }

  const salvar = acao("Salvar gols", async area => {
    const idJ = jogo.valor;
    const linhas = lados.flatMap(lado => lado.itens.map((x, i) => {
      const nome = `${lado.nome}, gol ${i + 1}`;
      const minuto = inteiro(x.minuto, nome + ", minuto", 1, 120);
      const acrescimo = inteiro(x.acrescimo, nome + ", acréscimo", 0, 30) || 0;
      if (acrescimo && ![45, 90, 105, 120].includes(minuto)) throw new Error(`${nome}: acréscimo só vale com o minuto 45 ou 90 (na prorrogação, 105 ou 120).`);
      return { x, dados: [lado.id, x.autor.valor, minuto, x.contra.entrada.checked ? 1 : 0, minuto === null ? null : acrescimo] };
    }));
    await gravar(() => {
      tirados.forEach(g => {
        if (consulta("SELECT 1 FROM jogos_mata_mata WHERE id_gol_classificacao = ?", [g]).length) {
          throw new Error("Um dos gols que você tirou é o gol da vaga ou do título. Mude isso em Mata-mata e tente de novo.");
        }
        executar("DELETE FROM gols WHERE id_gol = ?", [g]);
      });
      linhas.forEach(l => {
        if (l.x.id) executar("UPDATE gols SET id_time = ?, id_jogador = ?, minuto = ?, contra = ?, acrescimo = ? WHERE id_gol = ?", [...l.dados, l.x.id]);
        else executar("INSERT INTO gols (id_time, id_jogador, minuto, contra, acrescimo, id_jogo) VALUES (?, ?, ?, ?, ?, ?)", [...l.dados, idJ]);
      });
    });
    tela.sujo = false;
    tela.visto = versao;
    desenhar();
    const falta = pendencias(consulta(SQL_PEND + " WHERE j.id_jogo = ?", [idJ])[0]).filter(f => f[0] === "Gols");
    avisar(area, falta.length ? "nota" : "ok", el("p", {}, "Gols salvos." + (falta.length ? " Ainda falta conferir:" : "")), falta.map(f => el("p", {}, f[1])));
  });

  no.append(linha(campo("Jogo", jogo)), corpo);
  return tela;
}

function telaFicha(no) {
  const corpo = el("div");
  const jogo = escolherJogo(() => { tela.sujo = false; tela.visto = versao; desenhar(); });
  const tela = acompanharJogo(jogo, desenhar);
  const sujar = () => { tela.sujo = true; };
  const arbitro = combo({ opcoes: () => consulta("SELECT id_arbitro AS id, nome FROM arbitros ORDER BY nome"), texto: "Escolha o árbitro", aoMudar: sujar });
  const novoArbitro = el("input", { type: "text", oninput: sujar });
  const publico = el("input", { type: "text", inputMode: "numeric", placeholder: "Ex.: 45.320", oninput: sujar });
  const video = el("input", { type: "text", inputMode: "url", placeholder: "Link do YouTube com os gols", oninput: sujar });
  const observacao = el("textarea", { rows: 3, oninput: sujar });

  function desenhar() {
    corpo.hidden = !jogo.valor;
    salvar.area.replaceChildren();
    if (!jogo.valor) return;
    const r = consulta("SELECT id_arbitro, publico, video, observacao FROM jogos WHERE id_jogo = ?", [jogo.valor])[0];
    arbitro.definir(r.id_arbitro);
    novoArbitro.value = "";
    publico.value = r.publico === null ? "" : r.publico.toLocaleString("pt-BR");
    video.value = r.video || "";
    observacao.value = r.observacao || "";
  }

  const salvar = acao("Salvar dados do jogo", async () => {
    const id = jogo.valor;
    const numero = publico.value.replace(/[.\s]/g, "");
    if (numero && !/^\d{1,6}$/.test(numero)) throw new Error("Público: digite só o número, como 45.320.");
    const link = video.value.trim();
    if (link && !/^https?:\/\/\S+$/.test(link)) throw new Error("O link do vídeo precisa começar com http e não ter espaços.");
    const nome = novoArbitro.value.trim().replace(/\s+/g, " ");
    await gravar(() => {
      let idArbitro = arbitro.valor;
      if (nome) {
        const igual = consulta("SELECT id_arbitro AS id, nome FROM arbitros").find(a => semAcento(a.nome) === semAcento(nome));
        idArbitro = igual ? igual.id : executar("INSERT INTO arbitros (nome) VALUES (?)", [nome]);
      }
      executar("UPDATE jogos SET id_arbitro = ?, publico = ?, video = ?, observacao = ? WHERE id_jogo = ?",
        [idArbitro, numero ? Number(numero) : null, link || null, observacao.value.trim() || null, id]);
    });
    tela.sujo = false;
    tela.visto = versao;
    desenhar();
    return "Dados do jogo salvos.";
  });

  corpo.append(linha(campo("Observação", observacao)), linha(campo("Árbitro", arbitro, "c6"), campo("Ou cadastre um árbitro novo", novoArbitro, "c6", "Se preencher aqui, vale este.")),
    linha(campo("Público", publico, "c4"), campo("Vídeo", video, "c8")), salvar.no);
  no.append(linha(campo("Jogo", jogo)), corpo);
  desenhar();
  return tela;
}

function telaPresenca(no) {
  const corpo = el("div");
  let atuais = [];
  const jogo = escolherJogo(() => { tela.sujo = false; tela.visto = versao; desenhar(); });
  const quem = combo({ opcoes: familia, multi: true, texto: "Escolha as pessoas", aoMudar: () => { tela.sujo = true; } });
  const tela = acompanharJogo(jogo, desenhar);
  const salvar = acao("Salvar presenças", async () => {
    const id = jogo.valor;
    const novos = quem.valor;
    await gravar(() => {
      novos.filter(p => !atuais.includes(p)).forEach(p => executar("INSERT OR IGNORE INTO presenca (id_jogo, id_pessoa) VALUES (?, ?)", [id, p]));
      atuais.filter(p => !novos.includes(p)).forEach(p => executar("DELETE FROM presenca WHERE id_jogo = ? AND id_pessoa = ?", [id, p]));
    });
    atuais = novos;
    tela.sujo = false;
    tela.visto = versao;
    return "Presenças atualizadas.";
  });

  function desenhar() {
    corpo.hidden = !jogo.valor;
    salvar.area.replaceChildren();
    if (!jogo.valor) return;
    atuais = consulta("SELECT pr.id_pessoa AS id FROM presenca pr JOIN pessoa p ON p.id_pessoa = pr.id_pessoa WHERE id_jogo = ? AND p.familia = 1 ORDER BY p.nome", [jogo.valor]).map(r => r.id);
    quem.definir(atuais);
  }

  corpo.append(linha(campo("Quem foi", quem, "", "Tire ou acrescente nomes e salve.")), salvar.no);
  no.append(linha(campo("Jogo", jogo)), corpo);
  desenhar();
  return tela;
}

function configDrive(aoMudar) {
  const cliente = el("input", { type: "text", value: clienteGoogle(), placeholder: "xxxxx.apps.googleusercontent.com" });
  const salvar = acao("Guardar ID", async () => {
    const v = cliente.value.trim();
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) throw new Error("O ID do cliente termina com .apps.googleusercontent.com.");
    localStorage.setItem("cliente_google", v);
    aoMudar();
    return "Guardado neste navegador.";
  });
  return el("details", { classe: "config", open: !clienteGoogle() },
    el("summary", {}, clienteGoogle() ? "Ligação com o Google Drive" : "Ligar ao Google Drive (só na primeira vez)"),
    el("ol", {},
      el("li", {}, "Abra ", el("a", { href: "https://console.cloud.google.com/apis/credentials", target: "_blank", rel: "noopener" }, "Credenciais no Google Cloud"), ", no mesmo projeto do Streamlit."),
      el("li", {}, "Criar credenciais → ID do cliente OAuth → Aplicativo da Web."),
      el("li", {}, "Em Origens JavaScript autorizadas, coloque ", el("code", {}, location.origin), "."),
      el("li", {}, "Copie o ID do cliente (não a chave secreta) e cole aqui.")),
    linha(campo("ID do cliente", cliente)), salvar.no);
}

function telaFoto(no) {
  let arquivos = [];
  const jogo = escolherJogo(mostrarSalvas);
  const quem = combo({ opcoes: pessoas, multi: true, texto: "Escolha as pessoas" });
  const legenda = el("input", { type: "text" });
  const link = el("input", { type: "text", placeholder: "Cole aqui o link de compartilhamento", oninput: previaLink });
  const imagemLink = el("img", { classe: "previa", hidden: true, alt: "Pré-visualização", referrerPolicy: "no-referrer" });
  const grade = el("div", { classe: "fotos" });
  const salvas = el("div");
  const entrada = el("input", { type: "file", multiple: true, accept: "image/*", onchange: () => { juntar(entrada.files); entrada.value = ""; } });
  const solta = el("label", { classe: "solta" }, entrada, "Arraste as fotos para cá ou clique para escolher");
  solta.addEventListener("dragover", e => { e.preventDefault(); solta.classList.add("sobre"); });
  solta.addEventListener("dragleave", () => solta.classList.remove("sobre"));
  solta.addEventListener("drop", e => { e.preventDefault(); solta.classList.remove("sobre"); juntar(e.dataTransfer.files); });
  const areaConfig = el("div");
  const blocoArquivo = el("div", {}, areaConfig, solta, grade);
  const blocoLink = el("div", { hidden: true }, linha(campo("Link da foto no Drive", link)), imagemLink);
  const modos = el("div", { classe: "segmentado" });
  let modo = "arquivo";

  function pintarModos() {
    modos.replaceChildren(...[["arquivo", "Enviar arquivo"], ["link", "Colar link"]].map(([m, t]) =>
      el("button", { type: "button", classe: m === modo ? "on" : "", "aria-pressed": String(m === modo), onclick: () => { modo = m; pintarModos(); } }, t)));
    blocoArquivo.hidden = modo !== "arquivo";
    blocoLink.hidden = modo !== "link";
  }
  function pintarConfig() {
    areaConfig.replaceChildren(configDrive(pintarConfig));
    if (clienteGoogle()) carregarGoogle().catch(() => {});
  }
  function previaLink() {
    imagemLink.hidden = !link.value.trim();
    if (link.value.trim()) imagemLink.src = miniatura(link.value);
  }
  function juntar(lista) {
    for (const f of lista) {
      if (f.type.startsWith("image/") || /\.(jpe?g|png|heic|webp)$/i.test(f.name)) arquivos.push({ f, graus: 0, url: URL.createObjectURL(f) });
    }
    pintarFotos();
  }
  function pintarFotos() {
    grade.replaceChildren(...arquivos.map(a => {
      const img = el("img", { src: a.url, alt: a.f.name });
      const quadro = el("div", { classe: "quadro" }, img);
      let abre = true;
      img.addEventListener("error", () => { abre = false; quadro.textContent = "Sem prévia deste formato. Ela será enviada como está."; });
      img.style.transform = `rotate(${a.graus}deg)`;
      const girar = g => { if (abre) { a.graus += g; img.style.transform = `rotate(${a.graus}deg)`; } };
      return el("div", { classe: "foto" }, quadro, el("div", { classe: "pe" },
        el("button", { type: "button", "aria-label": "Girar para a esquerda", onclick: () => girar(-90) }, "↺"),
        el("button", { type: "button", "aria-label": "Girar para a direita", onclick: () => girar(90) }, "↻"),
        el("button", { type: "button", onclick: () => { URL.revokeObjectURL(a.url); arquivos = arquivos.filter(x => x !== a); pintarFotos(); } }, "Tirar")));
    }));
  }
  function mostrarSalvas() {
    salvas.replaceChildren();
    if (!jogo.valor) return;
    const fotos = consulta(`SELECT f.drive_id, f.legenda, (SELECT GROUP_CONCAT(p.nome, ', ') FROM foto_pessoa fp JOIN pessoa p ON p.id_pessoa = fp.id_pessoa
                            WHERE fp.id_foto = f.id_foto) AS nomes FROM foto f WHERE f.id_jogo = ? ORDER BY f.id_foto`, [jogo.valor]);
    if (fotos.length) salvas.append(el("h2", {}, `Fotos já cadastradas neste jogo (${fotos.length})`), gradeFotos(fotos));
  }
  function salvarBanco(id, drive, ids) {
    return gravar(() => {
      const novo = executar("INSERT INTO foto (id_jogo, drive_id, legenda) VALUES (?, ?, ?)", [id, drive, legenda.value.trim() || null]);
      ids.forEach(p => {
        executar("INSERT INTO foto_pessoa (id_foto, id_pessoa) VALUES (?, ?)", [novo, p]);
        executar("INSERT OR IGNORE INTO presenca (id_jogo, id_pessoa) SELECT ?, id_pessoa FROM pessoa WHERE id_pessoa = ? AND familia = 1", [id, p]);
      });
      return novo;
    });
  }

  const salvar = acao("Salvar foto", async area => {
    const id = jogo.valor;
    const ids = quem.valor;
    if (!id) throw new Error("Escolha o jogo.");
    const feitas = [];
    if (modo === "link") {
      if (!link.value.trim()) throw new Error("Cole o link da foto.");
      feitas.push(`Foto salva (id ${await salvarBanco(id, driveId(link.value), ids)}).`);
      link.value = "";
      previaLink();
    } else {
      if (!arquivos.length) throw new Error("Escolha pelo menos uma foto.");
      if (!clienteGoogle()) throw new Error("Falta ligar ao Google Drive (veja os passos acima) ou use Colar link.");
      await entrarDrive();
      avisar(area, "nota", "Enviando para o Drive…");
      const noDrive = await fotosNoDrive(id);
      const data = consulta("SELECT data FROM jogos WHERE id_jogo = ?", [id])[0].data || "sem-data";
      let numero = consulta("SELECT COUNT(*) AS n FROM foto WHERE id_jogo = ?", [id])[0].n;
      noDrive.forEach(f => {
        const m = f.name.match(new RegExp(`_${id}_(\\d+)\\.`));
        if (m) numero = Math.max(numero, Number(m[1]));
      });
      try {
        for (const a of [...arquivos]) {
          const { blob, ext } = await girarFoto(a.f, a.graus);
          const marca = await resumo(blob);
          let foto = noDrive.find(f => f.sha256Checksum === marca);
          const ja = foto ? consulta("SELECT id_foto FROM foto WHERE instr(drive_id, ?) > 0", [foto.id]) : [];
          if (ja.length) {
            feitas.push(`${a.f.name} já estava cadastrada (${foto.name}, id ${ja[0].id_foto}).`);
          } else {
            if (!foto) {
              numero++;
              const nome = `${data}_${id}_${String(numero).padStart(2, "0")}${ext}`;
              foto = { id: await subirFoto(blob, nome), name: nome, sha256Checksum: marca };
              noDrive.push(foto);
            }
            feitas.push(`Foto salva (id ${await salvarBanco(id, linkDrive(foto.id), ids)}): ${foto.name}`);
          }
          URL.revokeObjectURL(a.url);
          arquivos = arquivos.filter(x => x !== a);
        }
      } catch (e) {
        pintarFotos();
        mostrarSalvas();
        throw new Error([...feitas, e.message].join(" "));
      }
      pintarFotos();
    }
    quem.definir([]);
    legenda.value = "";
    mostrarSalvas();
    avisar(area, "ok", feitas.map(t => el("p", {}, t)));
  });

  no.append(linha(campo("Jogo", jogo)), el("div", { style: "margin-bottom:14px" }, modos), blocoArquivo, blocoLink,
    el("div", { style: "height:14px" }), linha(campo("Quem aparece na foto", quem, "", "Quem é da família ganha presença no jogo automaticamente."), campo("Legenda (opcional)", legenda)),
    salvar.no, salvas);
  pintarModos();
  pintarConfig();
  return { mostrar() { if (!jogo.valor && jogoAtual) jogo.definir(jogoAtual); mostrarSalvas(); } };
}

function gradeFotos(fotos) {
  return el("div", { classe: "fotos" }, fotos.map(f => el("div", { classe: "foto" },
    el("a", { classe: "quadro", href: `https://drive.google.com/file/d/${encodeURIComponent(driveId(f.drive_id))}/view`, target: "_blank", rel: "noopener" },
      el("img", { src: miniatura(f.drive_id, 400), loading: "lazy", referrerPolicy: "no-referrer", alt: f.legenda || "Foto do jogo" })),
    el("div", { classe: "pe" }, [f.nomes, f.legenda].filter(Boolean).join(" · ") || "Ninguém marcado"))));
}

function telaMata(no) {
  const corpo = el("div");
  const vazios = marcar("Só jogos sem critério");
  const decisivos = () => consulta(`
    SELECT jc.*, mm.fase, (mm.criterio IS NULL AND mm.tipo_decisao = 'Tempo Normal') AS sem
    FROM jogos_mata_mata mm JOIN jogos_completos jc ON jc.id_jogo = mm.id_jogo
    WHERE mm.id_classificado IS NOT NULL ORDER BY jc.data DESC`)
    .filter(r => !vazios.entrada.checked || r.sem)
    .map(r => ({ id: r.id_jogo, nome: `${dataBr(r.data)} · ${placar(r)}${r.fase ? " · " + r.fase : ""}${r.sem ? " (sem critério)" : ""}` }));
  const jogo = escolherJogo(desenhar, decisivos);

  function desenhar() {
    corpo.replaceChildren();
    const id = jogo.valor;
    if (!id) return;
    const a = consulta("SELECT mm.*, t.time AS classificado FROM jogos_mata_mata mm JOIN times t ON t.id_time = mm.id_classificado WHERE mm.id_jogo = ?", [id])[0];
    const final = ehFinal(a.fase);
    const golsVaga = consulta(`SELECT g.*, jt.nome FROM gols g LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador
                               WHERE g.id_time = ? AND g.id_jogo = ? ORDER BY g.minuto, COALESCE(g.acrescimo, 0), g.id_gol`, [a.id_classificado, id]);
    const criterio = el("select", {}, ["", ...CRITERIOS].map(c => el("option", { value: c }, c || "Em branco")));
    criterio.value = a.criterio || "";
    const gol = el("select", {}, el("option", { value: "" }, golsVaga.length ? "Nenhum" : `Nenhum gol do ${final ? "campeão" : "classificado"} cadastrado`),
      golsVaga.map(g => el("option", { value: g.id_gol }, `${minutoGol(g)} ${g.nome || "sem autor"}${g.contra ? " (contra)" : ""}`)));
    gol.value = golsVaga.some(g => g.id_gol === a.id_gol_classificacao) ? a.id_gol_classificacao : "";
    const salvar = acao("Salvar mata-mata", async () => {
      await gravar(() => executar("UPDATE jogos_mata_mata SET criterio = ?, id_gol_classificacao = ? WHERE id_jogo = ?",
        [criterio.value || null, Number(gol.value) || null, id]));
      return "Mata-mata atualizado.";
    });
    corpo.append(el("p", { classe: "meta" }, `Decidido em: ${a.tipo_decisao || "—"} · ${final ? "Campeão" : "Classificado"}: ${a.classificado}`),
      linha(campo(final ? "Como o título foi decidido" : "Como a vaga foi decidida", criterio, "c6", `Só para ${final ? "títulos decididos" : "vagas decididas"} no tempo normal.`),
        campo(`Gol que decidiu ${final ? "o título" : "a vaga"} (${a.classificado})`, gol, "c6", `Deixe em branco se o time já ${final ? "era campeão" : "passava"} sem marcar.`)), salvar.no);
  }

  no.append(vazios.no, linha(campo("Jogo decisivo", jogo)), corpo);
}

function telaHistorico(no) {
  const corpo = el("div");
  const lista = el("div");
  const jogo = escolherJogo(desenhar);
  function desenhar() {
    corpo.replaceChildren();
    const marcados = consulta("SELECT * FROM jogos_completos WHERE historico = 1 ORDER BY data");
    lista.replaceChildren(el("h2", {}, `Jogos históricos marcados (${marcados.length})`),
      el("ul", { classe: "lista" }, marcados.map(g => el("li", {}, `${dataBr(g.data)} · ${placar(g)}`))));
    const id = jogo.valor;
    if (!id) return;
    const h = consulta("SELECT historico FROM jogos WHERE id_jogo = ?", [id])[0].historico;
    const botao = acao(h ? "Tirar do Hall da Fama" : "Marcar como histórico", async () => {
      await gravar(() => executar("UPDATE jogos SET historico = ? WHERE id_jogo = ?", [h ? 0 : 1, id]));
      desenhar();
    });
    corpo.append(el("p", {}, `Hoje este jogo ${h ? "é" : "não é"} histórico.`), botao.no);
  }
  no.append(linha(campo("Jogo", jogo)), corpo, lista);
  return acompanharJogo(jogo, desenhar);
}

function texto(entrada, falta) {
  const v = entrada.value.trim();
  if (!v && falta) throw new Error(falta);
  return v;
}

const TIPOS_PESSOA = [["lista", "Família, com lista de jogos"], ["tag", "Família, só tag de presença"], ["foto", "Só aparece em fotos"]];
const tipoPessoa = p => p.lista ? "lista" : p.familia ? "tag" : "foto";
const valoresTipo = t => [t === "foto" ? 0 : 1, t === "lista" ? 1 : 0];

function rosto(p) {
  return p.foto ? el("img", { classe: "rosto", src: p.foto, alt: "" }) : el("span", { classe: "rosto" }, p.nome.slice(0, 2));
}

function recorteFoto(aoMudar) {
  const LADO = 260;
  let img = null, x = 0, y = 0, zoom = 1, pego = null;
  const tela = el("canvas", { width: LADO, height: LADO, classe: "recorte", hidden: true });
  const barra = el("input", { type: "range", min: 1, max: 5, step: 0.01, value: 1, "aria-label": "Zoom", hidden: true });
  const entrada = el("input", { type: "file", accept: "image/*" });
  const escala = () => LADO / Math.min(img.width, img.height) * zoom;

  function pintar(alvo = tela, lado = LADO) {
    const e = escala(), k = lado / LADO;
    const l = img.width * e, a = img.height * e;
    x = Math.min(0, Math.max(LADO - l, x));
    y = Math.min(0, Math.max(LADO - a, y));
    const c = alvo.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.fillStyle = "#fff";
    c.fillRect(0, 0, lado, lado);
    c.drawImage(img, x * k, y * k, l * k, a * k);
  }
  function mostrar(sim) {
    tela.hidden = barra.hidden = !sim;
  }
  entrada.addEventListener("change", async () => {
    if (!entrada.files.length) return;
    try {
      img = await createImageBitmap(entrada.files[0]);
    } catch (_) {
      img = null;
      mostrar(false);
      return aoMudar("Não consegui abrir essa imagem. Use JPG ou PNG.");
    }
    zoom = 1;
    barra.value = 1;
    x = (LADO - img.width * escala()) / 2;
    y = (LADO - img.height * escala()) / 2;
    mostrar(true);
    pintar();
    aoMudar("");
  });
  barra.addEventListener("input", () => {
    const antes = escala();
    zoom = Number(barra.value);
    const r = escala() / antes;
    x = LADO / 2 - (LADO / 2 - x) * r;
    y = LADO / 2 - (LADO / 2 - y) * r;
    pintar();
  });
  tela.addEventListener("pointerdown", e => { pego = [e.clientX - x, e.clientY - y]; tela.setPointerCapture(e.pointerId); });
  tela.addEventListener("pointermove", e => { if (pego) { x = e.clientX - pego[0]; y = e.clientY - pego[1]; pintar(); } });
  tela.addEventListener("pointerup", () => { pego = null; });
  tela.addEventListener("pointercancel", () => { pego = null; });

  return {
    entrada,
    no: el("div", {}, entrada, tela, barra),
    get valor() {
      if (!img) return null;
      const saida = el("canvas", { width: 192, height: 192 });
      pintar(saida, 192);
      return saida.toDataURL("image/jpeg", 0.85);
    },
    limpar() { img = null; entrada.value = ""; mostrar(false); }
  };
}

function telaPessoa(no) {
  const opcoesTipo = () => TIPOS_PESSOA.map(([v, t]) => el("option", { value: v }, t));
  const nome = el("input", { type: "text" });
  const tipo = el("select", {}, opcoesTipo());
  tipo.value = "foto";
  const salvar = acao("Salvar pessoa", async () => {
    const n = texto(nome, "Digite o nome.");
    await gravar(() => {
      if (consulta("SELECT nome FROM pessoa").some(p => semAcento(p.nome) === semAcento(n))) throw new Error("Já existe uma pessoa com esse nome.");
      executar("INSERT INTO pessoa (nome, familia, lista) VALUES (?, ?, ?)", [n, ...valoresTipo(tipo.value)]);
    });
    nome.value = "";
    listar();
    return `${n} cadastrado(a).`;
  });

  const quem = combo({ opcoes: pessoas, texto: "Escolha a pessoa", aoMudar: abrir });
  const editar = el("div");
  const lista = el("div");
  const buscar = id => consulta("SELECT * FROM pessoa WHERE id_pessoa = ?", [id])[0];

  function abrir() {
    editar.replaceChildren();
    if (!quem.valor) return;
    const p = buscar(quem.valor);
    const novoTipo = el("select", { onchange: mudar }, opcoesTipo());
    novoTipo.value = tipoPessoa(p);
    const recado = el("p", { classe: "dica" });
    const recorte = recorteFoto(t => { recado.textContent = t || "Arraste a foto para centralizar o rosto e use a barra para aproximar."; });
    const atual = el("div", { classe: "foto-atual" }, rosto(p), p.foto ? "Foto de perfil atual" : "Ainda sem foto de perfil");
    const tirar = marcar("Tirar a foto atual");
    tirar.no.hidden = !p.foto;
    const blocoFoto = el("div", {}, atual, linha(campo(p.foto ? "Trocar a foto" : "Foto de perfil", recorte, "c6")), recado, tirar.no);
    const gravarPessoa = acao("Salvar alterações", async () => {
      const t = novoTipo.value;
      const nova = t === "lista" ? recorte.valor : null;
      await gravar(() => {
        const n = consulta("SELECT COUNT(*) AS n FROM presenca WHERE id_pessoa = ?", [p.id_pessoa])[0].n;
        if (t === "foto" && n) throw new Error(`${p.nome} tem presença em ${n} jogo(s). Tire as presenças antes ou use só tag.`);
        executar("UPDATE pessoa SET familia = ?, lista = ? WHERE id_pessoa = ?", [...valoresTipo(t), p.id_pessoa]);
        if (nova) executar("UPDATE pessoa SET foto = ? WHERE id_pessoa = ?", [nova, p.id_pessoa]);
        else if (tirar.entrada.checked) executar("UPDATE pessoa SET foto = NULL WHERE id_pessoa = ?", [p.id_pessoa]);
      });
      abrir();
      listar();
      avisar(resposta, "ok", `${p.nome} atualizado(a). Clique em Publicar no site para aparecer lá.`);
    });
    function mudar() {
      blocoFoto.hidden = novoTipo.value !== "lista";
    }
    mudar();
    editar.append(linha(campo("Tipo", novoTipo, "c6")), blocoFoto, gravarPessoa.no);
  }
  const resposta = el("div");
  quem.entrada.addEventListener("focus", () => resposta.replaceChildren());

  function listar() {
    const todas = consulta("SELECT * FROM pessoa ORDER BY nome");
    lista.replaceChildren(...TIPOS_PESSOA.map(([v, t]) => {
      const grupo = todas.filter(p => tipoPessoa(p) === v);
      return el("div", {}, el("h2", {}, t, el("small", {}, ` ${grupo.length}`)), el("div", { classe: "rostos" }, grupo.map(p =>
        el("button", { type: "button", classe: "pessoa", onclick: () => { quem.definir(p.id_pessoa); resposta.replaceChildren(); abrir(); tituloEditar.scrollIntoView({ block: "center" }); } },
          v === "lista" && rosto(p), p.nome))));
    }));
  }

  const tituloEditar = el("h2", {}, "Mudar tipo ou foto de perfil");
  no.append(linha(campo("Nome", nome, "c6"), campo("Tipo", tipo, "c6")), salvar.no,
    tituloEditar, linha(campo("Pessoa", quem, "c6")), editar, resposta, lista);
  return { mostrar: listar };
}

function telaTime(no) {
  const nome = el("input", { type: "text" });
  const cidade = combo({ opcoes: cidades, texto: "Escolha a cidade" });
  const salvar = acao("Salvar time", async () => {
    const n = texto(nome, "Digite o nome do time.");
    await gravar(() => {
      if (consulta("SELECT 1 FROM times WHERE time = ?", [n]).length) throw new Error("Esse time já está cadastrado.");
      executar("INSERT INTO times (time, id_cidade) VALUES (?, ?)", [n, cidade.valor]);
    });
    nome.value = "";
    cidade.definir(null);
    return `${n} cadastrado.`;
  });
  no.append(linha(campo("Nome do time", nome, "c6"), campo("Cidade", cidade, "c6")), salvar.no);
}

function telaEstadio(no) {
  const apelido = el("input", { type: "text", placeholder: "Ex.: Maracanã" });
  const oficial = el("input", { type: "text", placeholder: "Ex.: Estádio Jornalista Mário Filho" });
  const cidade = combo({ opcoes: cidades, texto: "Escolha a cidade" });
  const salvar = acao("Salvar estádio", async () => {
    const a = texto(apelido), o = texto(oficial);
    if (!a && !o) throw new Error("Digite pelo menos um dos nomes.");
    await gravar(() => executar("INSERT INTO estadios (estadio, id_cidade, apelido) VALUES (?, ?, ?)", [o || a, cidade.valor, a || o]));
    apelido.value = oficial.value = "";
    cidade.definir(null);
    return `${a || o} cadastrado.`;
  });
  no.append(linha(campo("Nome popular", apelido, "c6"), campo("Nome oficial", oficial, "c6"), campo("Cidade", cidade, "c6")), salvar.no);
}

function telaCidade(no) {
  const nome = el("input", { type: "text" });
  const pais = el("input", { type: "text", value: "Brasil" });
  const estado = el("input", { type: "text", maxLength: 2 });
  const salvar = acao("Salvar cidade", async () => {
    const n = texto(nome, "Digite o nome da cidade.");
    await gravar(() => executar("INSERT INTO cidades (cidade, estado, pais) VALUES (?, ?, ?)",
      [n, texto(estado).toUpperCase() || null, texto(pais) || "Brasil"]));
    nome.value = estado.value = "";
    return `${n} cadastrada.`;
  });
  no.append(linha(campo("Cidade", nome, "c6"), campo("Estado", estado, "c2", "Sigla, só no Brasil"), campo("País", pais, "c4")), salvar.no);
}

function telaCampeonato(no) {
  const nome = el("input", { type: "text" });
  const salvar = acao("Salvar campeonato", async () => {
    const n = texto(nome, "Digite o nome.");
    await gravar(() => {
      if (consulta("SELECT 1 FROM campeonatos WHERE campeonato = ?", [n]).length) throw new Error("Esse campeonato já está cadastrado.");
      executar("INSERT INTO campeonatos (campeonato) VALUES (?)", [n]);
    });
    nome.value = "";
    return `${n} cadastrado.`;
  });
  no.append(linha(campo("Nome do campeonato", nome, "c6")), salvar.no);
}

function telaJogador(no) {
  const nome = el("input", { type: "text" });
  const nasc = el("input", { type: "date", min: "1900-01-01" });
  const historico = marcar("Jogador histórico (aparece no Hall da Fama)");
  const foto = el("input", { type: "text", placeholder: "Endereço de qualquer imagem da internet", oninput: previa });
  const imagem = el("img", { classe: "previa", hidden: true, alt: "Pré-visualização", referrerPolicy: "no-referrer" });
  const descricao = el("textarea", { rows: 3 });
  const urlFoto = () => foto.value.includes("drive.google.com") ? miniatura(foto.value) : foto.value.trim();
  function previa() {
    imagem.hidden = !foto.value.trim();
    if (foto.value.trim()) imagem.src = urlFoto();
  }
  const salvar = acao("Salvar jogador", async () => {
    const n = texto(nome, "Digite o nome.");
    if (foto.value.trim() && !/^https?:\/\//.test(urlFoto())) throw new Error("O link da foto precisa começar com http.");
    await gravar(() => {
      if (consulta("SELECT 1 FROM jogador_tecnico WHERE nome = ? AND data_nascimento IS ?", [n, nasc.value || null]).length) {
        throw new Error("Já existe um jogador com esse nome e essa data de nascimento.");
      }
      executar("INSERT INTO jogador_tecnico (nome, data_nascimento, foto, descricao, historico) VALUES (?, ?, ?, ?, ?)",
        [n, nasc.value || null, urlFoto() || null, descricao.value.trim() || null, historico.entrada.checked ? 1 : 0]);
    });
    nome.value = nasc.value = foto.value = descricao.value = "";
    historico.entrada.checked = false;
    previa();
    return `${n} cadastrado.`;
  });

  const quemH = combo({ opcoes: () => jogadores().map(j => ({ id: j.id, nome: j.nome + (j.historico ? " ★" : "") })), texto: "Escolha o jogador", aoMudar: pintarH });
  const areaH = el("div");
  function pintarH() {
    areaH.replaceChildren();
    const id = quemH.valor;
    if (!id) return;
    const h = consulta("SELECT historico FROM jogador_tecnico WHERE id_jogador = ?", [id])[0].historico;
    areaH.append(acao(h ? "Tirar do Hall da Fama" : "Marcar como histórico", async () => {
      await gravar(() => executar("UPDATE jogador_tecnico SET historico = ? WHERE id_jogador = ?", [h ? 0 : 1, id]));
      quemH.definir(id);
      pintarH();
    }, false).no);
  }

  function marcarNoJogo(rotulo, rotuloLado, rotuloBotao, inserir) {
    const quem = combo({ opcoes: () => jogadores(), texto: "Escolha a pessoa" });
    const jogo = escolherJogo(() => lado.atualizar(jogo.valor));
    const lado = escolherLado(rotuloLado);
    const botao = acao(rotuloBotao, async () => {
      if (!quem.valor || !jogo.valor) throw new Error("Escolha a pessoa e o jogo.");
      const n = quem.nome;
      const r = await gravar(() => inserir(jogo.valor, quem.valor, lado.valor));
      quem.definir(null);
      return `${n} ${r}`;
    });
    return [linha(campo(rotulo, quem, "c6"), campo("Jogo", jogo, "c6"), lado.no), botao.no];
  }

  no.append(
    linha(campo("Nome (como era conhecido)", nome, "c8"), campo("Data de nascimento", nasc, "c4"), campo("Link da foto (opcional)", foto)),
    imagem, linha(campo("Descrição", descricao)), historico.no, salvar.no,
    el("h2", {}, "Marcar ou desmarcar como histórico"), linha(campo("Jogador", quemH)), areaH,
    el("h2", {}, "Marcar jogador em um jogo"),
    ...marcarNoJogo("Jogador", "Jogou por", "Salvar jogador no jogo", (j, p, t) => {
      if (consulta("SELECT 1 FROM jogador_jogo WHERE id_jogo = ? AND id_jogador = ?", [j, p]).length) throw new Error("Esse jogador já está marcado nesse jogo. Para trocar o time, use Escalação.");
      executar("INSERT INTO jogador_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)", [j, p, t]);
      return "marcado no jogo.";
    }),
    el("h2", {}, "Marcar técnico em um jogo"),
    ...marcarNoJogo("Técnico", "Técnico do", "Salvar técnico no jogo", (j, p, t) => {
      executar("INSERT OR REPLACE INTO tecnico_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)", [j, p, t]);
      return "marcado como técnico no jogo.";
    }));
}

function pendencias(r) {
  const p = [];
  const faltam = [[r.mandante, r.esc_m], [r.visitante, r.esc_v]].filter(l => l[1] < 11);
  if (faltam.length === 2) p.push(["Escalação total", `${r.mandante}: ${r.esc_m} e ${r.visitante}: ${r.esc_v} jogador(es) cadastrado(s)`]);
  else if (faltam.length === 1) p.push(["Escalação de um time", `${faltam[0][0]}: só ${faltam[0][1]} jogador(es) cadastrado(s)`]);
  if (!r.tec_m) p.push(["Técnico", `Técnico do ${r.mandante} em branco`]);
  if (!r.tec_v) p.push(["Técnico", `Técnico do ${r.visitante} em branco`]);
  if (r.gm !== null && r.gols_m !== r.gm) p.push(["Gols", `${r.mandante}: ${r.gols_m} de ${r.gm} gol(s) cadastrado(s)`]);
  if (r.gv !== null && r.gols_v !== r.gv) p.push(["Gols", `${r.visitante}: ${r.gols_v} de ${r.gv} gol(s) cadastrado(s)`]);
  if (r.gols_sem_autor) p.push(["Gols", `${r.gols_sem_autor} gol(s) sem autor`]);
  if (r.contra_sem_autor) p.push(["Gols", `${r.contra_sem_autor} gol(s) contra sem o jogador que fez`]);
  if (r.gols_sem_minuto) p.push(["Gols", `${r.gols_sem_minuto} gol(s) sem minuto`]);
  if (r.autor_fora) p.push(["Gols", `${r.autor_fora} autor(es) de gol fora da escalação`]);
  if (r.id_arbitro === null) p.push(["Árbitro", "Árbitro em branco"]);
  if (r.publico === null) p.push(["Público", "Público em branco"]);
  if (r.tipo_decisao === "Tempo Normal" && r.criterio === null) p.push(["Mata-mata", ehFinal(r.fase) ? "Critério do título em branco" : "Critério da vaga em branco"]);
  return p;
}

function telaPendencias(no) {
  const tipos = el("div", { classe: "tipos" });
  const lista = el("div");
  const ligados = new Set();
  let visto = 0;
  let jogosPend = [];
  function calcular() {
    visto = versao;
    jogosPend = consulta(SQL_PEND + " ORDER BY j.data DESC").map(r => ({ r, itens: pendencias(r) })).filter(x => x.itens.length);
    desenhar();
  }
  function desenhar() {
    const conta = {};
    jogosPend.forEach(x => new Set(x.itens.map(i => i[0])).forEach(t => { conta[t] = (conta[t] || 0) + 1; }));
    [...ligados].forEach(t => { if (!conta[t]) ligados.delete(t); });
    tipos.replaceChildren(...Object.keys(conta).sort().map(t => el("button", { type: "button", classe: "chip verde" + (ligados.has(t) ? " on" : ""),
      "aria-pressed": String(ligados.has(t)), onclick: () => { ligados.has(t) ? ligados.delete(t) : ligados.add(t); desenhar(); } }, t, el("span", {}, conta[t]))));
    const filtrados = jogosPend.map(x => ({ r: x.r, itens: x.itens.filter(i => !ligados.size || ligados.has(i[0])) })).filter(x => x.itens.length);
    if (!filtrados.length) return lista.replaceChildren(el("div", { classe: "aviso ok" }, "Nenhuma pendência no banco!"));
    lista.replaceChildren(el("p", { classe: "meta" }, `${filtrados.length} jogo(s)`), el("div", { classe: "rolagem" }, el("table", { classe: "tabela" },
      el("tr", {}, el("th", {}, "Data"), el("th", {}, "Jogo"), el("th", {}, "O que falta")),
      filtrados.map(({ r, itens }) => el("tr", {}, el("td", {}, dataBr(r.data)),
        el("td", {}, el("a", { href: "#partida", onclick: () => { jogoAtual = r.id_jogo; } }, `${r.mandante} ${gols(r.gm)} x ${gols(r.gv)} ${r.visitante}`)),
        el("td", {}, itens.map(i => el("div", {}, i[1]))))))));
  }
  no.append(tipos, lista);
  return { mostrar() { if (visto !== versao) calcular(); } };
}

function telaPartida(no) {
  const corpo = el("div");
  const jogo = escolherJogo(desenhar);
  function desenhar() {
    corpo.replaceChildren();
    const id = jogo.valor;
    if (!id) return;
    const r = consulta(`SELECT j.*, m.time AS mandante, v.time AS visitante, e.estadio, ci.cidade, ci.estado, ci.pais, ca.campeonato, a.nome AS arbitro
      FROM jogos j JOIN times m ON m.id_time = j.id_mandante JOIN times v ON v.id_time = j.id_visitante
      LEFT JOIN estadios e ON e.id_estadio = j.id_estadio LEFT JOIN cidades ci ON ci.id_cidade = e.id_cidade
      LEFT JOIN campeonatos ca ON ca.id_campeonato = j.id_campeonato LEFT JOIN arbitros a ON a.id_arbitro = j.id_arbitro WHERE j.id_jogo = ?`, [id])[0];
    const quem = consulta("SELECT p.nome FROM presenca pr JOIN pessoa p ON p.id_pessoa = pr.id_pessoa WHERE pr.id_jogo = ? ORDER BY p.nome", [id]).map(p => p.nome);
    const mm = consulta(`SELECT mm.*, t.time AS classificado, jt.nome AS autor, g.minuto, g.acrescimo FROM jogos_mata_mata mm
      LEFT JOIN times t ON t.id_time = mm.id_classificado LEFT JOIN gols g ON g.id_gol = mm.id_gol_classificacao
      LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador WHERE mm.id_jogo = ?`, [id])[0];
    const golsJogo = consulta(`SELECT g.*, jt.nome FROM gols g LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador
      WHERE g.id_jogo = ? ORDER BY g.minuto IS NULL, g.minuto, COALESCE(g.acrescimo, 0), g.id_gol`, [id]);
    const esc = consulta("SELECT jj.id_time, jt.nome, jt.historico FROM jogador_jogo jj JOIN jogador_tecnico jt ON jt.id_jogador = jj.id_jogador WHERE jj.id_jogo = ? ORDER BY jt.nome", [id]);
    const tec = consulta("SELECT tj.id_time, jt.nome FROM tecnico_jogo tj JOIN jogador_tecnico jt ON jt.id_jogador = tj.id_jogador WHERE tj.id_jogo = ?", [id]);
    const fotos = consulta(`SELECT f.*, (SELECT GROUP_CONCAT(p.nome, ', ') FROM foto_pessoa fp JOIN pessoa p ON p.id_pessoa = fp.id_pessoa WHERE fp.id_foto = f.id_foto) AS nomes
      FROM foto f WHERE f.id_jogo = ? ORDER BY f.id_foto`, [id]);
    const falta = pendencias(consulta(SQL_PEND + " WHERE j.id_jogo = ?", [id])[0]);
    const dados = [["Data", r.data ? `${dataBr(r.data)} (${DIAS[new Date(r.data + "T12:00").getDay()]})` : null], ["Horário", r.horario], ["Campeonato", r.campeonato],
      ["Estádio", r.estadio && r.estadio + (r.cidade ? `, ${r.cidade} (${r.estado || r.pais})` : "")], ["Árbitro", r.arbitro],
      ["Público", r.publico === null ? null : r.publico.toLocaleString("pt-BR")], ["Quem foi", quem.join(", ")]];
    if (mm) dados.push(["Mata-mata", [mm.fase, mm.tipo_jogo, mm.tipo_decisao, mm.classificado && (ehFinal(mm.fase) ? "campeão: " : "classificado: ") + mm.classificado, mm.criterio && (ehFinal(mm.fase) ? "título: " : "vaga: ") + mm.criterio.toLowerCase(),
      mm.id_gol_classificacao && `gol ${ehFinal(mm.fase) ? "do título" : "da vaga"}: ${mm.autor || "?"} (${minutoGol(mm)})`].filter(Boolean).join(" · ")]);
    if (r.observacao) dados.push(["Observação", r.observacao]);
    if (r.video && /^https?:\/\//.test(r.video)) dados.push(["Vídeo", el("a", { href: r.video, target: "_blank", rel: "noopener" }, "Abrir")]);
    corpo.append(el("h2", {}, placar(r) + (r.historico ? " ★" : "")),
      el("dl", { classe: "dados" }, dados.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v || "—")])),
      falta.length ? el("div", { classe: "aviso nota" }, falta.map(f => el("p", {}, f[1]))) : el("div", { classe: "aviso ok" }, "Este jogo está completo!"),
      el("div", { classe: "dois" }, [[r.id_mandante, r.mandante], [r.id_visitante, r.visitante]].map(([t, nome]) => el("div", {}, el("h2", {}, nome),
        el("ul", { classe: "lista" }, golsJogo.filter(g => g.id_time === t).map(g => el("li", {}, `${minutoGol(g)} ${g.nome || "autor não cadastrado"}${g.contra ? " (contra)" : ""}`))),
        el("h3", {}, "Técnico"), (tec.find(x => x.id_time === t) || {}).nome || "—",
        el("h3", {}, "Jogadores"), esc.filter(j => j.id_time === t).map(j => j.nome + (j.historico ? " ★" : "")).join(", ") || "—"))));
    if (fotos.length) corpo.append(el("h2", {}, "Fotos"), gradeFotos(fotos));
  }
  no.append(linha(campo("Jogo", jogo)), corpo);
  return acompanharJogo(jogo, desenhar);
}

const TELAS = [
  ["Jogo", [["jogo", "Novo jogo", telaJogo], ["escalacao", "Escalação", telaEscalacao], ["gols", "Gols", telaGols], ["ficha", "Observação, árbitro, público e vídeo", telaFicha], ["presenca", "Presença", telaPresenca], ["foto", "Foto", telaFoto],
    ["mata", "Mata-mata", telaMata], ["historico", "Jogo histórico", telaHistorico]]],
  ["Listas", [["jogador", "Jogador / Técnico", telaJogador], ["pessoa", "Pessoa", telaPessoa], ["time", "Time", telaTime], ["estadio", "Estádio", telaEstadio],
    ["cidade", "Cidade", telaCidade], ["campeonato", "Campeonato", telaCampeonato]]],
  ["Conferir", [["pendencias", "Pendências", telaPendencias], ["partida", "Partida", telaPartida]]]
];
const montadas = {};
let telaAberta = "";

function navegar() {
  if (!db) return;
  const todas = TELAS.flatMap(g => g[1]);
  const [id, titulo, montar] = todas.find(t => t[0] === location.hash.slice(1)) || todas[0];
  if (!montadas[id]) {
    const no = el("section", { classe: "tela" }, el("h1", {}, titulo));
    document.getElementById("telas").append(no);
    montadas[id] = { no, tela: montar(no) || {} };
  }
  for (const k in montadas) montadas[k].no.hidden = k !== id;
  document.querySelectorAll("#menu a").forEach(a => {
    const ativa = a.hash === "#" + id;
    a.classList.toggle("ativa", ativa);
    if (ativa) {
      a.setAttribute("aria-current", "page");
      if (a.parentNode.scrollWidth > a.parentNode.clientWidth) a.parentNode.scrollLeft = a.offsetLeft - 60;
    }
    else a.removeAttribute("aria-current");
  });
  if (telaAberta !== id) window.scrollTo({ top: 0, behavior: "instant" });
  telaAberta = id;
  if (montadas[id].tela.mostrar) montadas[id].tela.mostrar();
}

function entrar() {
  document.getElementById("entrada").hidden = true;
  document.getElementById("app").hidden = false;
  document.getElementById("chave").hidden = document.getElementById("publicar").hidden = false;
  navegar();
}

function telaEntrada(erro) {
  document.getElementById("app").hidden = true;
  document.getElementById("chave").hidden = document.getElementById("publicar").hidden = true;
  const area = document.getElementById("entrada");
  area.hidden = false;
  const chave = el("input", { type: "password", autocomplete: "off", placeholder: "github_pat_..." });
  const abrir = acao("Entrar", async () => {
    const nova = chave.value.trim();
    if (!nova && !chaveGithub()) throw new Error("Cole a chave do GitHub.");
    if (nova && !/^[\w-]+$/.test(nova)) throw new Error("Essa chave não parece completa. Copie de novo no GitHub.");
    if (nova) localStorage.setItem("chave_github", nova);
    await carregarBanco();
    entrar();
  });
  chave.addEventListener("keydown", e => { if (e.key === "Enter") abrir.botao.click(); });
  area.replaceChildren(el("h1", {}, "Cadastros da Arquibancada"),
    el("p", {}, "O banco fica no GitHub. Para alterar deste aparelho, cole a chave de acesso. É só na primeira vez."),
    linha(campo(chaveGithub() ? "Chave do GitHub (deixe em branco para usar a que já está aqui)" : "Chave do GitHub", chave)), abrir.no,
    el("details", { classe: "config", style: "margin-top:28px" }, el("summary", {}, "Como criar a chave"),
      el("ol", {},
        el("li", {}, "Abra ", el("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener" }, "Nova chave no GitHub"), " com a conta guicunhar."),
        el("li", {}, "Dê um nome e escolha a validade."),
        el("li", {}, "Em Repository access, marque Only select repositories e escolha Arquibancada-da-Familia."),
        el("li", {}, "Em Permissions, adicione Contents e troque para Read and write."),
        el("li", {}, "Clique em Generate token, copie e cole aqui.")),
      el("p", { classe: "dica" }, "A chave fica guardada só neste navegador. Não mande para ninguém e não use em computador emprestado.")));
  if (erro) avisar(abrir.area, "erro", erro);
}

async function iniciar() {
  document.getElementById("menu").append(...TELAS.flatMap(([grupo, itens]) =>
    [el("b", {}, grupo), ...itens.map(([id, titulo]) => el("a", { href: "#" + id }, titulo))]));
  document.getElementById("chave").addEventListener("click", () => {
    if (!confirm("Sair e apagar a chave do GitHub deste navegador?")) return;
    localStorage.removeItem("chave_github");
    location.reload();
  });
  const recado = document.getElementById("recado");
  const publicar = document.getElementById("publicar");
  publicar.addEventListener("click", async () => {
    publicar.disabled = true;
    avisar(recado, "nota", "Publicando no site…");
    try {
      avisar(recado, "ok", await publicarSite());
    } catch (e) {
      avisar(recado, "erro", "Não publiquei. " + e.message);
    }
    publicar.disabled = false;
    setTimeout(() => recado.replaceChildren(), 8000);
  });
  window.addEventListener("hashchange", navegar);
  document.addEventListener("visibilitychange", async () => {
    if (!db || document.hidden || Date.now() - ultimaConferida < 15000) return;
    try {
      if (await navigator.locks.request("banco-arquibancada", recarregarSeMudou)) navegar();
    } catch (_) {}
  });
  window.addEventListener("beforeunload", e => { if (Object.values(montadas).some(m => m.tela.sujo)) e.preventDefault(); });
  SQL = await initSqlJs({ locateFile: f => f });
  if (!chaveGithub()) return telaEntrada();
  document.getElementById("entrada").replaceChildren(el("div", { classe: "carregando" }, el("div", { classe: "bola" }), el("p", {}, "Abrindo o banco")));
  await carregarBanco();
  entrar();
}

iniciar().catch(e => telaEntrada(e.message));
