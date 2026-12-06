# @joaommotawork/pt-pt-lint

Verifica e corrige texto em português europeu (pt-PT) segundo o Acordo Ortográfico de 1990. Encontra três tipos de problema:

- **Português do Brasil:** vocabulário («usuário», «equipe», «tela»), grafia («contato», «registro», «gênero») e gramática (gerúndio depois de «estar», «Me diga» no início da frase).
- **Grafia anterior ao AO90:** «acção», «óptimo», «actual», «há-de».
- **Meses com maiúscula** a meio da frase («em Outubro»), exceto feriados como «25 de Abril».

Cada ocorrência é **corrigível** (só tem uma leitura em pt-PT e o `--fix` troca-a) ou **para rever** (pode estar certa: «arquivo» é _arquivo_ e não _ficheiro_, «fato» pode ser vestuário, «time» pode ser inglês).

Só lê texto: comentários, strings, texto JSX e HTML, valores de JSON, YAML, `.properties`, `msgstr` de gettext e `<target>` de XLIFF. Nunca altera chaves, identificadores, caminhos ou URLs. Ignora traduções de outras línguas e de pt-BR (`es.json`, `pt-BR/`, `app_pt_BR.ts`) e código minificado.

## CLI

```bash
pnpm exec pt-pt-lint            # ficheiros do repositório Git
pnpm exec pt-pt-lint --fix      # corrige o que é inequívoco
pnpm exec pt-pt-lint --strict   # falha também com o que é para rever
```

Depois de `--`, os caminhos são tomados à letra: um nome como `-notas.md` não é lido como opção e `a[bc].md` não é lido como padrão do Git. No PowerShell, usa `pnpm.cmd exec`, porque o `pnpm.ps1` retira o `--`.

Sai com 1 quando há ocorrências corrigíveis (ou qualquer uma, com `--strict`), com 2 em erros de uso. Um caminho ou padrão indicado que não corresponda a nenhum ficheiro (num repositório Git, a nenhum ficheiro seguido) é um erro de uso, e nada é verificado.

O `--fix` não escreve através de ligações simbólicas, para ficheiros ou pastas. Se o destino continuar com formas corrigíveis, o comando falha e indica o ficheiro.

## Configuração

`.pt-pt-lint.json` na raiz do repositório:

```json
{
  "allow": ["arquivo"],
  "disable": ["month-case"],
  "ignore": ["legacy/**"]
}
```

Regras: `br`, `ao90`, `accent`, `fato`, `time`, `gerund`, `proclisis`, `month-case`. Num ficheiro, `pt-pt-lint-disable-line` ignora a linha e `pt-pt-lint-disable-file` ignora o ficheiro.

## GitHub Actions

```yaml
name: pt-PT
on:
  pull_request:
    types: [opened, reopened, synchronize, ready_for_review, converted_to_draft]
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  pt-pt:
    if: github.event_name != 'pull_request' || github.event.pull_request.draft == false
    runs-on: ${{ vars.CI_RUNNER == 'self-hosted' && fromJSON('["self-hosted","linux","x64","joao-linux"]') || 'ubuntu-latest' }}
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: joaommota-labs/pt-pt-lint@v1
```

Cada ocorrência aparece como anotação na linha: erro se for corrigível, aviso se for para rever.

A Action vem do mirror público [joaommota-labs/pt-pt-lint](https://github.com/joaommota-labs/pt-pt-lint), por isso serve repositórios públicos e privados. O workflow **pt-pt-lint tag** (Actions → Run workflow) corre os testes do pacote e copia-o para o mirror. Depois move a tag `v1`. Assim, uma alteração na `main` não chega a todos os repositórios ao mesmo tempo. Uma alteração incompatível publica-se numa tag `v2` nova.

O workflow só publica a partir da `main`, e recusa publicar um commit anterior ao que a `v1` já publica. Cada publicação cria também uma tag fixa, `v1-<sha curto>`, com o commit deste repositório. O mirror tem uma regra que impede mover ou apagar essas tags. Quem quiser fixar a versão usa uma delas na Action e no `ref` do Lefthook. Não uses um SHA no `ref`: o Lefthook não o consegue clonar, sai com sucesso e o hook deixa de correr.

O input `args` da Action é separado por espaços ou linhas. A shell não interpreta o valor: a Action falha se encontrar aspas, `$`, `~`, chavetas, crases ou barras invertidas, e um caminho com espaços não pode ir em `args`. Um padrão como `docs/*.md` é lido pelo Git como _pathspec_, em que `*` também atravessa pastas. Precisa de um checkout com Git: sem repositório, não corresponde a nada e o passo falha.

## Lefthook

Sem instalar o pacote: o Lefthook clona o mirror na tag `v1` e corre `.lefthook/pre-commit/pt-pt-lint.mjs`. O script corrige os ficheiros em stage, volta a pô-los em stage e falha se ficar algo corrigível por corrigir.

```yaml
remotes:
  - git_url: https://github.com/joaommota-labs/pt-pt-lint.git
    ref: v1
    configs:
      - lefthook-remote.yml
```

O script também falha quando um ficheiro com alterações fora do stage ainda tem em stage formas corrigíveis (o Lefthook esconde essas alterações, mas outros gestores de hooks não) e quando corrige num `git commit <ficheiro>`, caso em que basta rever e repetir o commit. O script ignora as ligações simbólicas em stage.

Com o pacote instalado, o hook só verifica e falha se houver algo corrigível. Nesse caso, corrige no editor as linhas indicadas, revê as alterações, volta a pô-las em stage e repete o commit. Usa `git --literal-pathspecs add` (ou `add -p`, para pôr em stage só uma parte): sem essa opção, `git add 'a[bc].md'` também apanha `ab.md`.

```yaml
pre-commit:
  commands:
    pt-pt:
      run: pnpm exec pt-pt-lint -- {staged_files}
```

Não juntes `--fix` com `stage_fixed: true`: o Lefthook volta a pôr os nomes em stage como padrões do Git, e `a[bc].md` arrasta as alterações por acabar de `ab.md`. Para corrigir no próprio commit, usa o remote acima.

## Hooks do Claude Code

`pt-pt-lint --hook pre-tool-use` bloqueia escritas e envios (ficheiros, commits, emails, documentos) com texto que não é pt-PT; repetir a mesma chamada em 15 minutos confirma uma forma intencional. `pt-pt-lint --hook stop` pede uma correção quando a última resposta tem problemas.
