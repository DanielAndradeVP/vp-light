# Playground 3D — pré-visualizar um script só no 3D, sem ir pro palco

Data: 2026-10-04 · Status: **implementado e integrado em `main` (sem commit), app reiniciado em 2026-10-04. Falta o checklist manual da §6.** Decisões D1–D5 seguiram as recomendações.

## 1. Objetivo

Um botão na tela principal (e a tecla **Enter**) liga o **modo Playground 3D**. Com ele ligado:

- o próximo script que o operador apertar **roda só no preview 3D**;
- **nenhum byte do DMX real muda**: Art-Net, universo ao vivo, cenas e scripts que já estão rodando ficam intocados;
- apertar Enter de novo desliga o modo e o 3D volta a mostrar o palco real.

Critério de aceite principal (a "invariante de ouro"): **com o Playground ligado, o buffer passado a `sendArtDMX` em cada frame é idêntico byte a byte ao que seria enviado com o Playground desligado.**

## 2. Como o sistema funciona hoje (análise)

### 2.1 Caminho do DMX real

```
toggle (UI) → IPC script:toggleAt / script:toggleById / page_script:toggle
  → main.js compila o script (vm) → compositor.addLayer(...)
engine.js (setInterval 40 ms):
  interpolator.tick() → compositor.renderFrame() → universe (singleton)
  → sendArtDMX(ribaltaPhysicalCalib(universe))      ← palco
  → frameListeners(universe)                          ← 3D
```

- [electron/engine/engine.js](../../electron/engine/engine.js): um único loop. O 3D recebe o **mesmo** buffer (`getUniverse()`) logo depois do envio Art-Net.
- [electron/engine/compositor.js](../../electron/engine/compositor.js), [universe.js](../../electron/engine/universe.js) e [interpolator.js](../../electron/engine/interpolator.js) são **singletons de módulo**: há um só estado global, e tudo o que entra neles vai pro palco.
- [electron/main.js:299](../../electron/main.js#L299) `broadcastDmxUniverseToViewer3D`: manda `dmx-universe` para a janela 3D a cada frame. É **o único ponto** por onde o 3D recebe dados de DMX, e por isso é o lugar natural para trocar a fonte.

### 2.2 Por que o Playground é viável sem risco

Cada script já é isolado:

- [main.js:1079](../../electron/main.js#L1079) `buildScriptSandbox`: o script só enxerga `SetChannel`, `getChannel` (que resolve um alias para o número do canal e **não lê valores DMX**) e `adapter`. `SetChannel` escreve **apenas no buffer próprio da camada** (`buffer`/`touched`/`controlledMask`).
- [main.js:1172](../../electron/main.js#L1172) `compileScriptContext`: cada compilação cria um `vm.createContext` novo. Duas instâncias do mesmo script não compartilham estado.
- Um script não lê o universo. A saída dele depende só do próprio código e do tempo.

Conclusão: dá para compilar uma **segunda instância** do script, rodar o `OnExecute` dela num buffer separado e mandar o resultado **só** para o 3D. O compositor, o universo e o Art-Net nem ficam sabendo.

### 2.3 Armadilhas encontradas (o que pode vazar para o palco)

| # | Armadilha | Onde | Consequência se ignorada |
|---|-----------|------|--------------------------|
| A1 | Pôr a camada de preview no `compositor` | compositor.js | Ela entra no merge HTP e vai pro palco. **Proibido.** |
| A2 | Mesmo fora do merge, `getActiveControlledChannels()` lê todas as camadas | compositor.js / `filterSceneMapByActiveScripts` (main.js:426) | O preview "seguraria" canais e mudaria o `restoreState` das cenas ao vivo. |
| A3 | `_writeChannelToUniverse` chama `interpolator.setTarget/setSpeed` em pan/tilt e speed virtual | compositor.js | O preview mexeria no alvo de pan/tilt do moving **real**. |
| A4 | `SetChannel` consulta `compositor.isSceneLockedChannel` | main.js:1081 | O lock da cena ao vivo bloquearia canais no preview, que deixaria de mostrar o script fielmente. Não vaza pro palco, mas distorce o preview. |
| A5 | Registrar o preview em `runningScripts` | main.js | O botão do F-key acenderia como "rodando". O hot-reload (`reloadRunningConsumersOfEntry`) e o `stopAllRunningScripts` passariam a mexer nele. Os labels do 3D ficariam errados. |
| A6 | No renderer, `handleToggleScript` / `handleActivateFunctionButton` / `handleTogglePageScript` chamam `resolveUniverseState(activeScenes)` quando `result.running === false` | Main.jsx:1084, 1112, 1156 | Um toggle de preview reaplicaria a cena **no palco real**. É idempotente na maioria dos casos, mas é escrita ao vivo, e o objetivo é zero interferência. |
| A7 | **Enter num `<button>` com foco dispara `click`** (comportamento padrão do navegador) | qualquer botão da tela | Se o foco estiver num F-key, apertar Enter para ligar o Playground **ligaria esse script no palco**. Exige `preventDefault()`. |
| A8 | Vários caminhos disparam script: F-key clicada (Main.jsx:2981), F-key pelo teclado (1470), botões de função 1–9 (1442/1458), page-scripts nas teclas de cena (1448/2861), Painel de Operação (PainelOperacao.jsx:798/806) | renderer | Se a interceptação ficar só no renderer, um caminho esquecido vaza pro palco. |
| A9 | O preview roda no mesmo thread e no mesmo tick de 40 ms | engine.js | Um script pesado no preview poderia atrasar o frame real seguinte. |

## 3. Arquitetura proposta

### 3.1 Princípio

**O preview é um "mini-motor" paralelo, só de leitura em relação ao palco.** Ele tem buffer, interpolador e camada próprios, e a saída dele vai só para a janela 3D. A decisão "este toggle vai pro preview" é tomada **no main process**, num único ponto, para cobrir todos os caminhos de disparo (A8).

```
                       ┌──────────── modo Playground ligado? ────────────┐
toggle (qualquer UI) → │ main.js: routeToggle()                          │
                       │   não → fluxo atual (compositor → palco)        │
                       │   sim → previewEngine.setScript(arquivo)        │
                       └─────────────────────────────────────────────────┘

engine tick (40 ms): interp → compositor → sendArtDMX(palco) → listeners
                                                                  │
broadcastDmxUniverseToViewer3D:                                   ▼
   playground ligado? → previewEngine.renderFrame() → envia buffer do PREVIEW pro 3D
   desligado          → envia universo real pro 3D (como hoje)
```

O preview é calculado **depois** do `sendArtDMX` do frame. O frame real já saiu quando o preview roda (mitiga A9).

### 3.2 Novo módulo `electron/engine/previewEngine.js`

Responsabilidade única: manter **uma** camada de preview e produzir um `Uint8Array(512)` para o 3D.

Estado:
- `armed` (boolean): modo Playground ligado;
- `layer` (`{ buffer, touched, context, scriptId, label, file }` ou `null`): o script em pré-visualização;
- `universe`: instância **própria** de `DmxUniverse`, que usa o mesmo mapa de offsets para o 3D ficar geometricamente idêntico ao real;
- `interp`: instância **própria** do interpolador, para pan/tilt se mexer com a mesma suavidade do real.

API:
- `arm()` / `disarm()`: ao desarmar, roda o `OnTerminate` da camada de preview (num buffer descartável) e zera tudo;
- `setScript({ scriptId, label, file, compile })`: troca o script em preview;
- `clearScript()`;
- `renderFrame()` → `Uint8Array`: `interp.tick()` → `layer.OnExecute()` → aplica os canais tocados no `universe` do preview, respeitando os canais de fixture desabilitada → devolve o buffer;
- `getStatus()` → `{ armed, scriptId, label }`.

Regras rígidas:
- **não importa** `compositor` para escrever, nem o `universe` singleton, nem o `interpolator` singleton;
- não usa `ribaltaDebug` nem `ribaltaPhysicalCalib`, porque o 3D usa o universo lógico (igual a hoje);
- erro no `OnExecute` derruba só o preview (`clearScript` + aviso), nunca o tick do engine;
- **watchdog próprio**: se o `OnExecute` do preview passar de ~15 ms em 3 frames seguidos, o preview se autodesliga e avisa ("script pesado demais para o preview"). Protege o frame real (A9).

### 3.3 Refatorações aditivas (sem mudar o comportamento atual)

1. **universe.js**: exportar uma fábrica `createUniverse()` que devolve um novo `DmxUniverse`. O singleton e todas as exports atuais continuam iguais. Os offsets já são lidos de `_channelOffsets` no módulo, então a instância nova herda a calibração automaticamente.
2. **interpolator.js**: transformar o estado em fábrica `createInterpolator({ writeChannel })`. A instância padrão continua sendo exportada com as mesmas funções (`configure`, `tick`, `setTarget`…), escrevendo no universo singleton. O preview cria a dele, escrevendo no universo do preview, e reconfigura com o mesmo `buildInterpolatorConfig()` quando o show recarrega.
3. **main.js `buildScriptSandbox` / `compileScriptContext`**: aceitar uma opção `{ isLocked }`. O padrão continua `compositor.isSceneLockedChannel` (comportamento atual). O preview passa `() => false` (resolve A4).

Cada refatoração tem testes de paridade antes de qualquer feature (ver §6).

### 3.4 Interceptação no main (um ponto só)

Em [main.js](../../electron/main.js):

- `toggleScriptById(scriptId, options)`, que já recebe `script:toggleById` e, via `toggleScriptAtSlot`, também `script:toggleAt` e `script:toggle`: no início, `if (previewEngine.isArmed()) return togglePreview(scriptId)`;
- `page_script:toggle`: o mesmo, com o arquivo de `pageScriptMeta`;
- `togglePreview`: se o script já está em preview, limpa. Se não, compila com `compileScriptForSwap`-like **numa instância nova**, com `isLocked: () => false`, e faz `previewEngine.setScript`. **Nunca** toca `runningScripts`, `runningPageScripts`, `compositor` ou `emitScriptsChanged` (resolve A1, A2, A3, A5);
- retorno: `{ ok: true, preview: true, previewRunning: bool, scriptId }`. **Sem** o campo `running`, para o renderer não confundir com o estado ao vivo.

Novos IPC (main.js + preload.js):

| Canal | Direção | Uso |
|-------|---------|-----|
| `preview:setArmed(bool)` | renderer → main | botão / Enter |
| `preview:getStatus()` | renderer → main | sincronizar UI ao abrir |
| `preview:status` (evento) | main → renderer (janela principal e 3D) | `{ armed, scriptId, label }` sempre que mudar |

Ao armar, se a janela 3D estiver fechada, o main abre (`createViewer3DWindow()`).

Limpeza automática do preview (desarma): `show:load`, recarga de fixtures/patch, fechamento da janela 3D (opcional, ver decisão D4) e encerramento do app.

Hot-reload (fase 2, ótimo para quem cria script): se o arquivo do script em preview for salvo, recompilar o preview. É um caminho separado de `reloadRunningConsumersOfEntry`, que segue cuidando só dos scripts ao vivo.

### 3.5 Janela 3D

- `broadcastDmxUniverseToViewer3D`: se `previewEngine.isArmed()`, envia `previewEngine.renderFrame()` em vez do universo real;
- labels: em modo Playground, `viewer3d:active-scripts` envia `["PLAYGROUND: <nome>"]`, ou `["PLAYGROUND — aperte um script"]` se nada foi escolhido;
- [Viewer3D.jsx](../../src/screens/Viewer3D.jsx): ouvir `preview:status` e mostrar uma **faixa fixa** (âmbar/roxo) "PLAYGROUND — isto NÃO está no palco". Não precisa mexer em `scene.js`.

### 3.6 Tela principal (Main.jsx) e Painel de Operação

- **Botão** na barra de cima, ao lado do "3D": `Playground 3D`. Ligado, fica com cor forte e pulsando, e aparece um aviso permanente: *"Playground ligado — scripts NÃO vão pro palco (Enter para sair)"*;
- **Enter** em `handleKey`: `if (e.key === 'Enter') { e.preventDefault(); togglePlayground(); return; }`, colocado **antes** de qualquer outro atalho, com o mesmo filtro de `isEditableTarget` (o input do modal de page-script continua usando Enter normalmente). O `preventDefault` resolve A7. Cobre também o Enter do teclado numérico (`e.key === 'Enter'` nos dois);
- nos três handlers (`handleToggleScript`, `handleActivateFunctionButton`, `handleTogglePageScript`) e nos dois do PainelOperacao: `if (result?.preview) { atualizar destaque visual; return; }`, **antes** de qualquer `resolveUniverseState` ou `setPageScripts` (resolve A6);
- destaque visual no botão do script em preview (contorno tracejado, diferente do "rodando ao vivo"), alimentado por `preview:status.scriptId`;
- o estado do Playground mora no **main**: o renderer só espelha via `preview:status`. Assim, um F5 no renderer não "esquece" que o modo está ligado.

## 4. Decisões que precisam do Dan

Todas têm uma recomendação. Se não houver objeção, o plano segue com ela.

- **D1. Depois do primeiro script, os próximos apertos vão para onde?**
  *Recomendado: captura contínua.* Enquanto o Playground estiver ligado, todo aperto de script vai para o preview e **substitui** o anterior. Só o Enter desliga. Motivo: o erro perigoso é um aperto ir pro palco quando você achava que era preview. A alternativa "só o próximo, depois volta ao normal sozinho" deixa o 3D mostrando o preview enquanto o palco recebe outra coisa, e isso confunde no culto.
- **D2. Sobre o que o script aparece no 3D?**
  *Recomendado: fundo preto* (playground puro, só o script). 62 dos 63 scripts acendem o dimmer sozinhos. A exceção prática são os **modificadores** (`cor-mov-*`, `strobo-mov`, `frost-mov`…), que só mudam um parâmetro e no preto não mostram nada. Fase futura: opção "sobre uma cópia congelada do palco atual".
- **D3. Cenas (teclas ASDF…) com o Playground ligado?**
  *Recomendado: continuam indo pro palco normalmente*, porque não são scripts e o operador pode precisar delas no culto. Já as teclas de cena **que têm page-script** entram no preview, porque são scripts.
- **D4. Fechar a janela 3D desliga o Playground?**
  *Recomendado: sim*, para nunca ficar um "modo invisível" ligado.
- **D5. Macros:** fora do escopo da v1. O botão de macro continua indo pro palco (documentar no aviso).

Com o Playground ligado, Blackout (Espaço) e Congelar (Ctrl+Espaço / +) seguem agindo **só no palco**, como hoje, e não afetam o preview.

## 5. Fases de implementação

| Fase | Entrega | Arquivos | Risco ao vivo |
|------|---------|----------|---------------|
| 0 | Refatorações aditivas (§3.3) + testes de paridade | universe.js, interpolator.js, main.js (sandbox) | Baixo, se a paridade passar. Exige reiniciar o `npm run dev` **fora de culto** |
| 1 | `previewEngine.js` + testes unitários | electron/engine/previewEngine.js | Nenhum (módulo novo, sem chamadas) |
| 2 | Interceptação no main + IPC + preload + troca de fonte do 3D | main.js, preload.js | Médio: mexe no caminho do toggle. Validar a invariante |
| 3 | Faixa e labels na janela 3D | Viewer3D.jsx | Nenhum (hot reload) |
| 4 | Botão, Enter, destaques, `result.preview` nos handlers | Main.jsx, PainelOperacao.jsx | Baixo (hot reload) |
| 5 | Hot-reload do script em preview; opção D2 "sobre o palco" | main.js, previewEngine.js | Baixo |

Toda mudança em `electron/` exige reiniciar o app. **Fazer e testar fora do horário de culto.**

## 6. Testes e validação

Automatizados (vitest, pasta `tests/`):

1. **Invariante de ouro**: simular N frames com uma camada ao vivo e capturar o buffer passado a `sendArtDMX` (mock). Repetir com o Playground armado e um script pesado em preview. Os buffers devem ser **idênticos byte a byte**.
2. Paridade do `interpolator`: a instância padrão produz a mesma sequência de pan/tilt de antes da refatoração.
3. `createUniverse()`: a instância nova aplica o mesmo offset e não altera o singleton.
4. Com o Playground armado: `toggleScriptById` **não** altera `runningScripts`, `compositor.layerCount()`, `getActiveControlledChannels()` nem os alvos do interpolador real.
5. Erro no `OnExecute` do preview → preview limpo, engine segue, nenhuma camada real removida.
6. Watchdog: um preview lento (> 15 ms) é desligado sozinho.
7. Sandbox com `isLocked: () => false` escreve em canal travado pela cena; o padrão continua bloqueando.

Manual (fora do culto, com o palco ligado):

- deixar um script rodando ao vivo, ligar o Playground, apertar outro script: o palco não muda nada e o 3D mostra só o novo;
- apertar no Playground **o mesmo** script que está ao vivo: o palco continua e o 3D mostra a cópia;
- Enter com foco num botão de F-key: só alterna o Playground e não liga o script;
- testar todos os caminhos: F-key pelo mouse, F-key pelo teclado, botões 1–9, tecla de cena com page-script, Painel de Operação;
- sair do Playground: o 3D volta ao palco real na hora;
- o `olad`/monitor Art-Net não mostra nenhuma variação de canal durante o preview.

## 7. Riscos residuais

- **Esquecer o modo ligado no culto** e achar que o palco "não responde". Mitigação: aviso permanente na tela principal e no 3D, Enter para sair e D4.
- **Mesmo thread**: um script com laço pesado ainda pode custar até ~15 ms antes do watchdog agir. Isso acontece depois do envio Art-Net do frame, então no pior caso atrasa o próximo frame. Isolamento total exigiria `worker_threads`, o que é desproporcional para este uso.
- **Preview fiel, não idêntico**: no preview não entram scene-lock, a mistura com outras camadas nem a calibração física das ribaltas. É intencional ("playground puro"), mas um script pensado para rodar *junto* com outro vai parecer diferente sozinho. É isso que a opção D2 futura resolve.
