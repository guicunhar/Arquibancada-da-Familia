import hashlib
import io
import os
import re
import sqlite3
import sys
from datetime import date

import pandas as pd
import requests
import streamlit as st

DB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "proj_futebol_familia.db")
CREDENCIAIS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "credentials.json")
TOKEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "token.json")
PASTA_FOTOS = "1CExVwTA7CcyTMskVCKSWOiVlxShOaghE"
ESCOPOS = ["https://www.googleapis.com/auth/drive"]

st.set_page_config(page_title="Futebol e Família", layout="wide")

if not os.path.exists(DB) or os.path.getsize(DB) == 0:
    st.error(f"Não achei o banco em: {DB}")
    st.write("Coloque o arquivo futebol_familia.db na mesma pasta deste programa.")
    st.stop()


def conectar():
    con = sqlite3.connect(DB)
    con.execute("PRAGMA foreign_keys = ON")
    return con


def consulta(sql, params=()):
    con = conectar()
    df = pd.read_sql_query(sql, con, params=params)
    con.close()
    return df


def executar(sql, params=()):
    con = conectar()
    cur = con.execute(sql, params)
    con.commit()
    novo = cur.lastrowid
    con.close()
    return novo


def executar_varios(sql, lista):
    con = conectar()
    con.executemany(sql, lista)
    con.commit()
    con.close()


def opcoes(sql):
    df = consulta(sql)
    return dict(zip(df.iloc[:, 1], df.iloc[:, 0]))


def pessoas(so_familia=False):
    if so_familia:
        return opcoes("SELECT id_pessoa, nome FROM pessoa WHERE familia = 1 ORDER BY nome")
    return opcoes("SELECT id_pessoa, nome FROM pessoa ORDER BY nome")


def times():
    return opcoes("SELECT id_time, time FROM times ORDER BY time")


def cidades():
    return opcoes("SELECT id_cidade, cidade || ' (' || IFNULL(estado, pais) || ')' FROM cidades ORDER BY cidade")


def estadios():
    return opcoes("SELECT id_estadio, IFNULL(apelido, estadio) FROM estadios ORDER BY 2")


def campeonatos():
    return opcoes("SELECT id_campeonato, campeonato FROM campeonatos ORDER BY campeonato")


def lista_jogadores(id_time):
    df = consulta("""SELECT j.id_jogador, j.nome || IFNULL(' (' || strftime('%d/%m/%Y', j.data_nascimento) || ')', '') AS rotulo,
                     (SELECT COUNT(*) FROM jogador_jogo x WHERE x.id_jogador = j.id_jogador AND x.id_time = ?) AS vezes
                     FROM jogador_tecnico j ORDER BY vezes > 0 DESC, j.nome""", (id_time,))
    ops = {}
    for _, r in df.iterrows():
        nome = r["rotulo"]
        if nome in ops:
            nome += f" #{int(r['id_jogador'])}"
        ops[nome] = int(r["id_jogador"])
    return ops


def jogos():
    return opcoes("""
        SELECT id_jogo,
               data || '  |  ' || mandante || ' ' || IFNULL(gols_mandante, '-') || ' x ' ||
               IFNULL(gols_visitante, '-') || ' ' || visitante
        FROM jogos_completos ORDER BY data DESC
    """)


def link_foto(drive_id, tamanho=600):
    return f"https://drive.google.com/thumbnail?id={drive_id}&sz=w{tamanho}"


def pegar_drive_id(texto):
    texto = texto.strip()
    m = re.search(r"/d/([\w-]+)", texto)
    if m:
        return m.group(1)
    m = re.search(r"id=([\w-]+)", texto)
    if m:
        return m.group(1)
    return texto


def servico_drive():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow
    from googleapiclient.discovery import build

    creds = None
    if os.path.exists(TOKEN):
        creds = Credentials.from_authorized_user_file(TOKEN, ESCOPOS)
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except Exception:
            creds = None
    if not creds or not creds.valid:
        flow = InstalledAppFlow.from_client_secrets_file(CREDENCIAIS, ESCOPOS)
        creds = flow.run_local_server(port=0)
    with open(TOKEN, "w") as f:
        f.write(creds.to_json())
    return build("drive", "v3", credentials=creds)


def fotos_do_jogo_drive(servico, id_jogo):
    q = f"'{PASTA_FOTOS}' in parents and name contains '_{id_jogo}_' and trashed = false"
    return servico.files().list(q=q, fields="files(id, name, md5Checksum)", pageSize=100).execute().get("files", [])


def proximo_numero_foto(id_jogo, arquivos_drive):
    maior = int(consulta("SELECT COUNT(*) AS n FROM foto WHERE id_jogo = ?", (id_jogo,)).iloc[0, 0])
    for a in arquivos_drive:
        m = re.search(rf"_{id_jogo}_(\d+)\.", a["name"])
        if m:
            maior = max(maior, int(m.group(1)))
    return maior + 1


def link_drive(id_arquivo):
    return (f"https://drive.google.com/drive/folders/{PASTA_FOTOS}"
            f"https://drive.google.com/file/d/{id_arquivo}/view?usp=sharing")


def salvar_foto_banco(id_jogo, drive_id, legenda, ids_pessoas, ids_familia):
    con = conectar()
    cur = con.execute("INSERT INTO foto (id_jogo, drive_id, legenda) VALUES (?, ?, ?)", (id_jogo, drive_id, legenda))
    novo = cur.lastrowid
    con.executemany("INSERT INTO foto_pessoa (id_foto, id_pessoa) VALUES (?, ?)", [(novo, p) for p in ids_pessoas])
    con.executemany("INSERT OR IGNORE INTO presenca (id_jogo, id_pessoa) VALUES (?, ?)",
                    [(id_jogo, p) for p in ids_familia])
    con.commit()
    con.close()
    return novo


def foto_girada(arquivo, graus):
    from PIL import Image, ImageOps

    ext = os.path.splitext(arquivo.name)[1].lower() or ".jpg"
    img = Image.open(io.BytesIO(arquivo.getvalue()))
    orientacao = img.getexif().get(0x0112, 1)
    if graus % 360 == 0 and orientacao == 1:
        return arquivo.getvalue(), ext, arquivo.type or "image/jpeg"
    img = ImageOps.exif_transpose(img)
    if graus % 360:
        img = img.rotate(graus, expand=True)
    buf = io.BytesIO()
    if ext == ".png":
        img.save(buf, "PNG")
        return buf.getvalue(), ".png", "image/png"
    img.convert("RGB").save(buf, "JPEG", quality=95)
    return buf.getvalue(), ".jpg", "image/jpeg"


def subir_foto_drive(servico, dados, ext, tipo, id_jogo, data_jogo, numero):
    from googleapiclient.http import MediaIoBaseUpload

    nome = f"{data_jogo}_{id_jogo}_{numero:02d}{ext}"
    media = MediaIoBaseUpload(io.BytesIO(dados), mimetype=tipo)
    novo = servico.files().create(body={"name": nome, "parents": [PASTA_FOTOS]}, media_body=media,
                                  fields="id").execute()
    return nome, novo["id"]


@st.cache_data(ttl=600, show_spinner=False)
def baixar_foto(drive_id, tamanho):
    urls = [
        f"https://drive.google.com/thumbnail?id={drive_id}&sz=w{tamanho}",
        f"https://lh3.googleusercontent.com/d/{drive_id}=w{tamanho}",
        f"https://drive.google.com/uc?export=view&id={drive_id}",
    ]
    for url in urls:
        try:
            r = requests.get(url, timeout=15)
            if r.ok and r.headers.get("Content-Type", "").startswith("image"):
                return r.content
        except requests.RequestException:
            pass
    return None


def mostrar_foto(drive_id, tamanho=800, legenda=None):
    drive_id = pegar_drive_id(drive_id)
    img = baixar_foto(drive_id, tamanho)
    if img:
        st.image(img, width="stretch", caption=legenda)
    else:
        url = link_foto(drive_id, tamanho)
        st.markdown(f'<img src="{url}" referrerpolicy="no-referrer" style="width:100%; border-radius:6px;">',
                    unsafe_allow_html=True)
        if legenda:
            st.caption(legenda)
        st.markdown(f"[Abrir no Drive](https://drive.google.com/file/d/{drive_id}/view)")


def mostrar_imagem(link):
    if "drive.google.com" in link:
        mostrar_foto(link, 600)
    else:
        st.markdown(f'<img src="{link}" referrerpolicy="no-referrer" style="width:100%; border-radius:6px;">',
                    unsafe_allow_html=True)


def url_imagem(link):
    link = link.strip()
    if "drive.google.com" in link:
        return link_foto(pegar_drive_id(link))
    return link


DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]


def tabela_jogos(df):
    df = df.copy()
    df["dia"] = pd.to_datetime(df["data"]).dt.dayofweek.map(lambda d: DIAS[d])
    df["horario"] = df["horario"].fillna("")
    df["data"] = pd.to_datetime(df["data"]).dt.strftime("%d/%m/%Y")
    df["placar"] = df["gols_mandante"].astype("Int64").astype(str) + " x " + df["gols_visitante"].astype("Int64").astype(str)
    df["historico"] = df["historico"].map({1: "★", 0: ""})
    df = df[["data", "dia", "horario", "mandante", "placar", "visitante", "estadio", "campeonato", "historico"]]
    df.columns = ["Data", "Dia", "Horário", "Mandante", "Placar", "Visitante", "Estádio", "Campeonato", "Histórico"]
    st.dataframe(df, hide_index=True, width="stretch")


def data_br(d):
    return pd.to_datetime(d).strftime("%d/%m/%Y")


def placar(r):
    return f"{r['mandante']} {int(r['gols_mandante'])} x {int(r['gols_visitante'])} {r['visitante']}"


def painel(df, chave):
    df = df.copy()
    df["ano"] = pd.to_datetime(df["data"]).dt.year
    df["dia"] = pd.to_datetime(df["data"]).dt.dayofweek.map(lambda d: DIAS[d])
    todos_times = sorted(set(df["mandante"]) | set(df["visitante"]))

    f1, f2, f3, f4, f5 = st.columns(5)
    time = f1.selectbox("Time", todos_times, index=None, placeholder="Todos", key=chave + "_time")
    estadio = f2.selectbox("Estádio", sorted(df["estadio"].dropna().unique()), index=None, placeholder="Todos",
                           key=chave + "_est")
    campeonato = f3.selectbox("Campeonato", sorted(df["campeonato"].dropna().unique()), index=None, placeholder="Todos",
                              key=chave + "_camp")
    anos = sorted(df["ano"].unique())
    ano = f4.selectbox("Ano", anos, index=None, placeholder="Todos", key=chave + "_ano")
    dia = f5.selectbox("Dia da semana", DIAS, index=None, placeholder="Todos", key=chave + "_dia")

    if time:
        df = df[(df["mandante"] == time) | (df["visitante"] == time)]
    if estadio:
        df = df[df["estadio"] == estadio]
    if campeonato:
        df = df[df["campeonato"] == campeonato]
    if ano:
        df = df[df["ano"] == ano]
    if dia:
        df = df[df["dia"] == dia]

    if df.empty:
        st.info("Nenhum jogo com esses filtros.")
        return

    st.caption(f"{len(df)} jogo(s)")
    tabela_jogos(df.sort_values("data", ascending=False))


SQL_JOGOS = """
    SELECT jc.*, j.id_mandante, j.id_visitante, ci.pais
    FROM jogos_completos jc
    JOIN jogos j ON j.id_jogo = jc.id_jogo
    LEFT JOIN estadios e ON e.id_estadio = j.id_estadio
    LEFT JOIN cidades ci ON ci.id_cidade = e.id_cidade
"""

CRITERIOS = ["Vitória no jogo", "Placar agregado", "Gol fora de casa", "Vantagem da campanha"]

SQL_PEND = """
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
           mm.tipo_decisao, mm.id_classificado, mm.criterio, mm.id_gol_classificacao
    FROM jogos j
    LEFT JOIN jogos_mata_mata mm ON mm.id_jogo = j.id_jogo
    JOIN times m ON m.id_time = j.id_mandante
    JOIN times v ON v.id_time = j.id_visitante
"""


def pendencias_todos():
    return consulta(SQL_PEND)


def fmt_gol(x):
    return "-" if pd.isna(x) else str(int(x))


def lista_pendencias(r):
    p = []
    faltam = [(lado, n) for lado, n in [(r["mandante"], r["esc_m"]), (r["visitante"], r["esc_v"])] if n < 11]
    if len(faltam) == 2:
        p.append(("Escalação total", f"{r['mandante']}: {int(r['esc_m'])} e {r['visitante']}: {int(r['esc_v'])} jogador(es) cadastrado(s)"))
    elif len(faltam) == 1:
        lado, n = faltam[0]
        p.append(("Escalação de um time", f"{lado}: só {int(n)} jogador(es) cadastrado(s)"))
    if r["tec_m"] == 0:
        p.append(("Técnico", f"Técnico do {r['mandante']} em branco"))
    if r["tec_v"] == 0:
        p.append(("Técnico", f"Técnico do {r['visitante']} em branco"))
    if not pd.isna(r["gm"]) and r["gols_m"] != r["gm"]:
        p.append(("Gols", f"{r['mandante']}: {int(r['gols_m'])} de {int(r['gm'])} gol(s) cadastrado(s)"))
    if not pd.isna(r["gv"]) and r["gols_v"] != r["gv"]:
        p.append(("Gols", f"{r['visitante']}: {int(r['gols_v'])} de {int(r['gv'])} gol(s) cadastrado(s)"))
    if r["gols_sem_autor"] > 0:
        p.append(("Gols", f"{int(r['gols_sem_autor'])} gol(s) sem autor"))
    if r["contra_sem_autor"] > 0:
        p.append(("Gols", f"{int(r['contra_sem_autor'])} gol(s) contra sem o jogador que fez"))
    if r["gols_sem_minuto"] > 0:
        p.append(("Gols", f"{int(r['gols_sem_minuto'])} gol(s) sem minuto"))
    if r["autor_fora"] > 0:
        p.append(("Gols", f"{int(r['autor_fora'])} autor(es) de gol fora da escalação"))
    if pd.isna(r["id_arbitro"]):
        p.append(("Árbitro", "Árbitro em branco"))
    if pd.isna(r["publico"]):
        p.append(("Público", "Público em branco"))
    if r["tipo_decisao"] == "Tempo Normal" and pd.isna(r["criterio"]):
        p.append(("Mata-mata", "Critério da vaga em branco"))
    return p


st.title("Futebol e Família")

aba_consultas, aba_hall, aba_pend, aba_cadastros = st.tabs(["Consultas", "Hall da Fama", "Pendências", "Cadastros"])

with aba_consultas:
    c_pessoa, c_juntos, c_partida, c_fotos = st.tabs(["Jogos de uma pessoa", "Jogos juntos", "Partida", "Fotos"])

    with c_pessoa:
        lista = pessoas(True)
        nome = st.selectbox("Pessoa", list(lista), index=None, placeholder="Escolha uma pessoa", key="cp_pessoa")
        if nome:
            df = consulta(SQL_JOGOS + " JOIN presenca p ON p.id_jogo = jc.id_jogo WHERE p.id_pessoa = ? ORDER BY jc.data DESC",
                          (lista[nome],))
            if df.empty:
                st.info(f"{nome} ainda não tem jogos cadastrados.")
            else:
                painel(df, "cp")

    with c_juntos:
        lista = pessoas(True)
        nomes = st.multiselect("Pessoas", list(lista), placeholder="Escolha duas ou mais pessoas", key="cj_pessoas")
        if len(nomes) >= 2:
            ids = [lista[n] for n in nomes]
            marcas = ",".join("?" * len(ids))
            df = consulta(SQL_JOGOS + f"""
                WHERE jc.id_jogo IN (
                    SELECT id_jogo FROM presenca WHERE id_pessoa IN ({marcas})
                    GROUP BY id_jogo HAVING COUNT(DISTINCT id_pessoa) = ?
                ) ORDER BY jc.data DESC""", ids + [len(ids)])
            if df.empty:
                st.info("Essas pessoas ainda não foram juntas a nenhum jogo.")
            else:
                painel(df, "cj")
        elif len(nomes) == 1:
            st.caption("Escolha pelo menos mais uma pessoa.")

    with c_partida:
        lj = jogos()
        escolhido = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)",
                                 key="pa_jogo")
        if escolhido:
            id_j = lj[escolhido]
            r = consulta("""
                SELECT j.*, m.time AS mandante, v.time AS visitante, e.estadio, e.apelido, ci.cidade, ci.estado, ci.pais,
                       ca.campeonato, a.nome AS arbitro
                FROM jogos j
                JOIN times m ON m.id_time = j.id_mandante
                JOIN times v ON v.id_time = j.id_visitante
                LEFT JOIN estadios e ON e.id_estadio = j.id_estadio
                LEFT JOIN cidades ci ON ci.id_cidade = e.id_cidade
                LEFT JOIN campeonatos ca ON ca.id_campeonato = j.id_campeonato
                LEFT JOIN arbitros a ON a.id_arbitro = j.id_arbitro
                WHERE j.id_jogo = ?""", (id_j,)).iloc[0]

            estrela = " ★" if r["historico"] == 1 else ""
            st.header(f"{r['mandante']} {fmt_gol(r['gols_mandante'])} x {fmt_gol(r['gols_visitante'])} {r['visitante']}{estrela}")

            def texto(x):
                return "—" if pd.isna(x) or x == "" else str(x)

            dia = DIAS[pd.to_datetime(r["data"]).dayofweek] if pd.notna(r["data"]) else ""
            local = texto(r["estadio"])
            if pd.notna(r["cidade"]):
                local += f" — {r['cidade']}/{r['estado']}"
            publico = "—" if pd.isna(r["publico"]) else f"{int(r['publico']):,}".replace(",", ".")

            c1, c2 = st.columns(2)
            c1.markdown(f"**Data:** {data_br(r['data'])} ({dia})" if pd.notna(r["data"]) else "**Data:** —")
            c1.markdown(f"**Horário:** {texto(r['horario'])}")
            c1.markdown(f"**Campeonato:** {texto(r['campeonato'])}")
            c2.markdown(f"**Estádio:** {local}")
            c2.markdown(f"**Árbitro:** {texto(r['arbitro'])}")
            c2.markdown(f"**Público:** {publico}")

            mata = consulta("""
                SELECT mm.fase, mm.tipo_jogo, mm.tipo_decisao, t.time AS classificado, mm.criterio,
                       jt.nome AS gol_vaga, g.minuto AS gol_vaga_min
                FROM jogos_mata_mata mm LEFT JOIN times t ON t.id_time = mm.id_classificado
                LEFT JOIN gols g ON g.id_gol = mm.id_gol_classificacao
                LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador
                WHERE mm.id_jogo = ?""", (id_j,))
            if not mata.empty:
                m = mata.iloc[0]
                partes = [x for x in [m["fase"], m["tipo_jogo"], m["tipo_decisao"]] if pd.notna(x) and x]
                if pd.notna(m["classificado"]):
                    partes.append(f"classificado: {m['classificado']}")
                if pd.notna(m["criterio"]):
                    partes.append(f"vaga: {m['criterio'].lower()}")
                if pd.notna(m["gol_vaga_min"]):
                    partes.append(f"gol da vaga: {m['gol_vaga'] if pd.notna(m['gol_vaga']) else '?'} ({int(m['gol_vaga_min'])}')")
                st.markdown("**Mata-mata:** " + " · ".join(partes))
            if pd.notna(r["observacao"]) and r["observacao"]:
                st.markdown(f"**Observação:** {r['observacao']}")

            presentes = consulta("""
                SELECT p.nome FROM presenca pr JOIN pessoa p ON p.id_pessoa = pr.id_pessoa
                WHERE pr.id_jogo = ? ORDER BY p.nome""", (id_j,))
            st.markdown("**Quem foi:** " + (", ".join(presentes["nome"]) if not presentes.empty else "—"))

            st.subheader("Gols")
            gols = consulta("""
                SELECT g.minuto, g.contra, g.id_time, t.time, jt.nome
                FROM gols g
                JOIN times t ON t.id_time = g.id_time
                LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador
                WHERE g.id_jogo = ?
                ORDER BY g.minuto IS NULL, g.minuto""", (id_j,))
            if gols.empty:
                st.caption("Nenhum gol cadastrado.")
            else:
                g1, g2 = st.columns(2)
                for col, id_t, nome_t in [(g1, r["id_mandante"], r["mandante"]), (g2, r["id_visitante"], r["visitante"])]:
                    col.markdown(f"**{nome_t}**")
                    for _, g in gols[gols["id_time"] == id_t].iterrows():
                        minuto = f"{int(g['minuto'])}'" if pd.notna(g["minuto"]) else "?'"
                        autor = g["nome"] if pd.notna(g["nome"]) else "autor não cadastrado"
                        if g["contra"] == 1:
                            autor += " (contra)"
                        col.markdown(f"- ⚽ {minuto} {autor}")

            st.subheader("Escalações")
            esc = consulta("""
                SELECT jj.id_time, jt.nome, jt.data_nascimento, jt.historico
                FROM jogador_jogo jj JOIN jogador_tecnico jt ON jt.id_jogador = jj.id_jogador
                WHERE jj.id_jogo = ? ORDER BY jt.nome""", (id_j,))
            tec = consulta("""
                SELECT tj.id_time, jt.nome FROM tecnico_jogo tj JOIN jogador_tecnico jt ON jt.id_jogador = tj.id_jogador
                WHERE tj.id_jogo = ?""", (id_j,))
            e1, e2 = st.columns(2)
            for col, id_t, nome_t in [(e1, r["id_mandante"], r["mandante"]), (e2, r["id_visitante"], r["visitante"])]:
                col.markdown(f"**{nome_t}**")
                lado = esc[esc["id_time"] == id_t]
                if lado.empty:
                    col.caption("Escalação não cadastrada.")
                else:
                    for _, p in lado.iterrows():
                        marca = " ★" if p["historico"] == 1 else ""
                        col.markdown(f"- {p['nome']}{marca}")
                t = tec[tec["id_time"] == id_t]
                col.markdown("**Técnico:** " + (t.iloc[0]["nome"] if not t.empty else "—"))
            sem_time = esc[esc["id_time"].isna()]
            if not sem_time.empty:
                st.caption("Jogadores sem time definido: " + ", ".join(sem_time["nome"]))

            fotos = consulta("SELECT drive_id, legenda FROM foto WHERE id_jogo = ? ORDER BY id_foto", (id_j,))
            if not fotos.empty:
                st.subheader("Fotos")
                colunas = st.columns(3)
                for i, (_, f) in enumerate(fotos.iterrows()):
                    with colunas[i % 3]:
                        mostrar_foto(f["drive_id"], 800, f["legenda"] if pd.notna(f["legenda"]) else None)

    with c_fotos:
        lista = pessoas()
        jogos_com_foto = opcoes("""
            SELECT DISTINCT jc.id_jogo,
                   jc.data || '  |  ' || jc.mandante || ' ' || jc.gols_mandante || ' x ' || jc.gols_visitante || ' ' || jc.visitante
            FROM jogos_completos jc JOIN foto f ON f.id_jogo = jc.id_jogo
            ORDER BY jc.data DESC
        """)
        f1, f2 = st.columns(2)
        nomes = f1.multiselect("Pessoas na foto", list(lista), placeholder="Todas as fotos",
                               help="Com mais de uma pessoa, mostra só as fotos em que todas aparecem juntas.",
                               key="cf_pessoas")
        jogo = f2.selectbox("Jogo", list(jogos_com_foto), index=None, placeholder="Todos os jogos", key="cf_jogo")

        sql = """
            SELECT f.id_foto, f.drive_id, f.legenda, jc.data, jc.mandante, jc.gols_mandante, jc.gols_visitante, jc.visitante,
                   (SELECT GROUP_CONCAT(p.nome, ', ') FROM foto_pessoa fp JOIN pessoa p ON p.id_pessoa = fp.id_pessoa
                    WHERE fp.id_foto = f.id_foto) AS pessoas
            FROM foto f
            JOIN jogos_completos jc ON jc.id_jogo = f.id_jogo
            WHERE 1 = 1
        """
        params = []
        if jogo:
            sql += " AND f.id_jogo = ?"
            params.append(jogos_com_foto[jogo])
        if nomes:
            ids = [lista[n] for n in nomes]
            marcas = ",".join("?" * len(ids))
            sql += f""" AND f.id_foto IN (
                SELECT id_foto FROM foto_pessoa WHERE id_pessoa IN ({marcas})
                GROUP BY id_foto HAVING COUNT(DISTINCT id_pessoa) = ?)"""
            params += ids + [len(ids)]
        sql += " ORDER BY jc.data DESC, f.id_foto"
        df = consulta(sql, params)

        if df.empty:
            st.info("Nenhuma foto encontrada.")
        else:
            st.caption(f"{len(df)} foto(s)")
            colunas = st.columns(3)
            for i, (_, r) in enumerate(df.iterrows()):
                texto = f"{data_br(r['data'])} — {placar(r)}"
                if pd.notna(r["pessoas"]) and r["pessoas"]:
                    texto += f"\n\nNa foto: {r['pessoas']}"
                if pd.notna(r["legenda"]) and r["legenda"]:
                    texto += f"\n\n{r['legenda']}"
                with colunas[i % 3]:
                    mostrar_foto(r["drive_id"], 800, texto)

with aba_hall:
    lista = pessoas(True)
    nome = st.selectbox("Hall da Fama de", list(lista), index=None, placeholder="Escolha uma pessoa", key="h_pessoa")
    if nome:
        id_p = lista[nome]
        st.header(f"🏆 Hall da Fama de {nome}")

        lado_jogos, lado_jogadores = st.columns(2)

        with lado_jogos:
            st.subheader("Jogos históricos")
            jh = consulta(SQL_JOGOS + """
                JOIN presenca p ON p.id_jogo = jc.id_jogo
                WHERE p.id_pessoa = ? AND jc.historico = 1
                ORDER BY jc.data""", (id_p,))
            st.caption(f"{len(jh)} jogo(s)")
            with st.container(height=750):
                if jh.empty:
                    st.info(f"{nome} ainda não tem jogos históricos. Marque os jogos em Cadastros → Jogo histórico.")
                for _, r in jh.iterrows():
                    outros = consulta("""
                        SELECT p.nome FROM presenca pr JOIN pessoa p ON p.id_pessoa = pr.id_pessoa
                        WHERE pr.id_jogo = ? AND pr.id_pessoa <> ? ORDER BY p.nome""",
                                      (int(r["id_jogo"]), id_p))["nome"].tolist()
                    fotos_jogo = consulta("SELECT drive_id FROM foto WHERE id_jogo = ? ORDER BY id_foto", (int(r["id_jogo"]),))
                    jogadores_jogo = consulta("""
                        SELECT j.nome FROM jogador_jogo jj JOIN jogador_tecnico j ON j.id_jogador = jj.id_jogador
                        WHERE jj.id_jogo = ? AND j.historico = 1 ORDER BY j.nome""", (int(r["id_jogo"]),))["nome"].tolist()
                    with st.container(border=True):
                        c1, c2 = st.columns([1, 2])
                        with c1:
                            if fotos_jogo.empty:
                                st.markdown("<div style='font-size:56px; text-align:center;'>🏟️</div>", unsafe_allow_html=True)
                            else:
                                mostrar_foto(fotos_jogo.iloc[0]["drive_id"], 600)
                        with c2:
                            st.markdown(f"#### {placar(r)}")
                            local = r["estadio"] if pd.notna(r["estadio"]) else ""
                            if pd.notna(r["cidade"]):
                                local += f", {r['cidade']}"
                            st.markdown(f"{data_br(r['data'])} · {r['campeonato'] or ''} · {local}")
                            if jogadores_jogo:
                                st.markdown("**Em campo:** " + ", ".join(jogadores_jogo))
                            st.markdown("**Também viram:** " + (", ".join(outros) if outros else "ninguém mais"))
                            if len(fotos_jogo) > 1:
                                st.caption(f"{len(fotos_jogo)} fotos deste jogo na aba Fotos")

        with lado_jogadores:
            st.subheader("Jogadores históricos")
            jog = consulta("""
                SELECT j.id_jogador, j.nome, j.foto, j.descricao, COUNT(DISTINCT jj.id_jogo) AS jogos
                FROM jogador_tecnico j
                JOIN jogador_jogo jj ON jj.id_jogador = j.id_jogador
                JOIN presenca p ON p.id_jogo = jj.id_jogo
                WHERE p.id_pessoa = ? AND j.historico = 1
                GROUP BY j.id_jogador
                ORDER BY jogos DESC, j.nome""", (id_p,))
            st.caption(f"{len(jog)} jogador(es)")
            with st.container(height=750):
                if jog.empty:
                    st.info(f"{nome} ainda não viu nenhum jogador histórico em campo. Marque em Cadastros → Jogador.")
                for _, r in jog.iterrows():
                    outros = consulta("""
                        SELECT DISTINCT p.nome FROM jogador_jogo jj
                        JOIN presenca pr ON pr.id_jogo = jj.id_jogo
                        JOIN pessoa p ON p.id_pessoa = pr.id_pessoa
                        WHERE jj.id_jogador = ? AND pr.id_pessoa <> ? ORDER BY p.nome""",
                                      (int(r["id_jogador"]), id_p))["nome"].tolist()
                    jogos_dele = consulta(SQL_JOGOS + """
                        JOIN jogador_jogo jj ON jj.id_jogo = jc.id_jogo
                        JOIN presenca p ON p.id_jogo = jc.id_jogo
                        WHERE jj.id_jogador = ? AND p.id_pessoa = ?
                        ORDER BY jc.data""", (int(r["id_jogador"]), id_p))
                    with st.container(border=True):
                        c1, c2 = st.columns([1, 2])
                        with c1:
                            if pd.notna(r["foto"]) and r["foto"]:
                                mostrar_imagem(r["foto"])
                            else:
                                st.markdown("<div style='font-size:56px; text-align:center;'>⭐</div>", unsafe_allow_html=True)
                        with c2:
                            st.markdown(f"#### {r['nome']}")
                            vezes = int(r["jogos"])
                            st.markdown(f"{nome} viu {'1 jogo' if vezes == 1 else str(vezes) + ' jogos'} dele")
                            if pd.notna(r["descricao"]) and r["descricao"]:
                                st.write(r["descricao"])
                            st.markdown("**Também viram:** " + (", ".join(outros) if outros else "ninguém mais"))
                            with st.expander("Jogos"):
                                for _, g in jogos_dele.iterrows():
                                    st.markdown(f"- {data_br(g['data'])} — {placar(g)}")

with aba_pend:
    tab = pendencias_todos()
    st.subheader("Visão geral")
    resumo = []
    for _, r in tab.iterrows():
        for cat, txt in lista_pendencias(r):
            resumo.append((int(r["id_jogo"]), cat, txt))
    resumo = pd.DataFrame(resumo, columns=["id_jogo", "Tipo", "Pendência"])
    if resumo.empty:
        st.success("Nenhuma pendência no banco!")
    else:
        c1, c2 = st.columns([1, 2])
        with c1:
            cont = resumo.groupby("Tipo")["id_jogo"].nunique().reset_index()
            cont.columns = ["Tipo", "Jogos com pendência"]
            st.dataframe(cont, hide_index=True, width="stretch")
        with c2:
            tipos = st.multiselect("Filtrar por tipo", sorted(resumo["Tipo"].unique()), placeholder="Todos os tipos",
                                   key="pd_tipos")
            filtro = resumo[resumo["Tipo"].isin(tipos)] if tipos else resumo
            por_jogo = filtro.groupby("id_jogo").size().reset_index(name="Pendências")
            por_jogo = por_jogo.merge(tab[["id_jogo", "data", "mandante", "gm", "gv", "visitante"]], on="id_jogo")
            por_jogo["Jogo"] = por_jogo.apply(lambda r: f"{data_br(r['data'])}  {r['mandante']} {fmt_gol(r['gm'])} x "
                                                         f"{fmt_gol(r['gv'])} {r['visitante']}", axis=1)
            por_jogo = por_jogo.sort_values("data", ascending=False)[["id_jogo", "Jogo", "Pendências"]]
            st.dataframe(por_jogo, hide_index=True, width="stretch", height=300)

    st.divider()
    st.subheader("Pendências de um jogo")
    lj = jogos()
    jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="pd_jogo")
    if jogo:
        r = tab[tab["id_jogo"] == lj[jogo]].iloc[0]
        itens = lista_pendencias(r)
        if not itens:
            st.success("Este jogo está completo!")
        else:
            st.caption(f"{len(itens)} pendência(s)")
            atual = None
            for cat, txt in itens:
                if cat != atual:
                    st.markdown(f"**{cat}**")
                    atual = cat
                st.markdown(f"- ⚠️ {txt}")

with aba_cadastros:
    t_jogo, t_mata, t_esc, t_hist, t_pres, t_foto, t_pessoa, t_time, t_est, t_cid, t_camp, t_jog = st.tabs(
        ["Jogo", "Mata-mata", "Escalação", "Jogo histórico", "Presença", "Foto", "Pessoa", "Time", "Estádio", "Cidade",
         "Campeonato", "Jogador / Técnico"])

    with t_mata:
        decisivos = opcoes("""
            SELECT jc.id_jogo,
                   jc.data || '  |  ' || jc.mandante || ' ' || IFNULL(jc.gols_mandante, '-') || ' x ' ||
                   IFNULL(jc.gols_visitante, '-') || ' ' || jc.visitante || '  |  ' || IFNULL(mm.fase, '') ||
                   CASE WHEN mm.criterio IS NULL AND mm.tipo_decisao = 'Tempo Normal' THEN '  (sem critério)' ELSE '' END
            FROM jogos_mata_mata mm JOIN jogos_completos jc ON jc.id_jogo = mm.id_jogo
            WHERE mm.id_classificado IS NOT NULL
            ORDER BY jc.data DESC
        """)
        so_vazios = st.checkbox("Só jogos sem critério", key="mm_vazios")
        lista_mm = [k for k in decisivos if not so_vazios or k.endswith("(sem critério)")]
        escolhido = st.selectbox("Jogo decisivo", lista_mm, index=None, placeholder="Escolha o jogo (digite para buscar)",
                                 key="mm_jogo")
        if escolhido:
            id_j = decisivos[escolhido]
            atual = consulta("""
                SELECT mm.*, j.id_mandante, j.id_visitante, j.id_campeonato, j.data, t.time AS classificado
                FROM jogos_mata_mata mm JOIN jogos j ON j.id_jogo = mm.id_jogo
                LEFT JOIN times t ON t.id_time = mm.id_classificado
                WHERE mm.id_jogo = ?""", (id_j,)).iloc[0]
            st.caption(f"Decidido em: {atual['tipo_decisao'] or '—'} · Classificado: {atual['classificado']}")
            pos = CRITERIOS.index(atual["criterio"]) if pd.notna(atual["criterio"]) else None
            criterio = st.selectbox("Como a vaga foi decidida", CRITERIOS, index=pos, placeholder="Em branco",
                                    help="Só para vagas decididas no tempo normal. Prorrogação e pênaltis já ficam em 'Decidido em'.",
                                    key=f"mm_crit_{id_j}")
            gols_vaga = consulta("""
                SELECT g.id_gol, j.data, t.time, jt.nome, g.minuto, g.acrescimo, g.contra
                FROM gols g
                JOIN jogos j ON j.id_jogo = g.id_jogo
                JOIN times t ON t.id_time = g.id_time
                LEFT JOIN jogador_tecnico jt ON jt.id_jogador = g.id_jogador
                WHERE g.id_time = ? AND g.id_jogo = ?
                ORDER BY g.minuto, COALESCE(g.acrescimo, 0), g.id_gol""",
                (int(atual["id_classificado"]), id_j))
            rotulos = {}
            for _, g in gols_vaga.iterrows():
                minuto = "?" if pd.isna(g["minuto"]) else f"{int(g['minuto'])}" + (f"+{int(g['acrescimo'])}" if g["acrescimo"] else "")
                autor = g["nome"] if pd.notna(g["nome"]) else "sem autor"
                rotulos[f"{minuto}' {autor}{' (contra)' if g['contra'] else ''}"] = int(g["id_gol"])
            ids = list(rotulos.values())
            pos_gol = ids.index(int(atual["id_gol_classificacao"])) if pd.notna(atual["id_gol_classificacao"]) and int(atual["id_gol_classificacao"]) in ids else None
            gol = st.selectbox(f"Gol que decidiu a vaga ({atual['classificado']})", list(rotulos), index=pos_gol,
                               placeholder="Nenhum" if rotulos else "Nenhum gol do classificado cadastrado",
                               help="O gol deste jogo que garantiu a vaga, mesmo que não tenha vencido o jogo. "
                                    "Deixe em branco se o time já passava sem marcar.", key=f"mm_gol_{id_j}")
            if st.button("Salvar mata-mata", type="primary", key="mm_salvar"):
                executar("UPDATE jogos_mata_mata SET criterio = ?, id_gol_classificacao = ? WHERE id_jogo = ?",
                         (criterio, rotulos.get(gol), id_j))
                st.success("Mata-mata atualizado.")

    with t_esc:
        lj = jogos()
        jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="es_jogo")
        if jogo:
            id_j = lj[jogo]
            dois = consulta("""SELECT m.id_time AS idm, m.time AS m, v.id_time AS idv, v.time AS v
                               FROM jogos j JOIN times m ON m.id_time = j.id_mandante
                               JOIN times v ON v.id_time = j.id_visitante WHERE j.id_jogo = ?""", (id_j,)).iloc[0]
            lados = [(int(dois["idm"]), dois["m"]), (int(dois["idv"]), dois["v"])]
            sem_time = consulta("SELECT COUNT(*) AS n FROM jogador_jogo WHERE id_jogo = ? AND id_time IS NULL", (id_j,)).iloc[0, 0]
            if sem_time > 0:
                st.warning(f"{sem_time} jogador(es) deste jogo estão sem time. Marque-os no time certo abaixo e salve.")
            escolhas = {}
            colunas = st.columns(2)
            for col, (id_t, nome_t) in zip(colunas, lados):
                ops = lista_jogadores(id_t)
                inv = {v: k for k, v in ops.items()}
                atuais = consulta("SELECT id_jogador FROM jogador_jogo WHERE id_jogo = ? AND id_time = ?",
                                  (id_j, id_t))["id_jogador"].tolist()
                tec = consulta("SELECT id_jogador FROM tecnico_jogo WHERE id_jogo = ? AND id_time = ?",
                               (id_j, id_t))["id_jogador"].tolist()
                col.subheader(nome_t)
                jog = col.multiselect("Jogadores (titulares e quem entrou)", list(ops),
                                      default=[inv[i] for i in atuais if i in inv],
                                      placeholder="Digite para buscar", key=f"es_jog_{id_j}_{id_t}")
                col.caption(f"{len(jog)} jogador(es) selecionado(s)")
                nomes = list(ops)
                idx = nomes.index(inv[tec[0]]) if tec and tec[0] in inv else None
                t = col.selectbox("Técnico", nomes, index=idx, placeholder="Escolha o técnico", key=f"es_tec_{id_j}_{id_t}")
                escolhas[id_t] = ([ops[x] for x in jog], ops[t] if t else None, atuais, tec)
            st.caption("Quem já jogou pelo time aparece primeiro na lista. Se alguém não aparecer, cadastre antes em Jogador / Técnico.")
            if st.button("Salvar escalação", type="primary", key="es_salvar"):
                (ja, ta, _, _), (jb, tb, _, _) = escolhas.values()
                repetidos = set(ja) & set(jb)
                if repetidos or (ta and ta == tb):
                    st.error("A mesma pessoa foi marcada nos dois times.")
                else:
                    con = conectar()
                    for id_t, (novos, tecnico, atuais, tec) in escolhas.items():
                        for i in atuais:
                            if i not in novos:
                                con.execute("DELETE FROM jogador_jogo WHERE id_jogo = ? AND id_jogador = ? AND id_time = ?",
                                            (id_j, i, id_t))
                        for i in novos:
                            con.execute("INSERT OR REPLACE INTO jogador_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)",
                                        (id_j, i, id_t))
                        if tecnico:
                            con.execute("INSERT OR REPLACE INTO tecnico_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)",
                                        (id_j, tecnico, id_t))
                        elif tec:
                            con.execute("DELETE FROM tecnico_jogo WHERE id_jogo = ? AND id_time = ?", (id_j, id_t))
                    con.commit()
                    con.close()
                    st.success(f"Escalação salva: {lados[0][1]} {len(ja)} jogador(es), {lados[1][1]} {len(jb)} jogador(es).")

    with t_hist:
        lj = jogos()
        jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="h_jogo")
        if jogo:
            atual = int(consulta("SELECT historico FROM jogos WHERE id_jogo = ?", (lj[jogo],)).iloc[0, 0])
            st.write("Hoje este jogo **" + ("é" if atual else "não é") + "** histórico.")
            if st.button("Tirar do Hall da Fama" if atual else "Marcar como histórico", type="primary"):
                executar("UPDATE jogos SET historico = ? WHERE id_jogo = ?", (0 if atual else 1, lj[jogo]))
                st.success("Pronto!")
                st.rerun()
        marcados = consulta("SELECT data, mandante, gols_mandante, gols_visitante, visitante FROM jogos_completos "
                            "WHERE historico = 1 ORDER BY data")
        if not marcados.empty:
            st.markdown("**Jogos históricos marcados**")
            for _, g in marcados.iterrows():
                st.markdown(f"- {data_br(g['data'])} — {placar(g)}")

    with t_jogo:
        lt = times()
        le = estadios()
        lc = campeonatos()
        lp = pessoas()
        c1, c2, c3, c4 = st.columns([3, 1, 1, 3])
        mandante = c1.selectbox("Mandante", list(lt), index=None, placeholder="Escolha o time", key="j_mand")
        gm = c2.number_input("Gols mandante", min_value=0, step=1, key="j_gm")
        gv = c3.number_input("Gols visitante", min_value=0, step=1, key="j_gv")
        visitante = c4.selectbox("Visitante", list(lt), index=None, placeholder="Escolha o time", key="j_vis")
        c1, c2, c3, c4 = st.columns([3, 2, 1, 3])
        estadio = c1.selectbox("Estádio", list(le), index=None, placeholder="Escolha o estádio", key="j_est")
        data_jogo = c2.date_input("Data", value=date.today(), min_value=date(1950, 1, 1), format="DD/MM/YYYY", key="j_data")
        hora_jogo = c3.time_input("Horário", value=None, step=300, key="j_hora")
        camp = c4.selectbox("Campeonato", list(lc), index=None, placeholder="Escolha o campeonato", key="j_camp")
        historico = st.checkbox("Jogo histórico", key="j_hist")
        presentes = st.multiselect("Quem foi ao jogo", list(lp), key="j_pres")

        mata = st.checkbox("Jogo de mata-mata", key="j_mata")
        if mata:
            c1, c2, c3, c4 = st.columns(4)
            fase = c1.text_input("Fase", placeholder="Ex.: Semifinal", key="j_fase")
            tipo_jogo = c2.selectbox("Tipo de jogo", ["Ida", "Volta", "Único"], key="j_tipo")
            decisao = c3.selectbox("Decidido em", ["", "Tempo Normal", "Prorrogação", "Pênaltis"], key="j_dec")
            escolhas = ["A definir"] + [t for t in [mandante, visitante] if t]
            classificado = c4.selectbox("Classificado", escolhas, key="j_class")
            criterio = None
            if decisao == "Tempo Normal":
                criterio = st.selectbox("Como a vaga foi decidida", CRITERIOS, index=None, placeholder="Escolha o critério",
                                        key="j_crit")

        if st.button("Salvar jogo", type="primary"):
            if not mandante or not visitante:
                st.error("Escolha o mandante e o visitante.")
            elif mandante == visitante:
                st.error("Mandante e visitante precisam ser times diferentes.")
            else:
                novo = executar("""
                    INSERT INTO jogos (id_mandante, gols_mandante, gols_visitante, id_visitante, id_estadio, data, horario, id_campeonato, historico)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (lt[mandante], gm, gv, lt[visitante], le.get(estadio), data_jogo.isoformat(),
                     hora_jogo.strftime("%H:%M") if hora_jogo else None, lc.get(camp), int(historico)))
                if presentes:
                    executar_varios("INSERT INTO presenca (id_jogo, id_pessoa) VALUES (?, ?)",
                                    [(novo, lp[p]) for p in presentes])
                if mata:
                    executar("""INSERT INTO jogos_mata_mata (id_jogo, fase, tipo_jogo, tipo_decisao, id_classificado, criterio)
                                VALUES (?, ?, ?, ?, ?, ?)""",
                             (novo, fase or None, tipo_jogo, decisao or None, lt.get(classificado), criterio))
                st.success(f"Jogo salvo: {mandante} {gm} x {gv} {visitante} (id {novo})")

    with t_pres:
        lj = jogos()
        lp = pessoas()
        jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="p_jogo")
        if jogo:
            atuais = consulta("SELECT p.nome FROM presenca pr JOIN pessoa p ON p.id_pessoa = pr.id_pessoa WHERE pr.id_jogo = ?",
                              (lj[jogo],))["nome"].tolist()
            st.write("Já marcados: " + (", ".join(atuais) if atuais else "ninguém"))
            novos = st.multiselect("Adicionar pessoas", [p for p in lp if p not in atuais], key="p_novos")
            remover = st.multiselect("Remover pessoas", atuais, key="p_remover")
            if st.button("Salvar presenças", type="primary"):
                if novos:
                    executar_varios("INSERT INTO presenca (id_jogo, id_pessoa) VALUES (?, ?)",
                                    [(lj[jogo], lp[p]) for p in novos])
                if remover:
                    executar_varios("DELETE FROM presenca WHERE id_jogo = ? AND id_pessoa = ?",
                                    [(lj[jogo], lp[p]) for p in remover])
                st.success("Presenças atualizadas.")

    with t_foto:
        lj = jogos()
        lp = pessoas()
        familia = set(pessoas(so_familia=True))
        jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="f_jogo")
        tem_drive = os.path.exists(CREDENCIAIS)
        modos = ["Enviar arquivo", "Colar link"] if tem_drive else ["Colar link"]
        modo = st.radio("Como cadastrar", modos, horizontal=True, key="f_modo")
        arquivos = []
        link = ""
        if modo == "Enviar arquivo":
            arquivos = st.file_uploader("Fotos", type=["jpg", "jpeg", "png", "heic", "webp"],
                                        accept_multiple_files=True, key="f_arqs")
        else:
            link = st.text_input("Link da foto no Drive", placeholder="Cole aqui o link de compartilhamento", key="f_link")
        legenda = st.text_input("Legenda (opcional)", key="f_leg")
        na_foto = st.multiselect("Quem aparece na foto", list(lp), key="f_pessoas")
        st.caption("Quem é da família e aparece na foto ganha presença no jogo automaticamente.")
        if arquivos:
            cols = st.columns(4)
            for i, a in enumerate(arquivos):
                chave = f"giro_{a.file_id}"
                if chave not in st.session_state:
                    st.session_state[chave] = 0
                with cols[i % 4]:
                    b1, b2 = st.columns(2)
                    if b1.button("↺ Girar", key=f"esq_{a.file_id}", width="stretch"):
                        st.session_state[chave] += 90
                    if b2.button("↻ Girar", key=f"dir_{a.file_id}", width="stretch"):
                        st.session_state[chave] -= 90
                    try:
                        st.image(foto_girada(a, st.session_state[chave])[0], width="stretch")
                    except Exception:
                        st.image(a, width="stretch")
                        st.caption("Não consegui girar este formato.")
        elif link:
            c1, c2 = st.columns([1, 2])
            with c1:
                mostrar_foto(link, 600, "Pré-visualização")
        if st.button("Salvar foto", type="primary"):
            if not jogo or (not arquivos and not link):
                st.error("Escolha o jogo e envie a foto (ou cole o link).")
            else:
                id_j = lj[jogo]
                ids_pessoas = [lp[p] for p in na_foto]
                ids_familia = [lp[p] for p in na_foto if p in familia]
                if arquivos:
                    data_jogo = consulta("SELECT data FROM jogos WHERE id_jogo = ?", (id_j,)).iloc[0, 0] or "sem-data"
                    try:
                        with st.spinner("Enviando para o Drive..."):
                            servico = servico_drive()
                            no_drive = fotos_do_jogo_drive(servico, id_j)
                            numero = proximo_numero_foto(id_j, no_drive)
                            for a in arquivos:
                                dados, ext, tipo = foto_girada(a, st.session_state.get(f"giro_{a.file_id}", 0))
                                md5 = hashlib.md5(dados).hexdigest()
                                igual = [f for f in no_drive if f.get("md5Checksum") == md5]
                                if igual:
                                    nome, id_arq = igual[0]["name"], igual[0]["id"]
                                    ja = consulta("SELECT id_foto FROM foto WHERE drive_id LIKE ?", (f"%{id_arq}%",))
                                    if not ja.empty:
                                        st.warning(f"{a.name} já estava cadastrada ({nome}, id {int(ja.iloc[0, 0])}).")
                                        continue
                                else:
                                    nome, id_arq = subir_foto_drive(servico, dados, ext, tipo, id_j, data_jogo, numero)
                                    no_drive.append({"id": id_arq, "name": nome, "md5Checksum": md5})
                                    numero += 1
                                novo = salvar_foto_banco(id_j, link_drive(id_arq), legenda or None, ids_pessoas, ids_familia)
                                st.success(f"Foto salva (id {novo}): {nome}")
                    except ModuleNotFoundError as e:
                        st.error(f"Faltam as bibliotecas do Google ({e}). Feche o app e rode no terminal:")
                        st.code(f'"{sys.executable}" -m pip install google-api-python-client google-auth-oauthlib')
                    except Exception as e:
                        st.error(f"Não consegui enviar para o Drive: {e}")
                else:
                    novo = salvar_foto_banco(id_j, pegar_drive_id(link), legenda or None, ids_pessoas, ids_familia)
                    st.success(f"Foto salva (id {novo}).")

    with t_pessoa:
        nome = st.text_input("Nome", key="pe_nome")
        familia = st.checkbox("É da família (aparece nas estatísticas)", value=True, key="pe_fam")
        if st.button("Salvar pessoa", type="primary"):
            if not nome.strip():
                st.error("Digite o nome.")
            elif nome.strip() in pessoas():
                st.error("Já existe uma pessoa com esse nome.")
            else:
                executar("INSERT INTO pessoa (nome, familia) VALUES (?, ?)", (nome.strip(), int(familia)))
                st.success(f"{nome.strip()} cadastrado(a).")
        st.dataframe(consulta("SELECT nome AS Nome, CASE familia WHEN 1 THEN 'Sim' ELSE 'Não' END AS Família FROM pessoa ORDER BY nome"),
                     hide_index=True)

    with t_time:
        lc = cidades()
        nome = st.text_input("Nome do time", key="t_nome")
        cidade = st.selectbox("Cidade", list(lc), index=None, placeholder="Escolha a cidade", key="t_cid")
        if st.button("Salvar time", type="primary"):
            if not nome.strip():
                st.error("Digite o nome do time.")
            elif nome.strip() in times():
                st.error("Esse time já está cadastrado.")
            else:
                executar("INSERT INTO times (time, id_cidade) VALUES (?, ?)", (nome.strip(), lc.get(cidade)))
                st.success(f"{nome.strip()} cadastrado.")

    with t_est:
        lc = cidades()
        apelido = st.text_input("Nome popular", placeholder="Ex.: Maracanã", key="e_ap")
        oficial = st.text_input("Nome oficial", placeholder="Ex.: Estádio Jornalista Mário Filho", key="e_of")
        cidade = st.selectbox("Cidade", list(lc), index=None, placeholder="Escolha a cidade", key="e_cid")
        if st.button("Salvar estádio", type="primary"):
            if not apelido.strip() and not oficial.strip():
                st.error("Digite pelo menos um dos nomes.")
            else:
                executar("INSERT INTO estadios (estadio, id_cidade, apelido) VALUES (?, ?, ?)",
                         (oficial.strip() or apelido.strip(), lc.get(cidade), apelido.strip() or oficial.strip()))
                st.success("Estádio cadastrado.")

    with t_cid:
        nome = st.text_input("Cidade", key="c_nome")
        c1, c2 = st.columns(2)
        pais = c1.text_input("País", value="Brasil", key="c_pais")
        estado = c2.text_input("Estado (sigla, só para o Brasil)", max_chars=2, key="c_uf")
        if st.button("Salvar cidade", type="primary"):
            if not nome.strip():
                st.error("Digite o nome da cidade.")
            else:
                executar("INSERT INTO cidades (cidade, estado, pais) VALUES (?, ?, ?)",
                         (nome.strip(), estado.strip().upper() or None, pais.strip() or "Brasil"))
                st.success(f"{nome.strip()} cadastrada.")

    with t_camp:
        nome = st.text_input("Nome do campeonato", key="ca_nome")
        if st.button("Salvar campeonato", type="primary"):
            if not nome.strip():
                st.error("Digite o nome.")
            elif nome.strip() in campeonatos():
                st.error("Esse campeonato já está cadastrado.")
            else:
                executar("INSERT INTO campeonatos (campeonato) VALUES (?)", (nome.strip(),))
                st.success(f"{nome.strip()} cadastrado.")

    with t_jog:
        st.subheader("Novo jogador")
        c1, c2 = st.columns(2)
        nome = c1.text_input("Nome (como era conhecido)", key="jo_nome")
        nascimento = c2.date_input("Data de nascimento", value=None, min_value=date(1900, 1, 1), format="DD/MM/YYYY", key="jo_nasc")
        historico = st.checkbox("Jogador histórico (aparece no Hall da Fama)", key="jo_hist")
        foto = st.text_input("Link da foto (opcional)", placeholder="Cole o endereço de qualquer imagem da internet", key="jo_foto")
        url = url_imagem(foto) if foto.strip() else None
        if url:
            st.image(url, width=200, caption="Pré-visualização")
        descricao = st.text_area("Descrição", key="jo_desc")
        if st.button("Salvar jogador", type="primary"):
            if not nome.strip():
                st.error("Digite o nome.")
            else:
                data_n = nascimento.isoformat() if nascimento else None
                existe = consulta("SELECT 1 FROM jogador_tecnico WHERE nome = ? AND data_nascimento IS ?", (nome.strip(), data_n))
                if not existe.empty:
                    st.error("Já existe um jogador com esse nome e essa data de nascimento.")
                    st.stop()
                executar("INSERT INTO jogador_tecnico (nome, data_nascimento, foto, descricao, historico) VALUES (?, ?, ?, ?, ?)",
                         (nome.strip(), data_n, url, descricao or None, int(historico)))
                st.success(f"{nome.strip()} cadastrado.")

        st.divider()
        st.subheader("Marcar ou desmarcar como histórico")
        ltodos = opcoes("""SELECT id_jogador, nome || IFNULL(' (' || strftime('%d/%m/%Y', data_nascimento) || ')', '')
                           || CASE historico WHEN 1 THEN ' ★' ELSE '' END FROM jogador_tecnico ORDER BY nome""")
        escolhido = st.selectbox("Jogador", list(ltodos), index=None, placeholder="Escolha o jogador", key="jh_jog")
        if escolhido:
            atual = int(consulta("SELECT historico FROM jogador_tecnico WHERE id_jogador = ?", (ltodos[escolhido],)).iloc[0, 0])
            if st.button("Tirar do Hall da Fama" if atual else "Marcar como histórico", key="jh_bt"):
                executar("UPDATE jogador_tecnico SET historico = ? WHERE id_jogador = ?", (0 if atual else 1, ltodos[escolhido]))
                st.rerun()

        st.divider()
        st.subheader("Marcar jogador em um jogo")
        ljog = opcoes("SELECT id_jogador, nome || IFNULL(' (' || strftime('%d/%m/%Y', data_nascimento) || ')', '') FROM jogador_tecnico ORDER BY nome")
        lj = jogos()
        jogador = st.selectbox("Jogador", list(ljog), index=None, placeholder="Escolha o jogador", key="jj_jog")
        jogo = st.selectbox("Jogo", list(lj), index=None, placeholder="Escolha o jogo (digite para buscar)", key="jj_jogo")
        time_jogou = None
        if jogo:
            dois = consulta("""SELECT m.id_time AS idm, m.time AS m, v.id_time AS idv, v.time AS v
                               FROM jogos j JOIN times m ON m.id_time = j.id_mandante
                               JOIN times v ON v.id_time = j.id_visitante WHERE j.id_jogo = ?""", (lj[jogo],)).iloc[0]
            lado = {dois["m"]: int(dois["idm"]), dois["v"]: int(dois["idv"])}
            escolha = st.radio("Jogou por", list(lado), horizontal=True, key="jj_time")
            time_jogou = lado[escolha]
        if st.button("Salvar jogador no jogo", type="primary"):
            if not jogador or not jogo:
                st.error("Escolha o jogador e o jogo.")
            else:
                executar("INSERT OR IGNORE INTO jogador_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)",
                         (lj[jogo], ljog[jogador], time_jogou))
                st.success(f"{jogador} marcado no jogo.")

        st.divider()
        st.subheader("Marcar técnico em um jogo")
        ltec = opcoes("SELECT id_jogador, nome || IFNULL(' (' || strftime('%d/%m/%Y', data_nascimento) || ')', '') FROM jogador_tecnico ORDER BY nome")
        lj2 = jogos()
        tecnico = st.selectbox("Técnico", list(ltec), index=None, placeholder="Escolha a pessoa (cadastre acima se não existir)", key="tj_tec")
        jogo_t = st.selectbox("Jogo", list(lj2), index=None, placeholder="Escolha o jogo (digite para buscar)", key="tj_jogo")
        time_tec = None
        if jogo_t:
            dois = consulta("""SELECT m.id_time AS idm, m.time AS m, v.id_time AS idv, v.time AS v
                               FROM jogos j JOIN times m ON m.id_time = j.id_mandante
                               JOIN times v ON v.id_time = j.id_visitante WHERE j.id_jogo = ?""", (lj2[jogo_t],)).iloc[0]
            lado = {dois["m"]: int(dois["idm"]), dois["v"]: int(dois["idv"])}
            escolha = st.radio("Técnico do", list(lado), horizontal=True, key="tj_time")
            time_tec = lado[escolha]
        if st.button("Salvar técnico no jogo", type="primary"):
            if not tecnico or not jogo_t:
                st.error("Escolha o técnico e o jogo.")
            else:
                executar("INSERT OR REPLACE INTO tecnico_jogo (id_jogo, id_jogador, id_time) VALUES (?, ?, ?)",
                         (lj2[jogo_t], ltec[tecnico], time_tec))
                st.success(f"{tecnico} marcado como técnico no jogo.")
