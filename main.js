#!/usr/bin/env node
const router = require('./src/router');

router.run(process.argv.slice(2));
