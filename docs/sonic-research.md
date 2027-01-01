# SCN® · Le tampon et la soupape

Fuite, Genesis 7 · 1er janvier 2027

## Ce qu’on veut faire entendre

Un bip court dit « maintenant ». Un son ascendant confirme que la seconde pression est tombée juste. Le moteur de simulation tranche dans les deux cas. Couper les effets conserve la même fenêtre de jeu.

| Événement validé | Geste sonore original | Durée du signal |
| --- | --- | ---: |
| Standard | Soupape, puis montée en pression | 168 ms |
| Fenêtre bleue | Lecteur optique sec | 75 ms |
| Perfect | Deux balayages ascendants superposés | 237 ms |
| Overdrive | Deux à-coups d’embrayage | 265 ms |
| Collapse | Aspiration, coupure de 25 ms, décompression grave | 520 ms |
| Takedown | Métal froissé, tampon, feuilles expulsées côté impact | 360 ms |

## Faits et hypothèses

Les travaux sur [le retour sensoriel et l’apprentissage moteur](https://pubmed.ncbi.nlm.nih.gov/23132605/) et [la sonification du mouvement](https://pubmed.ncbi.nlm.nih.gov/42236448/) soulignent l’importance du couple tâche–signal. Notre hypothèse est qu’un signal de départ différent de la confirmation rend le geste plus facile à apprendre. Pour la tester, faire alterner avec et sans effets sur le même trajet, inverser l’ordre pour la moitié des joueurs, relever l’écart temporel de la seconde pression et les confusions entre les deux sons. Vérifier la rétention sans son et le confort après plusieurs essais.

L’[erreur de prédiction de récompense](https://pubmed.ncbi.nlm.nih.gov/27069377/) concerne l’écart entre résultat attendu et obtenu. On ne peut en déduire une quantité de dopamine à partir d’un son ou d’un temps de jeu. Aucun gain aléatoire ni collecte physiologique.

## Intégration

Le [geste d’activation Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices) prépare six tampons mono synthétisés dans `course/audio.js`, à 24 kHz au maximum. Chaque lecture utilise une [source à usage unique et un tampon réutilisable](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode). Budget de 156 000 octets PCM à 24 kHz, trois voix ponctuelles réservées dans le plafond de 96. Un carambolage déclenche au plus deux chocs simultanés espacés de 140 ms au minimum. Les boucles d’ambiance et de moteur sont comptées séparément.

`nitroSerial` et `takedownSerial` identifient les événements par course. Entre deux rendus, seul le dernier signal de chaque famille est retenu. Le côté du choc est exprimé à l’écran, de −1 à gauche à +1 à droite. Les identifiants sont consommés même en sourdine. La pause, les [interruptions iOS](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state) et un volume d’effets nul arrêtent ces voix. La reprise passe par le geste du joueur.

## Vérification

`node --test course/tests/audio.test.js course/tests/sonic-combat.test.js` contrôle les échantillons, le routage, la saturation du budget, la reprise et la non-répétition avec un contexte de test. La simulation à pas fixe fournit les signaux de nitro, y compris deux pressions dans une même image à 5 Hz.

Banc tactile Chromium 158, 390 × 844, modules d’entrée, de simulation et d’audio réels. Le banc utilise deux boutons et un circuit vide. Une double pression à 182,4 ms avec la réserve pleine produit Standard puis Collapse. À 69 % et 181,9 ms, le second signal est Overdrive. À 551,7 ms, la séquence est Standard, fenêtre, Perfect. Aucun signal en double.

Essai séparé dans Chromium 158, vue tactile 390 × 844, AudioContext à 48 kHz. Mesure numérique avec AnalyserNode après compression, musique et moteur à zéro, volume général 75 %, effets 80 %, vitesse nulle. Événements injectés un par un. Crêtes de 0,095 à 0,206 en amplitude normalisée. La musique coupée laissait initialement une crête à 0,005 dans le délai. Après réglage des gains dès la création, silence à 0,00000 avant les signaux et en sourdine, aucune voix ponctuelle SCN restante après lecture. Ces mesures ne couvrent ni la sortie physique d’un iPhone, ni la latence Bluetooth, ni la reconnaissance à l’oreille dans le mix de course.
