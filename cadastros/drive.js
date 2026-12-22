const PASTA_FOTOS = "1CExVwTA7CcyTMskVCKSWOiVlxShOaghE";
let fichaDrive = null;
let fichaVence = 0;
let googlePronto = null;

function driveId(texto) {
  const t = String(texto).trim();
  const m = t.match(/\/d\/([\w-]+)/) || t.match(/id=([\w-]+)/);
  return m ? m[1] : t;
}

function miniatura(id, tamanho = 600) {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId(id))}&sz=w${tamanho}`;
}

function linkDrive(id) {
  return `https://drive.google.com/drive/folders/${PASTA_FOTOS}https://drive.google.com/file/d/${id}/view?usp=sharing`;
}

function clienteGoogle() {
  return localStorage.getItem("cliente_google") || "";
}

function carregarGoogle() {
  if (!googlePronto) {
    googlePronto = new Promise((ok, erro) => {
      document.head.append(el("script", { src: "https://accounts.google.com/gsi/client", onload: ok, onerror: () => {
        googlePronto = null;
        erro(new Error("Não consegui carregar o login do Google. Confira a internet."));
      } }));
    });
  }
  return googlePronto;
}

async function entrarDrive() {
  if (fichaDrive && Date.now() < fichaVence) return;
  await carregarGoogle();
  await new Promise((ok, erro) => {
    google.accounts.oauth2.initTokenClient({
      client_id: clienteGoogle(),
      scope: "https://www.googleapis.com/auth/drive",
      callback: r => {
        if (r.error) return erro(new Error("O Google não liberou o acesso: " + (r.error_description || r.error)));
        fichaDrive = r.access_token;
        fichaVence = Date.now() + (Number(r.expires_in) - 120) * 1000;
        ok();
      },
      error_callback: e => erro(new Error(e.type === "popup_failed_to_open"
        ? "O navegador bloqueou a janela do Google. Libere pop-ups para esta página."
        : "O login do Google foi fechado antes de terminar."))
    }).requestAccessToken({ prompt: "" });
  });
}

async function pedirDrive(url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { ...opcoes.headers, Authorization: "Bearer " + fichaDrive } });
  if (!r.ok) {
    if (r.status === 401) fichaDrive = null;
    const erro = await r.json().catch(() => null);
    throw new Error("O Drive recusou: " + (erro && erro.error && erro.error.message || "erro " + r.status));
  }
  return r;
}

async function fotosNoDrive(idJogo) {
  const achadas = [];
  let pagina = "";
  do {
    const p = new URLSearchParams({ q: `'${PASTA_FOTOS}' in parents and trashed = false`, pageSize: "1000",
      fields: "nextPageToken, files(id, name, sha256Checksum)" });
    if (pagina) p.set("pageToken", pagina);
    const r = await (await pedirDrive("https://www.googleapis.com/drive/v3/files?" + p)).json();
    achadas.push(...r.files);
    pagina = r.nextPageToken;
  } while (pagina);
  return achadas.filter(f => f.name.includes(`_${idJogo}_`));
}

async function subirFoto(blob, nome) {
  const inicio = await pedirDrive("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": blob.type },
    body: JSON.stringify({ name: nome, parents: [PASTA_FOTOS] })
  });
  const r = await pedirDrive(inicio.headers.get("Location"), { method: "PUT", body: blob });
  return (await r.json()).id;
}

async function resumo(blob) {
  const h = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function girarFoto(f, graus) {
  const ext = (f.name.match(/\.[^.]+$/) || [".jpg"])[0].toLowerCase();
  if (graus % 360 === 0) return { blob: new Blob([f], { type: f.type || "image/jpeg" }), ext };
  const img = await createImageBitmap(f);
  const deitada = graus % 180 !== 0;
  const tela = el("canvas", { width: deitada ? img.height : img.width, height: deitada ? img.width : img.height });
  const c = tela.getContext("2d");
  c.translate(tela.width / 2, tela.height / 2);
  c.rotate(graus * Math.PI / 180);
  c.drawImage(img, -img.width / 2, -img.height / 2);
  const png = ext === ".png";
  const blob = await new Promise(ok => tela.toBlob(ok, png ? "image/png" : "image/jpeg", 0.95));
  return { blob, ext: png ? ".png" : ".jpg" };
}
