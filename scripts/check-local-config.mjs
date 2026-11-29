import {loadConfig} from './environment.mjs';
loadConfig('local');
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<24||major===24&&minor<12)throw Error('Node.js 24.12+ required.');
