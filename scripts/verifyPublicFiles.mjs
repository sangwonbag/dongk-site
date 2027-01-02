import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { privateArtifact } from './publicBuildPolicy.mjs';
function verify(folder) {
  for (const entry of readdirSync(folder,{withFileTypes:true})) {
    if (entry.isDirectory()) verify(join(folder,entry.name));
    else if (privateArtifact(entry.name)) throw new Error('Private configuration is not a web asset. Remove it before publishing.');
  }
}
verify('dist');
