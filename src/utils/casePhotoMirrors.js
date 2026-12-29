// Only substitute byte-identical copies of these immutable public assets.
const mirrors = new Map();
for (const [commit, stem, count] of [
  ['1545be85098cdb9c5bfd817be429a8eaaac25d75', 'gongse-lx-53603-20261229', 5],
  ['f4f422e2568db19e344caae4e78e23792a5b3480', 'banggyo-kcc-ts5535m-20261229', 3],
]) {
  for (let index = 1; index <= count; index++) {
    const path = '/images/cases/' + stem + '-0' + index + '.webp';
    mirrors.set('https://raw.githubusercontent.com/sangwonbag/dongk-site/' + commit + '/public' + path, path);
  }
}

export function mirrorCasePhoto(url) {
  return mirrors.get(url) ?? url;
}
