"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const curriculum = join(__dirname, "../simulator/rack/curriculum");
const sections = [
  ["foundation", 1, 55],
  ["operations", 56, 111],
  ["defense", 112, 167],
  ["cloud", 168, 212],
];

function load(name, binding = name + "Steps") {
  const filename = join(curriculum, name + ".js");
  // Exercise the same classic-script lexical bindings as the browser.
  const context = vm.createContext(Object.create(null));
  vm.runInContext(readFileSync(filename, "utf8"), context, { filename });
  return vm.runInContext(binding, context);
}

function text(value, field) {
  assert.equal(typeof value, "string", field);
  assert.ok(value.trim(), field + " is empty");
}

function unique(values, field) {
  const seen = new Set();
  for (const value of values) {
    const normalized = value.trim().replace(/\s+/g, " ");
    assert.ok(!seen.has(normalized), field + " duplicates " + normalized);
    seen.add(normalized);
  }
}

function checkInput(field, where, verification = false) {
  assert.ok(Array.isArray(field), where);
  assert.ok([4, 5].includes(field.length), where + " contains unexpected fields");
  const [label, answer, other1, other2, hint] = field;
  text(label, where + " label");
  text(answer, where + " expected answer");
  const typed = other1 === null && other2 === null;
  if (typed) {
    assert.ok(!verification, where + " needs verification choices");
  } else {
    text(other1, where + " alternative 1");
    text(other2, where + " alternative 2");
    unique([answer, other1, other2], where + " choice");
  }
  if (verification || typed || field.length === 5) {
    text(hint, where + (verification ? " explanation" : " hint"));
  }
}

test("the published roadmap has ordered steps, unique references and valid workbook pages", () => {
  const roadmap = load("roadmap", "roadmap");
  assert.equal(roadmap.length, 212);
  for (const [index, row] of roadmap.entries()) {
    assert.equal(row.length, 6);
    const [step, topic, book, code, title, page] = row;
    assert.equal(step, index + 1);
    for (const entry of [topic, book, code, title]) text(entry, "step " + step);
    assert.ok(Number.isInteger(page) && page > 0, code + " page");
  }
  unique(roadmap.map(row => row[3]), "reference");
  unique(roadmap.map(row => row[4]), "activity");
});

for (const [section, first, last] of sections) {
  test(section + " has a complete exercise and check for every assigned step", () => {
    const steps = load(section);
    const expected = Array.from({ length: last - first + 1 }, (_, i) => String(i + first));
    assert.deepEqual(Object.keys(steps), expected);
    for (const [key, exercise] of Object.entries(steps)) {
      const where = "step " + key;
      assert.ok(Array.isArray(exercise) && exercise.length === 5, where);
      const [brief, evidence, fields, result, verify] = exercise;
      text(brief, where + " brief");
      text(evidence, where + " initial evidence");
      text(result, where + " simulated result");
      assert.ok(Array.isArray(fields) && fields.length >= 3 && fields.length <= 5, where + " inputs");
      fields.forEach((field, i) => checkInput(field, where + " input " + (i + 1)));
      unique(fields.map(field => field[0]), where + " input label");
      checkInput(verify, where + " verification", true);
    }
  });
}

test("every roadmap reference has exactly one distinct practical scenario", () => {
  const roadmap = load("roadmap", "roadmap");
  const byStep = new Map();
  for (const [section] of sections) {
    for (const [key, scenario] of Object.entries(load(section))) {
      assert.ok(!byStep.has(key), "duplicate exercise at step " + key);
      byStep.set(key, scenario);
    }
  }
  assert.equal(byStep.size, roadmap.length);
  for (const [step, , , code] of roadmap) {
    assert.ok(byStep.has(String(step)), "missing exercise for " + code);
  }
  unique(Array.from(byStep.values(), ([brief, evidence]) => brief + " " + evidence), "scenario");
});
