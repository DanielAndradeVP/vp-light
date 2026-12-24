// Acelera o deslocamento dos moving heads (camada sobre o movimento em curso).
function OnExecute() {
  for (const id of fixtures.select({ type: 'moving' })) adapter.setMovementSpeed(id, 0.25);
}
