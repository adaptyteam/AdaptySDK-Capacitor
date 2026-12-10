/* eslint-env jest */
'use strict';

/** Keeps a `cap sync` rewrite or the Capacitor 8 binary package out of the committed Package.swift. */
const fs = require('fs');
const path = require('path');

const { checkCapacitorDependency } = require('../check-spm-capacitor-dependency.cjs');

const ROOT = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const DEPENDENCY = '.package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")';
const MANIFEST = read('Package.swift');
const REWRITTEN = MANIFEST.replace(
  DEPENDENCY,
  '.package(name: "capacitor-ios", path: "examples/adapty-devtools/ios/App/CapApp-SPM/symlinks/capacitor-ios")',
).replace('package: "capacitor")', 'package: "capacitor-ios")');
const CAPACITOR_8 = MANIFEST.replace(
  DEPENDENCY,
  '.package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")',
).replace('package: "capacitor")', 'package: "capacitor-swift-pm")');

test('accepts the committed Package.swift', () => expect(checkCapacitorDependency(MANIFEST)).toEqual([]));

test('rejects a manifest rewritten by cap sync', () => {
  const errors = checkCapacitorDependency(REWRITTEN);
  expect(errors.length).toBeGreaterThan(0);
  expect(errors.join('\n')).toContain('git restore --source=HEAD --staged --worktree Package.swift Package.resolved');
});

test('rejects the Capacitor 8 binary package', () => expect(checkCapacitorDependency(CAPACITOR_8)).not.toEqual([]));
