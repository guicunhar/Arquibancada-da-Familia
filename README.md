# Arquibancada da Família

Site com os jogos de futebol a que a família foi: quem estava, escalações, gols, estádios, fotos e estatísticas.

- **Site:** https://guicunhar.github.io/Arquibancada-da-Familia/
- **Cadastros:** https://guicunhar.github.io/Arquibancada-da-Familia/cadastros/

Está hospedado no GitHub Pages, a partir do ramo `main`. É tudo HTML, CSS e JavaScript puro, sem servidor e sem etapa de build.

## Como as peças se encaixam

```
página de cadastros ──grava──▶ banco SQLite ──"Publicar no site"──▶ site/dados.json ──▶ site
                               (ramo banco)                          (ramo main)
```

O ponto que mais confunde: **salvar um cadastro não muda o site**. O cadastro vai para o banco, e o site lê uma cópia dos dados, o `site/dados.json`. Ela só é refeita quando alguém publica.

## Pastas

```
├── site/            o site da família
│   ├── app.js         filtros, estatísticas e telas
│   └── dados.json     dados exportados do banco (gerado, não edite à mão)
├── cadastros/       a página de cadastros
│   ├── telas.js       formulários e pendências
│   ├── banco.js       lê e grava o banco no GitHub, publica o site
│   ├── drive.js       envio de fotos ao Google Drive
│   ├── componentes.js campos e botões reaproveitados nas telas
│   └── sql-wasm.*     biblioteca sql.js (SQLite no navegador)
├── scripts/         para usar o banco no computador
│   ├── sincronizar.bat    iguala o banco do computador e o do GitHub
│   ├── publicar_site.bat  sincroniza, exporta e publica o site
│   └── *.py               o código que os dois .bat chamam
├── app_debug/       app antigo em Streamlit, substituído pela página de cadastros
└── index.html       só redireciona para site/
```

`site/` e `cadastros/` fazem parte do endereço das páginas. Se mudarem de nome, os links quebram.

## Cadastrar um jogo

### Primeiro acesso

A página de cadastros pede uma chave do GitHub, uma vez em cada aparelho. A tela de entrada mostra como criar: ela vale só para este repositório, com a permissão **Contents: Read and write**. Quem cria precisa ter acesso de escrita ao repositório. A chave fica guardada no navegador; não mande para ninguém.

### Passo a passo

1. **Confira as listas.** Time, estádio, cidade e campeonato precisam existir antes do jogo. Se faltar algum, cadastre no grupo *Listas* (a cidade vem antes do time e do estádio).
2. **Novo jogo.** Times, placar, data, horário, estádio, campeonato e quem foi. Em mata-mata, marque a opção e preencha fase, ida/volta/único e classificado.
3. **Escalação.** Técnico e jogadores dos dois times, titulares e quem entrou. Quem não aparecer na busca é cadastrado em *Jogador / Técnico*.
4. **Gols.** Autor, minuto e acréscimo.
5. **Observação, árbitro, público e vídeo.** O vídeo é o link do YouTube com os gols.
6. **Foto.** Envie o arquivo ou cole o link do Drive e marque quem aparece.
7. **Pendências.** Mostra o que ainda falta em cada jogo. Pode ficar em branco o que não for encontrado.
8. **Publicar no site**, no topo da página. O site atualiza em 1 ou 2 minutos.

### Regras de preenchimento

| Campo | Regra |
|---|---|
| Horário | Sempre o horário local do lugar do jogo |
| Gol nos acréscimos | Minuto 45 ou 90, com o resto em Acréscimo: 90+6 é minuto `90`, acréscimo `6` |
| Minuto acima de 90 | Só em gol de prorrogação |
| Gol contra | Entra no time que **ganhou** o gol, com "Contra" marcado; o autor é o jogador do outro time |
| Jogador | Nome pelo qual era conhecido + data de nascimento, que é o que separa homônimos. Busque antes de criar, para não duplicar |
| Observação | Só o que não tem campo próprio, em terceira pessoa ("O pai do Glauter foi com ele") |
| Presença | Só pessoas da família. Os demais são marcados apenas nas fotos |

## Fotos

Os arquivos ficam numa pasta do Google Drive; o banco guarda só o link.

- A pasta precisa estar compartilhada como **"Qualquer pessoa com o link"**, senão as fotos não abrem no site.
- O nome do arquivo é `data_idjogo_numero`, como `2026-11-26_356_02.jpg`. A página já envia com esse nome.
- Quem é da família e for marcado numa foto ganha presença no jogo automaticamente.
- Enviar arquivos pede a ligação com o Google Drive, uma vez por navegador. O passo a passo está na tela *Foto*. A conta Google usada precisa poder editar a pasta.
- Para usar outra pasta, troque `PASTA_FOTOS` em `cadastros/drive.js`.

## O banco

É um arquivo SQLite, o `proj_futebol_familia.db`, que fica **sozinho no ramo `banco`**. Cada alteração vira um commit lá, então o histórico do ramo também é o backup: para voltar atrás, recupere o arquivo de um commit anterior.

Não junte o ramo `banco` com o `main`. No `main`, o `.gitignore` deixa os arquivos `.db` de fora de propósito.

### Tabelas

| Tabela | O que guarda |
|---|---|
| `jogos` | Uma linha por jogo: times, placar, data, horário, estádio, campeonato, árbitro, público, observação, vídeo e `historico` (1 = jogo histórico) |
| `jogos_mata_mata` | Fase, ida/volta/único, como foi decidido, classificado, critério e o gol que valeu a vaga |
| `gols` | Autor, minuto, acréscimo e `contra`. `id_time` é o time que ganhou o gol |
| `jogador_tecnico` | Jogadores e técnicos, na mesma tabela. `historico = 1` aparece no Hall da Fama |
| `jogador_jogo` | Escalações: quem jogou, em que jogo e por qual time |
| `tecnico_jogo` | O técnico de cada time em cada jogo |
| `pessoa` | Família e amigos. `familia = 1` pode ter presença; `lista = 1` tem lista de jogos própria no site |
| `presenca` | Quem da família foi a cada jogo |
| `foto`, `foto_pessoa` | Link da foto no Drive e quem aparece nela |
| `times`, `estadios`, `cidades`, `campeonatos`, `arbitros` | Listas de apoio. Em `estadios`, `estadio` é o nome oficial e `apelido` é o popular |

`jogos_completos` é uma view que junta os nomes de times, estádio e campeonato, boa para consultar. As datas são texto no formato `AAAA-MM-DD`, e os horários, `HH:MM`.

### Mexer no banco pelo computador

Serve para correções que a página não faz, como apagar um jogo ou corrigir o placar. Precisa de Python 3, Git com acesso de escrita ao repositório e um editor como o [DB Browser for SQLite](https://sqlitebrowser.org/).

1. Clone o repositório e rode `scripts/sincronizar.bat`. Ele baixa o banco para a raiz do projeto.
2. Altere, salve e **feche** o editor.
3. Rode `scripts/publicar_site.bat` para enviar o banco e atualizar o site, ou `scripts/sincronizar.bat` para enviar só o banco.

Rode o `sincronizar.bat` sempre antes de começar. Se o banco tiver mudado nos dois lugares, ele pergunta qual versão fica e guarda a outra na pasta `copias/`.

Fora do Windows, use `python3 scripts/sincronizar.py` e `python3 scripts/exportar_site.py --publicar`.

## Alterar o código

Para ver o site no computador, rode na raiz do projeto:

```
python -m http.server
```

e abra http://localhost:8000/site/. Para publicar, basta dar push no `main`.

Cuidados:

- **A página de cadastros local grava no banco de verdade.** Não existe banco de teste.
- **A exportação existe em dois lugares:** `dadosDoSite()` em `cadastros/banco.js` e `exportar()` em `scripts/exportar_site.py`. Um campo novo precisa entrar nos dois, na mesma ordem, e ser lido em `site/app.js`.
- **Cache:** ao mudar arquivos de `cadastros/`, aumente o `?v=` no `cadastros/index.html`. No site, o `publicar_site.bat` faz isso sozinho; se publicar sem ele, aumente o `?v=` no `site/index.html`.
- **O `publicar_site.bat` envia tudo:** ele faz commit de qualquer alteração pendente na pasta, inclusive de código.
- **Outro repositório ou ramo:** o endereço está em `REPO` e `RAMO`, no começo do `cadastros/banco.js`, e em `RAMO` no `scripts/sincronizar.py`.

O repositório é público, assim como o banco e o `dados.json`. Não coloque aqui chaves nem dados que não possam ser vistos por qualquer pessoa.
