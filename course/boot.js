import('./main.js?v=oculaire-victory-006').catch(error => {
  console.error('FLD course boot:', error);
  document.querySelectorAll('#overlay .panel').forEach(panel => { panel.hidden = true; });
  document.querySelector('#overlay').hidden = false;
  document.querySelector('#failure').hidden = false;
  document.querySelector('.tools').hidden=true;
  document.querySelector('#failureMessage').textContent = 'Le moteur 3D n’a pas pu démarrer. WebGL doit être disponible et les fichiers locaux du jeu doivent être chargés. Réessayez ou ouvrez l’arcade 2D.';
});
