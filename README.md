# Projeto Futebol e Família

```
proj_futebol_familia/
├── proj_futebol_familia.db   ← cópia do banco (o oficial fica no GitHub, ramo banco)
├── app_debug/                ← app Streamlit para cadastrar e conferir o banco
│   └── main.py               (rode com: streamlit run app_debug/main.py)
├── exportar_site.py          ← gera docs/dados.json a partir do banco
├── sincronizar.bat          ← iguala o banco do computador e o do GitHub
├── publicar_site.bat         ← exporta e manda para o GitHub (site atualizado)
├── previa_site.bat           ← abre o site no seu computador antes de publicar
└── docs/                     ← o site (HTML + JS + dados.json)
```

## Como o site funciona

O site é estático: não tem servidor nem banco online. O `exportar_site.py` lê o
SQLite e grava tudo num arquivo `docs/dados.json` (~130 KB compactado). O navegador
baixa esse arquivo uma vez e faz todos os filtros e estatísticas na hora, sem esperar.

Por isso ele pode ficar hospedado de graça para sempre, nunca "dorme" e abre na hora.
A desvantagem: ele mostra o banco como estava na última publicação. Cadastrou jogos
ou fotos? Dê dois cliques em `publicar_site.bat`.

## Publicar no GitHub Pages (grátis) — só na primeira vez

1. Crie um repositório no GitHub (ex.: `arquibancada-familia`).
2. No terminal, dentro desta pasta:
   ```
   git init
   git add .
   git commit -m "Primeira versão do site"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/arquibancada-familia.git
   git push -u origin main
   ```
   O `.gitignore` já deixa de fora `credentials.json`, `token.json` e o `.db`.
3. No GitHub: **Settings → Pages → Build and deployment → Deploy from a branch →
   Branch `main`, pasta `/docs` → Save**.
4. Em 1 ou 2 minutos o site fica em `https://SEU_USUARIO.github.io/arquibancada-familia/`.

Depois disso, para atualizar: `publicar_site.bat`.

### Privacidade

No GitHub grátis o repositório do Pages precisa ser **público**: qualquer pessoa com
o link consegue ver os jogos, nomes e o `dados.json`. Se preferir fechar com senha,
dá para usar o **Cloudflare Pages** (aceita repositório privado, pasta de saída `docs`)
com o **Cloudflare Access**, que é grátis para até 50 pessoas e pede login por e-mail.

## Cadastros pelo navegador

https://guicunhar.github.io/Arquibancada-da-Familia/cadastros/ funciona em qualquer
computador e no celular. Na primeira vez em cada aparelho, cole uma chave do GitHub
(fine-grained token só deste repositório, com Contents: Read and write).

O banco oficial fica no GitHub, no ramo `banco`. Cada cadastro feito na página vira uma
versão nova lá. O botão "Publicar no site" atualiza o site da família.

### Usando o banco no computador (DB Browser, Streamlit, Claude)

1. Rode `sincronizar.bat` antes, para baixar a versão mais nova.
2. Altere o banco, salve e feche.
3. Rode `sincronizar.bat` de novo, para enviar.

Se o banco tiver mudado nos dois lugares, ele pergunta qual fica e guarda o outro na pasta
`copias`. O `publicar_site.bat` já sincroniza antes de publicar.

### Fotos pela página

Para enviar fotos ao Drive, crie uma vez um ID do cliente OAuth do tipo "Aplicativo da Web"
no Google Cloud, com a origem `https://guicunhar.github.io`, e cole o ID na tela Foto.

## Fotos

As fotos aparecem direto do Google Drive. Para carregarem no site, elas precisam estar
compartilhadas como **"Qualquer pessoa com o link"**. O jeito mais fácil é fazer isso
uma vez na pasta das fotos no Drive: os arquivos novos herdam a permissão.

## Filtros pelo link

Todo filtro fica guardado no endereço da página. Dá para salvar nos favoritos ou mandar
no WhatsApp, por exemplo: "vitórias do Flu em dias 16", ou "jogos em que o Cano fez gol
depois dos 80'". Clicar num jogo também gera um link direto para ele.
