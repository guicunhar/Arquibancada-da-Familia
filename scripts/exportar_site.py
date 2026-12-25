import json
import os
import re
import sqlite3
import subprocess
import sys
from datetime import datetime

PASTA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(PASTA, "proj_futebol_familia.db")
SAIDA = os.path.join(PASTA, "site", "dados.json")


def drive_id(texto):
    if not texto:
        return None
    m = re.search(r"/d/([\w-]+)", texto)
    if m:
        return m.group(1)
    m = re.search(r"id=([\w-]+)", texto)
    if m:
        return m.group(1)
    return texto.strip()


def linhas(con, sql):
    return [list(r) for r in con.execute(sql)]


def exportar():
    con = sqlite3.connect(DB)

    escalacoes = {}
    ordenadas = set()
    tem_ordem = any(r[1] == "ordem" for r in con.execute("PRAGMA table_info(jogador_jogo)"))
    sql = ("SELECT id_jogo, id_time, id_jogador, ordem FROM jogador_jogo "
           "ORDER BY id_jogo, id_time, ordem IS NULL, ordem, id_jogador") if tem_ordem else (
           "SELECT id_jogo, id_time, id_jogador, NULL FROM jogador_jogo ORDER BY id_jogo, id_time, id_jogador")
    for id_jogo, id_time, id_jogador, ordem in con.execute(sql):
        escalacoes.setdefault((id_jogo, id_time), []).append(id_jogador)
        if ordem is not None:
            ordenadas.add((id_jogo, id_time))

    fotos = []
    for id_foto, id_jogo, drive, legenda in con.execute(
            "SELECT id_foto, id_jogo, drive_id, legenda FROM foto ORDER BY id_jogo, id_foto"):
        fotos.append([id_foto, id_jogo, drive_id(drive), legenda])

    dados = {
        "gerado": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "pessoas": linhas(con, "SELECT id_pessoa, nome, familia, lista, foto FROM pessoa ORDER BY nome"),
        "cidades": linhas(con, "SELECT id_cidade, cidade, estado, pais FROM cidades"),
        "times": linhas(con, "SELECT id_time, time, id_cidade FROM times"),
        "estadios": linhas(con, "SELECT id_estadio, estadio, apelido, id_cidade FROM estadios"),
        "campeonatos": linhas(con, "SELECT id_campeonato, campeonato FROM campeonatos"),
        "arbitros": linhas(con, "SELECT id_arbitro, nome FROM arbitros"),
        "jogos": linhas(con, """SELECT id_jogo, data, horario, id_mandante, gols_mandante, gols_visitante,
                                id_visitante, id_estadio, id_campeonato, id_arbitro, publico, historico, observacao, video
                                FROM jogos ORDER BY data, horario"""),
        "mata_mata": linhas(con, """SELECT id_jogo, fase, tipo_jogo, tipo_decisao, id_classificado, criterio, id_gol_classificacao
                                     FROM jogos_mata_mata"""),
        "jogadores": linhas(con, """SELECT id_jogador, nome, data_nascimento, historico, foto, descricao
                                    FROM jogador_tecnico
                                    WHERE historico = 1
                                       OR id_jogador IN (SELECT id_jogador FROM jogador_jogo)
                                       OR id_jogador IN (SELECT id_jogador FROM tecnico_jogo)
                                       OR id_jogador IN (SELECT id_jogador FROM gols)"""),
        "escalacoes": [[j, t, ids, 1 if (j, t) in ordenadas else 0] for (j, t), ids in escalacoes.items()],
        "tecnicos": linhas(con, "SELECT id_jogo, id_jogador, id_time FROM tecnico_jogo"),
        "gols": linhas(con, """SELECT id_jogo, id_time, id_jogador, minuto, contra, acrescimo, id_gol FROM gols
                               ORDER BY id_jogo, minuto IS NULL, minuto, COALESCE(acrescimo, 0), id_gol"""),
        "presenca": linhas(con, "SELECT id_jogo, id_pessoa FROM presenca"),
        "titulos": linhas(con, "SELECT id_jogo, id_campeao, titulo FROM jogo_titulo") if con.execute(
            "SELECT 1 FROM sqlite_master WHERE name = 'jogo_titulo'").fetchone() else [],
        "fotos": fotos,
        "foto_pessoa": linhas(con, "SELECT id_foto, id_pessoa FROM foto_pessoa"),
    }
    con.close()

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))

    print(f"dados.json gerado: {len(dados['jogos'])} jogos, {len(fotos)} fotos, "
          f"{os.path.getsize(SAIDA) // 1024} KB")


def versionar():
    caminho = os.path.join(PASTA, "site", "index.html")
    with open(caminho, encoding="utf-8") as f:
        html = f.read()
    v = datetime.now().strftime("%Y%m%d%H%M%S")
    html = re.sub(r'href="style\.css(\?v=\d+)?"', f'href="style.css?v={v}"', html)
    html = re.sub(r'src="app\.js(\?v=\d+)?"', f'src="app.js?v={v}"', html)
    with open(caminho, "w", encoding="utf-8") as f:
        f.write(html)


def publicar():
    hora = datetime.now().strftime("%d/%m/%Y %H:%M")
    subprocess.run(["git", "add", "-u"], cwd=PASTA, check=True)
    subprocess.run(["git", "add", "-A", "site", "cadastros", "scripts"], cwd=PASTA, check=True)
    feito = subprocess.run(["git", "commit", "-m", f"Atualiza dados do site ({hora})"], cwd=PASTA)
    if feito.returncode != 0:
        print("Nada novo nos dados. Enviando o que estiver pendente...")
    junta = subprocess.run(["git", "pull", "--rebase", "-X", "theirs", "origin", "main"], cwd=PASTA)
    if junta.returncode != 0:
        subprocess.run(["git", "rebase", "--abort"], cwd=PASTA)
        print("Não consegui juntar com o que está no GitHub. Veja a mensagem acima.")
        return
    envio = subprocess.run(["git", "push", "origin", "HEAD:main"], cwd=PASTA)
    if envio.returncode != 0:
        print("Não consegui enviar para o GitHub. Veja a mensagem acima.")
        return
    print("Publicado! O site atualiza em 1 ou 2 minutos.")


if __name__ == "__main__":
    if "--publicar" in sys.argv:
        from sincronizar import sincronizar
        if not sincronizar():
            print("Nada foi publicado.")
            sys.exit(1)
    exportar()
    versionar()
    if "--publicar" in sys.argv:
        publicar()
