import json
import os
import re
import sqlite3
import subprocess
import sys
from datetime import datetime

PASTA = os.path.dirname(os.path.abspath(__file__))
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
    for id_jogo, id_time, id_jogador in con.execute(
            "SELECT id_jogo, id_time, id_jogador FROM jogador_jogo ORDER BY id_jogo, id_time, id_jogador"):
        escalacoes.setdefault((id_jogo, id_time), []).append(id_jogador)

    fotos = []
    for id_foto, id_jogo, drive, legenda in con.execute(
            "SELECT id_foto, id_jogo, drive_id, legenda FROM foto ORDER BY id_jogo, id_foto"):
        fotos.append([id_foto, id_jogo, drive_id(drive), legenda])

    dados = {
        "gerado": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "pessoas": linhas(con, "SELECT id_pessoa, nome, familia FROM pessoa ORDER BY nome"),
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
        "escalacoes": [[j, t, ids] for (j, t), ids in escalacoes.items()],
        "tecnicos": linhas(con, "SELECT id_jogo, id_jogador, id_time FROM tecnico_jogo"),
        "gols": linhas(con, """SELECT id_jogo, id_time, id_jogador, minuto, contra, acrescimo, id_gol FROM gols
                               ORDER BY id_jogo, minuto IS NULL, minuto, COALESCE(acrescimo, 0), id_gol"""),
        "presenca": linhas(con, "SELECT id_jogo, id_pessoa FROM presenca"),
        "fotos": fotos,
        "foto_pessoa": linhas(con, "SELECT id_foto, id_pessoa FROM foto_pessoa"),
    }
    con.close()

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))

    print(f"dados.json gerado: {len(dados['jogos'])} jogos, {len(fotos)} fotos, "
          f"{os.path.getsize(SAIDA) // 1024} KB")


def publicar():
    hora = datetime.now().strftime("%d/%m/%Y %H:%M")
    subprocess.run(["git", "add", "-A", "site"], cwd=PASTA, check=True)
    feito = subprocess.run(["git", "commit", "-m", f"Atualiza dados do site ({hora})"], cwd=PASTA)
    if feito.returncode != 0:
        print("Nada mudou desde a última publicação.")
        return
    subprocess.run(["git", "push"], cwd=PASTA, check=True)
    print("Publicado! O site atualiza em 1 ou 2 minutos.")


if __name__ == "__main__":
    exportar()
    if "--publicar" in sys.argv:
        publicar()
