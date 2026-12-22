function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "classe") no.className = v;
    else if (k.startsWith("on")) no.addEventListener(k.slice(2), v);
    else if (k in no && k !== "list" && k !== "role") no[k] = v;
    else no.setAttribute(k, v);
  }
  no.append(...filhos.flat(Infinity).filter(f => f !== null && f !== undefined && f !== false));
  return no;
}

function semAcento(t) {
  return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

let contador = 0;

function campo(rotulo, controle, tamanho = "", dica = "") {
  const alvo = controle.entrada || controle;
  if (!alvo.id) alvo.id = "campo" + ++contador;
  return el("div", { classe: "campo " + tamanho }, el("label", { htmlFor: alvo.id }, rotulo), controle.no || controle,
    dica && el("p", { classe: "dica" }, dica));
}

function linha(...campos) {
  return el("div", { classe: "linha" }, campos);
}

function marcar(rotulo, ligado = false, aoMudar = null) {
  const entrada = el("input", { type: "checkbox", checked: ligado, onchange: aoMudar });
  return { entrada, no: el("label", { classe: "marcar" }, entrada, rotulo) };
}

function combo({ opcoes, multi = false, texto = "Digite para buscar", aoMudar = () => {} }) {
  const id = "combo" + ++contador;
  let escolhidos = [];
  let visiveis = [];
  let todas = [];
  let foco = 0;

  const entrada = el("input", { type: "text", id, placeholder: texto, autocomplete: "off", role: "combobox",
    "aria-expanded": "false", "aria-autocomplete": "list", "aria-controls": id + "l" });
  const lista = el("ul", { classe: "combo-lista", id: id + "l", role: "listbox", hidden: true });
  const limpar = el("button", { classe: "combo-limpar", type: "button", hidden: true, "aria-label": "Limpar" }, "×");
  const caixa = el("div", { classe: "combo-caixa" }, entrada);
  const no = el("div", { classe: "combo" }, caixa, limpar, lista);

  function pintar() {
    if (multi) {
      caixa.replaceChildren(...escolhidos.map(o => el("span", { classe: "ficha" }, o.nome,
        el("button", { type: "button", "aria-label": "Tirar " + o.nome, onclick: e => { e.stopPropagation(); tirar(o.id); } }, "×"))), entrada);
      entrada.placeholder = escolhidos.length ? "" : texto;
    } else {
      entrada.value = escolhidos.length ? escolhidos[0].nome : "";
      entrada.title = entrada.value;
    }
    limpar.hidden = !escolhidos.length;
  }

  function filtrar() {
    const atual = !multi && escolhidos.length && entrada.value === escolhidos[0].nome;
    const termos = atual ? [] : semAcento(entrada.value).split(/\s+/).filter(Boolean);
    const usados = new Set(multi ? escolhidos.map(o => o.id) : []);
    visiveis = todas.filter(o => !usados.has(o.id) && termos.every(t => o.busca.includes(t))).slice(0, 80);
    foco = 0;
    desenhar();
  }

  function desenhar() {
    lista.replaceChildren(...(visiveis.length ? visiveis.map((o, i) => el("li", {
      id: `${id}o${i}`, classe: i === foco ? "foco" : "", role: "option", "aria-selected": String(i === foco),
      onmousedown: e => { e.preventDefault(); escolher(o); },
      onmousemove: () => { if (foco !== i) mover(i); }
    }, o.nome)) : [el("li", { classe: "nada" }, "Nada encontrado")]));
    lista.scrollTop = 0;
    if (visiveis.length) entrada.setAttribute("aria-activedescendant", `${id}o${foco}`);
    else entrada.removeAttribute("aria-activedescendant");
  }

  function mover(i) {
    const itens = lista.children;
    itens[foco].className = "";
    itens[foco].setAttribute("aria-selected", "false");
    foco = i;
    itens[foco].className = "foco";
    itens[foco].setAttribute("aria-selected", "true");
    entrada.setAttribute("aria-activedescendant", `${id}o${foco}`);
  }

  function abrir() {
    if (!lista.hidden) return;
    todas = opcoes().map(o => ({ ...o, busca: semAcento(o.nome) }));
    lista.hidden = false;
    entrada.setAttribute("aria-expanded", "true");
    filtrar();
  }

  function fechar() {
    lista.hidden = true;
    entrada.setAttribute("aria-expanded", "false");
    entrada.removeAttribute("aria-activedescendant");
  }

  function escolher(o) {
    const item = { id: o.id, nome: o.nome };
    if (multi) {
      escolhidos.push(item);
      entrada.value = "";
      pintar();
      entrada.focus();
      filtrar();
    } else {
      escolhidos = [item];
      pintar();
      fechar();
    }
    aoMudar();
  }

  function tirar(alvo) {
    escolhidos = escolhidos.filter(o => o.id !== alvo);
    pintar();
    if (!lista.hidden) filtrar();
    aoMudar();
  }

  entrada.addEventListener("focus", () => { if (!multi) entrada.select(); abrir(); });
  entrada.addEventListener("click", abrir);
  entrada.addEventListener("input", () => { abrir(); filtrar(); });
  entrada.addEventListener("blur", () => {
    fechar();
    if (multi) entrada.value = "";
    else if (!entrada.value.trim() && escolhidos.length) { escolhidos = []; pintar(); aoMudar(); }
    else pintar();
  });
  entrada.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (lista.hidden) return abrir();
      if (!visiveis.length) return;
      mover((foco + (e.key === "ArrowDown" ? 1 : -1) + visiveis.length) % visiveis.length);
      lista.children[foco].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && !lista.hidden) {
      e.preventDefault();
      if (visiveis.length) escolher(visiveis[foco]);
    } else if (e.key === "Escape") {
      fechar();
    } else if (e.key === "Backspace" && multi && !entrada.value && escolhidos.length) {
      tirar(escolhidos[escolhidos.length - 1].id);
    }
  });
  caixa.addEventListener("click", e => { if (e.target === caixa) entrada.focus(); });
  limpar.addEventListener("click", () => { escolhidos = []; entrada.value = ""; pintar(); aoMudar(); });

  return {
    no, entrada,
    get valor() { return multi ? escolhidos.map(o => o.id) : (escolhidos.length ? escolhidos[0].id : null); },
    get nome() { return escolhidos.length ? escolhidos[0].nome : ""; },
    definir(v) {
      const ids = multi ? v : (v === null || v === undefined ? [] : [v]);
      const mapa = ids.length ? new Map(opcoes().map(o => [o.id, o.nome])) : new Map();
      escolhidos = ids.filter(i => mapa.has(i)).map(i => ({ id: i, nome: mapa.get(i) }));
      pintar();
    }
  };
}

function avisar(area, tipo, ...conteudo) {
  area.replaceChildren(el("div", { classe: "aviso " + tipo, role: tipo === "erro" ? "alert" : "status" }, conteudo));
}

function acao(rotulo, fazer, primario = true) {
  const area = el("div");
  const botao = el("button", { type: "button", classe: "btn" + (primario ? " btn-primario" : "") }, rotulo);
  botao.addEventListener("click", async () => {
    botao.disabled = true;
    botao.textContent = "Salvando…";
    motivo = rotulo;
    area.replaceChildren();
    try {
      const r = await fazer(area);
      if (r) avisar(area, "ok", r);
    } catch (e) {
      avisar(area, "erro", e.message || String(e));
    }
    botao.disabled = false;
    botao.textContent = rotulo;
  });
  return { botao, area, no: el("div", {}, el("div", { classe: "acoes" }, botao), area) };
}
