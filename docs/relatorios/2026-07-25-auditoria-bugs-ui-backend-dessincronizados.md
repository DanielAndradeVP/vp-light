# Auditoria — Bugs de dessincronia UI↔backend (25-07-2026)

> **Motivação:** depois de achar e corrigir o bug do `mov-desc-rib-reset` (script travado
> em execução após ser limpo da lista — ver `2026-07-25-bug-scriptlibrary-unassign-camada-orfa.md`),
> foi pedida uma varredura por outros bugs do mesmo tipo: ações que mudam só a UI (ou só
> o estado persistido) sem sincronizar o lado que realmente controla o DMX.
> **Status:** 1 novo bug CRÍTICO confirmado e mitigado (stopgap). Demais achados documentados,
> não corrigidos — decisão consciente de não mexer em mais nada arriscado durante o evento.

---

## 1. `mov-desc-rib-reset` ainda travado?

`runningScripts` (electron/main.js:595) é estado **só em memória** no processo Electron —
nunca é persistido no `show.json`. Não existe forma de inspecionar de fora se algo ainda
está órfão rodando sem estar com o processo já aberto e instrumentado. **Blackout força
parar tudo** (`stopAllRunningScripts` incondicional antes de `universe.blackout()`), então
se já foi apertado depois do incidente original, está garantidamente limpo. Recomendação
permanente: apertar Blackout sempre que desconfiar de um script órfão, até o próximo
reinício do app aplicar a correção do handler `scriptLibrary:unassign`.

---

## 2. Novo bug CRÍTICO confirmado: "sair do Blackout" no Painel de Operação não restaura nada

### Onde

- `src/screens/PainelOperacao.jsx:995-1002` (`handleBlackout`)
- `src/store/showStore.js:287-291` (`blackout()`, contexto compartilhado)

### O bug

```js
// PainelOperacao.jsx — ANTES
async function handleBlackout() {
  if (blackoutActive) {
    setBlackoutActive(false);      // só isso — nenhum IPC, nenhuma restauração
  } else {
    setBlackoutActive(true);
    await blackout();
  }
}
```

```js
// showStore.js — ANTES
const blackout = useCallback(async () => {
  await window.vp.blackout();
  await refreshScriptLibrarySnapshot();
  setActiveScenes([]);   // zera a memória global de "qual cena estava ativa"
}, [refreshScriptLibrarySnapshot]);
```

### Cenário de quebra

`activeScenes` é estado **compartilhado** entre as telas Main e Painel (mesmo `ShowProvider`).
Ao entrar em blackout pelo Painel de Operação (touch), `activeScenes` é zerado globalmente.
A partir daí:

- O botão de sair do blackout **no próprio Painel** não faz nada além de trocar um booleano
  local — nenhuma chamada IPC de restauração.
- O botão de sair do blackout **na tela Main** (`resolveUniverseState(activeScenes)`,
  Main.jsx:395-399) só funciona reaplicando as cenas que estavam em `activeScenes` — que já
  foi apagado. Ele "funciona" no sentido de não dar erro, mas restaura um mapa vazio.

Resultado prático: uma vez que o blackout é acionado pelo Painel de Operação, **nenhum dos
dois botões de saída consegue trazer a cena de volta**. O operador precisa lembrar
manualmente qual cena estava ativa e tocá-la de novo. Isso afeta diretamente o controle de
emergência mais usado da mesa.

### Por que a tela Main sozinha não tinha esse sintoma

`handleBlackout` da tela Main (Main.jsx:395-412) **não usa** o `blackout()` compartilhado —
chama `window.vp.blackout()` direto, sem nunca zerar `activeScenes`. Por isso, se todo o
ciclo (entrar e sair) acontece só pela tela Main, o bug não aparece. Ele só se manifesta
quando o Painel de Operação (touch) participa do ciclo — o caso mais comum em operação ao
vivo.

### Correção aplicada (stopgap, decidido com o usuário)

Foram apresentadas 3 opções (stopgap mínimo / correção completa do botão do Painel / só
documentar). Optado pelo **stopgap mínimo**, por ser a mudança de menor risco durante o
evento:

```diff
 const blackout = useCallback(async () => {
   await window.vp.blackout();
   await refreshScriptLibrarySnapshot();
-  setActiveScenes([]);
+  // NÃO zera activeScenes: blackout é um corte temporário de saída DMX, não uma
+  // desativação de cena. Zerar aqui apagava a memória de qual cena estava ativa
+  // e quebrava a restauração ao sair do blackout (achado crítico, 2026-07-25).
 }, [refreshScriptLibrarySnapshot]);
```

Efeito: entrar em blackout (por qualquer tela) não apaga mais a memória de cena ativa. O
botão de sair da tela Main volta a restaurar corretamente **sempre**, independente de qual
tela iniciou o blackout. Verificado que só `PainelOperacao.jsx` usa esse `blackout()`
compartilhado — `Main.jsx` e `SceneEditor.jsx` chamam `window.vp.blackout()` direto e não
são afetados pela mudança.

**Pendente (não corrigido, por escolha consciente):** o botão de sair do blackout **no
próprio Painel de Operação** continua sem efeito prático nenhum (só troca o booleano local
`blackoutActive`). Enquanto isso não for corrigido, a saída de blackout deve ser feita pela
tela Main. Mudança em `src/` — já está em vigor via hot reload, sem precisar reiniciar o app.

---

## 3. Outros achados da varredura (não corrigidos — só documentados)

### 3.1 Backend (`electron/main.js`) — handlers que mexem em algo "em execução"

| Handler | Severidade | Problema |
|---|---|---|
| `scriptLibrary:unassign` | ~~CRÍTICO~~ | **Já corrigido** (relatório anterior) — não parava a camada antes de desassociar. |
| `scriptLibrary:update` (main.js:1499) | MÉDIO | Permite trocar o arquivo (`entry`) associado a um script **enquanto ele está rodando**, sem recarregar a camada. A biblioteca passa a mostrar o arquivo novo, mas o DMX real continua saindo do código do arquivo antigo (já compilado) até o próximo toggle/hot-reload. |
| `page_script:create` (main.js:1965) | BAIXO/MÉDIO | Criar um page-script novo numa tecla de cena que já tem um rodando sobrescreve o metadado sem parar a camada antiga primeiro — toca com o rótulo errado até o próximo toggle daquela tecla (que aí sim para corretamente). |
| `compositor.addLayer` (compositor.js:96) | BAIXO (nota de robustez) | Sobrescreveria uma camada existente sem chamar `OnTerminate` dela, **se** algum caminho chamasse `addLayer` duas vezes pro mesmo id sem parar antes. Não foi encontrado nenhum caminho real que faça isso hoje — todos os chamadores já checam antes. Só como alerta pra manter essa invariante em mudanças futuras. |

**Handlers já corretos, conferidos para contraste:** `dmx:blackout`, `show:load`,
`script:clear`, `script:create` (troca de slot ocupado), `scriptLibrary:remove` (recusa
remover script ativo), `scriptPages:remove` (recusa remover página com script ativo),
`page_script:clear`, `page_script:toggle`/`script:toggle`, `macro:update`, `macro:remove`
(via `compositor.removeMacro` que já para a macro internamente), hot-reload do watcher de
arquivos (`swapRunningScript`).

### 3.2 Frontend (`src/`) — otimismo sem tratamento de falha

| Local | Severidade | Problema |
|---|---|---|
| `handleClearScript` (Main.jsx:946) | MÉDIO | Ignora completamente o retorno de `unassignScript(...)` — se falhar, nenhum aviso. O item "Desassociar" do mesmo menu (poucas linhas depois) já checa `.ok` corretamente; "Limpar" não. |
| `updateScene` (showStore.js:293) | MÉDIO | Aplica a mudança no estado local (`setShow`) **antes** de confirmar com o backend; se `window.vp.updateScene` falhar, nada reverte. Dois chamadores (`handleClearScene`, `handleCreatePageScript`) nem checam o retorno. |
| `resolveUniverseState` (Main.jsx:372) | MÉDIO | Dispara `window.vp.setActiveSceneChannels`/`restoreState` sem `await`/`catch` — falha vira rejeição não tratada, UI não percebe. |
| `handleRemove` de macro (PainelOperacao.jsx:589) | BAIXO | Remove da lista local sem checar sucesso do IPC (risco baixo na prática, já que o handler do lado servidor não falha nesse caso). |
| `handleBlackout` — entrada (Main.jsx:400) | BAIXO | `setBlackoutActive(true)` roda antes do `await`, sem `try/catch` ao redor. |

**Padrão correto para contraste:** `handleToggleArtNetFreeze` (Main.jsx:414) já faz
atualização otimista **com reversão explícita** em caso de erro — é o modelo a seguir se
esses pontos forem corrigidos no futuro.

---

## 4. Recomendação

Nenhum destes itens da seção 3 é tão crítico quanto os dois já tratados (camada órfã /
blackout sem saída), e mexer neles agora, no meio do evento, tem custo/risco maior que o
benefício imediato. Ficam registrados aqui para tratar com calma depois — o padrão comum a
todos é "checar o retorno antes de mexer no estado local, e nunca mexer no estado
persistido/compositor sem antes garantir que nada dependente ficou órfão".
