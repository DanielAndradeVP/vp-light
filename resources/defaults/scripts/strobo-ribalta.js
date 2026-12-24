// Estrobo rápido nas ribaltas. Só o canal de strobo: cor e dimmer ficam com a base.
function OnExecute() {
  for (const id of fixtures.select({ type: 'ribalta' })) {
    if (!adapter.setStrobe(id, 'rapido').ok) {
      const canal = getChannel(id, 'strobo');
      if (canal) SetChannel(canal, 230);
    }
  }
}

function OnTerminate() {
  for (const id of fixtures.select({ type: 'ribalta' })) {
    const canal = getChannel(id, 'strobo');
    if (canal) SetChannel(canal, 0);
  }
}
