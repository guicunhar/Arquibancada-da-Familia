import os
import subprocess
import sys
from datetime import datetime

PASTA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOME = "proj_futebol_familia.db"
DB = os.path.join(PASTA, NOME)
ESTADO = os.path.join(PASTA, ".banco_sync")
COPIAS = os.path.join(PASTA, "copias")
RAMO = "banco"


def git(*args, entrada=None, pode_falhar=False):
    r = subprocess.run(["git", *args], cwd=PASTA, input=entrada, stdout=subprocess.PIPE,
                       stderr=subprocess.PIPE)
    if r.returncode != 0:
        if pode_falhar:
            return None
        raise RuntimeError(r.stderr.decode("utf-8", "replace").strip())
    return r.stdout


def texto(saida):
    return saida.decode().strip() if saida else ""


def ler_estado():
    if os.path.exists(ESTADO):
        with open(ESTADO) as f:
            return f.read().strip()
    return ""


def salvar_estado(sha):
    with open(ESTADO, "w") as f:
        f.write(sha)


def guardar_copia(dados, origem):
    os.makedirs(COPIAS, exist_ok=True)
    nome = datetime.now().strftime("%Y-%m-%d_%H%M%S") + "_" + origem + ".db"
    with open(os.path.join(COPIAS, nome), "wb") as f:
        f.write(dados)
    for velha in sorted(os.listdir(COPIAS))[:-20]:
        try:
            os.remove(os.path.join(COPIAS, velha))
        except OSError:
            pass
    return nome


def ler_local():
    with open(DB, "rb") as f:
        return f.read()


def baixar(sha):
    dados = git("cat-file", "blob", sha)
    if not dados.startswith(b"SQLite format 3"):
        raise RuntimeError("O arquivo do GitHub não parece um banco SQLite.")
    if os.path.exists(DB):
        guardar_copia(ler_local(), "computador")
    temporario = DB + ".baixando"
    with open(temporario, "wb") as f:
        f.write(dados)
    os.replace(temporario, DB)
    salvar_estado(sha)
    print("Banco do computador atualizado com o do GitHub.")


def enviar(sha, pai):
    arvore = texto(git("mktree", entrada=f"100644 blob {sha}\t{NOME}\n".encode()))
    args = ["commit-tree", arvore, "-m", "Banco enviado do computador"]
    if pai:
        args += ["-p", pai]
    commit = texto(git(*args))
    git("push", "origin", f"{commit}:refs/heads/{RAMO}")
    salvar_estado(sha)
    print("Banco do computador enviado para o GitHub.")


def resolver_conflito(local, remoto, pai):
    print()
    print("ATENÇÃO: o banco mudou no computador E no GitHub desde a última sincronização.")
    print("Não dá para juntar os dois sozinho. O que não for escolhido fica guardado na pasta copias.")
    print("  1 = ficar com o do GitHub")
    print("  2 = ficar com o do computador")
    print("  Enter = não fazer nada agora")
    try:
        escolha = input("Escolha: ").strip()
    except EOFError:
        escolha = ""
    if escolha == "1":
        baixar(remoto)
        return True
    if escolha == "2":
        guardar_copia(git("cat-file", "blob", remoto), "github")
        enviar(local, pai)
        return True
    print("Nada foi alterado.")
    return False


def sincronizar():
    for sufixo in ("-journal", "-wal"):
        if os.path.exists(DB + sufixo) and os.path.getsize(DB + sufixo) > 0:
            print("O banco tem alterações abertas. Salve e feche o DB Browser e tente de novo.")
            return False
    try:
        existe = texto(git("ls-remote", "origin", f"refs/heads/{RAMO}"))
        pai = remoto = ""
        if existe:
            git("fetch", "origin", f"+refs/heads/{RAMO}:refs/remotes/origin/{RAMO}")
            pai = texto(git("rev-parse", f"refs/remotes/origin/{RAMO}"))
            remoto = texto(git("rev-parse", f"{pai}:{NOME}"))
        if not os.path.exists(DB):
            if not remoto:
                print("Não achei o banco nem no computador nem no GitHub.")
                return False
            baixar(remoto)
            return True
        local = texto(git("hash-object", "-w", "--no-filters", NOME))
        ultimo = ler_estado()
        if local == remoto:
            salvar_estado(local)
            print("Banco igual no computador e no GitHub.")
        elif not remoto or remoto == ultimo:
            enviar(local, pai)
        elif local == ultimo:
            baixar(remoto)
        else:
            return resolver_conflito(local, remoto, pai)
        return True
    except (RuntimeError, OSError) as e:
        print("Não consegui sincronizar o banco:", e)
        return False


if __name__ == "__main__":
    sys.exit(0 if sincronizar() else 1)
