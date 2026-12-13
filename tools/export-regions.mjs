// Emit the effective profile catalog for content review and data tooling.
import {catalog,schema,layers} from '../src/game/environment-profiles.mjs';
process.stdout.write(JSON.stringify({version:1,schema,layers,catalog},null,2)+'\n');
