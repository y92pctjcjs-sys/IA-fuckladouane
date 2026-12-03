const finishes = new WeakMap();

// Replace only the alloy on the player's wheels. Templates, tyre and contact geometry are shared.
export function setMasteryRims(car, enabled) {
  for (const {rolling} of car.userData.wheels) {
    rolling.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material.name.startsWith('Forged alloy')) return;
      const original = mesh.userData.standardAlloy ??= mesh.material;
      if (enabled && !finishes.has(original)) {
        const finish = original.clone();
        finish.color.set('#ffbd61');
        finish.roughness = .32;
        finishes.set(original,finish);
      }
      mesh.material = enabled ? finishes.get(original) : original;
    });
  }
}
