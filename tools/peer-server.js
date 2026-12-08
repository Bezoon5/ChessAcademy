// Local PeerJS server for testing two-phone games offline.  npm i peer && node tools/peer-server.js
// Then open the app with ?peer=localhost:9000 in two different browsers.
const { PeerServer } = require('peer');
PeerServer({ port: 9000, host: '0.0.0.0', path: '/' });
console.log('PeerJS test server on port 9000');
