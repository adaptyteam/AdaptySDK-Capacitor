#!/usr/bin/env node
// Refuses a Package.swift rewritten by a devtools `cap sync` (or still on Capacitor 8) before it is committed.
'use strict';

const fs = require('fs');
const path = require('path');

const MANIFEST_PATH = path.join(__dirname, '..', 'Package.swift');

const REQUIRED = [
  '.package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")',
  '.product(name: "Capacitor", package: "capacitor")',
];

const RESTORE = 'git restore --source=HEAD --staged --worktree Package.swift Package.resolved';

/** Returns one message per problem; `[]` for the committed form. */
function checkCapacitorDependency(manifest) {
  const errors = [];
  if (manifest.includes('capacitor-ios')) {
    errors.push(
      `Package.swift depends on "capacitor-ios", the local path \`cap sync\` writes. ` +
        `Do not commit it; restore the committed form with \`${RESTORE}\`.`,
    );
  }
  if (manifest.includes('capacitor-swift-pm')) {
    errors.push('Package.swift depends on "capacitor-swift-pm", the Capacitor 8 binary package.');
  }
  for (const required of REQUIRED) {
    if (!manifest.includes(required)) {
      errors.push(`Package.swift is missing \`${required}\`.`);
    }
  }
  return errors;
}

// argv is ignored: lint-staged appends the staged file paths.
if (require.main === module) {
  const errors = checkCapacitorDependency(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  if (errors.length > 0) {
    errors.forEach((error) => process.stderr.write(`ERROR: ${error}\n`));
    process.exit(1);
  }
  process.stdout.write('OK: Package.swift depends on the Capacitor source package.\n');
}

module.exports = { checkCapacitorDependency };
