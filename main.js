#!/usr/bin/env node
const router = require('./src/routerManager');

router.run(process.argv.slice(2));
