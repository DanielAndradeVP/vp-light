# Bug — Script fica travado "em execução" após ser limpo da lista (25-07-2026)

> **Status:** CAUSA RAIZ IDENTIFICADA E CORRIGIDA NO CÓDIGO. **Correção ainda NÃO ativa**
> (exige reiniciar `npm run dev` — não reiniciado de propósito, evento em andamento).
> **Impacto:** ao limpar um script pelo menu de contexto da tela principal enquanto ele
> está rodando, o slot fica vazio mas a camada DMX continua executando pra sempre, sem
> nenhum jeito de pará-la pela UI normal.
> **Caso relatado:** `mov-desc-rib-reset` ficou "travado" em execução depois de limpo da lista.
> **Mitigação imediata usada:** Blackout (para todos os scripts/macros antes de zerar o universo).

---

## 1. Resumo executivo

O operador limpou o script `mov-desc-rib-reset` do slot dele na tela principal enquanto
ele estava rodando. O F-key/slot ficou vazio (sumiu "da lista"), mas o script continuou
executando — a Ribalta ficou presa no estado do último frame do script, sem responder a
mais nada pela interface normal.

A causa é um bug de paridade entre dois caminhos de código que fazem quase a mesma coisa:

- `script:clear` (usado por outro fluxo) **para a camada antes** de desassociar.
- `scriptLibrary:unassign` (o que o menu de contexto "limpar" da tela principal realmente
  chama) **nunca para a camada** — só remove a associação do F-key/page-script no show,
  deixando o script rodando pra sempre, órfão, sem nenhum slot que aponte pra ele.

Blackout resolve na hora (ele para todos os scripts e macros antes de zerar o universo),
mas o bug se repete em qualquer script limpo enquanto ativo, até a correção entrar em
vigor com um reinício do app.

---

## 2. Sintomas relatados vs. realidade

- **Relatado:** "deu bug no mov-desc-rib-reset, ele travou no 'script em execução' depois
  que eu limpei ele da lista."
- **Realidade confirmada no código:** não é trava/crash do script em si — é a camada DMX
  dele nunca ter sido removida do compositor. O script continua rodando `OnExecute` a
  cada 40ms normalmente; só não existe mais nenhum F-key/slot que o controle, porque a
  associação foi apagada sem parar a execução primeiro.

---

## 3. Caminho do bug (UI → IPC → main process)

```
Tela principal → menu de contexto do F-key/slot → "limpar"
  → handleClearScript(pageId, fkey)                         [src/screens/Main.jsx:946]
  → unassignScript(scriptId)                                [src/store/showStore.js:326]
  → window.vp.scriptLibraryUnassign(scriptId)               [electron/preload.js:122]
  → ipcMain.handle('scriptLibrary:unassign', ...)           [electron/main.js:1591]
        └─ NÃO chamava stopScriptById() antes de desassociar ⚠️
```

Comparando com o caminho irmão que está correto:

```
ipcMain.handle('script:clear', (_, pageId, fkey) => {
  ...
  stopScriptById(resolved.scriptId, 'limpar');   // ← para a camada primeiro
  current.scriptPages = scriptLibraryLogic.unassignEntry(...);
  ...
});
```

(`electron/main.js:1275-1290`)

O handler `scriptLibrary:unassign` (electron/main.js:1591, antes da correção) fazia só:

```js
ipcMain.handle('scriptLibrary:unassign', (_, id) => {
  try {
    const current = show.getShow();
    if (!current) throw new Error('Nenhum show carregado.');
    const nextPages = scriptLibraryLogic.unassignEntry(
      current.scriptLibrary || {},
      current.scriptPages || { pages: [] },
      id
    );
    // ... salva o show e emite scriptsChanged, sem nunca tocar em runningScripts/compositor
  } catch (e) { ... }
});
```

Sem a chamada a `stopScriptById(id, ...)`, a camada (`compositor.addLayer` feita em
`startScriptById`/`toggleScriptAtSlot`) nunca recebe `stopLayer` → `OnTerminate` nunca é
chamado → o buffer da camada nunca é zerado → o compositor continua misturando esse
`OnExecute` no universo a cada frame, indefinidamente. `runningScripts[id]` também nunca é
limpo, então o backend genuinamente considera o script "em execução" — não é só a UI que
está errada, o script realmente continua rodando.

---

## 4. Por que "Blackout" resolveu na hora

`dmx:blackout` (electron/main.js) chama `stopAllRunningScripts('blackout')` — que **para
todos** os scripts em `runningScripts`, F-keys, page-scripts e macros, independente de eles
terem slot associado ou não — antes de `universe.blackout()`. Como o script órfão ainda
está em `runningScripts` (só não está mais em nenhum `scriptPages`), o Blackout o alcança
e para corretamente. É por isso que a mitigação funcionou mesmo sem o F-key aparecer mais
na lista.

---

## 5. Correção aplicada

`electron/main.js`, handler `scriptLibrary:unassign`:

```diff
 ipcMain.handle('scriptLibrary:unassign', (_, id) => {
   try {
     const current = show.getShow();
     if (!current) throw new Error('Nenhum show carregado.');
+    // Evita deixar uma camada DMX orfa rodando pra sempre: se o script estava
+    // ativo no slot que estamos desassociando, para a camada antes (mesma
+    // logica do handler script:clear, que ja fazia isso corretamente).
+    if (runningScripts[id]) {
+      stopScriptById(id, 'unassign');
+    }
     const nextPages = scriptLibraryLogic.unassignEntry(
       current.scriptLibrary || {},
       current.scriptPages || { pages: [] },
       id
     );
     ...
```

Agora `scriptLibrary:unassign` tem a mesma garantia que `script:clear` já tinha: nenhuma
camada fica rodando sem um slot que a controle.

**Não fixado nesta correção (fora do escopo, mesmo padrão pode existir em outro lugar):**
não foi auditado se `scriptLibrary:remove` (que já bloqueia remoção de script ativo com um
erro explícito) ou outros fluxos de remoção de página/script têm o mesmo tipo de lacuna.
Recomenda-se uma varredura futura por todo handler que mexe em `scriptPages`/`scriptLibrary`
sem checar `runningScripts` antes.

---

## 6. Ação pendente

- [ ] Reiniciar `npm run dev` num momento seguro (fora do culto) para a correção entrar em
      vigor — mudança em `electron/main.js` não é pega por hot reload.
- [ ] Depois do reinício, testar: iniciar um script em qualquer F-key, limpar pelo menu de
      contexto enquanto ele roda, e confirmar que a camada para (canal volta pro estado da
      cena, `runningScripts` não retém o id).

---

## 7. Checklist rápido para o operador (se acontecer de novo antes do reinício)

1. Um F-key/slot sumiu da tela mas a luz continua se comportando como se um script
   estivesse rodando (ex.: ribalta presa numa posição, movendo sozinha, etc.)?
2. Aperte **Blackout** — ele para todos os scripts/macros ativos (inclusive órfãos sem
   slot) antes de zerar o universo. Resolve na hora.
3. Evite usar "limpar" no menu de contexto em um script que está **ativo/rodando** até o
   próximo reinício do app — prefira parar o script primeiro (toggle off) e só depois
   limpar o slot.
