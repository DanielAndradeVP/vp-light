// Liga o frost (feixe difuso) dos moving heads.
function OnExecute() {
  for (const id of fixtures.select({ type: 'moving' })) adapter.setFrost(id, 'ligado');
}

function OnTerminate() {
  for (const id of fixtures.select({ type: 'moving' })) {
    const canal = getChannel(id, 'frost');
    if (canal) SetChannel(canal, 0);
  }
}
