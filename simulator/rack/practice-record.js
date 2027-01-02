"use strict";
// Device-local, unranked achievements. Never submit these to monthly prize scoring.
window.TrainingRecord = (() => {
  const key = "prempeh.training.credit.v1",
    modeKey = "prempeh.training.mode";
  const assignments = ["domain", "identity", "client", "carrier", "riser", "copper", "desk", "trunk"];
  const ids = [...assignments, ...Array.from({ length: 212 }, (_, i) => "lab" + (i + 1))];
  let memory = new Set(),
    persistent = true,
    choice = "beginner";
  function load(key, fallback) {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      persistent = false;
      return fallback;
    }
  }
  function store(key, text) {
    try {
      localStorage.setItem(key, text);
    } catch {
      persistent = false;
    }
  }
  function read() {
    let saved = [];
    try {
      saved = JSON.parse(load(key, "[]"));
    } catch {}
    if (Array.isArray(saved)) for (const id of saved) if (ids.includes(id)) memory.add(id);
    return memory;
  }
  function add(id) {
    if (!ids.includes(id) || read().has(id)) return false;
    memory.add(id);
    store(key, JSON.stringify([...memory]));
    return true;
  }
  function mode(value) {
    const options = ["beginner", "intermediate", "advanced"];
    if (options.includes(value)) {
      choice = value;
      store(modeKey, value);
    }
    const selected = load(modeKey, choice);
    return options.includes(selected) ? selected : "beginner";
  }
  function summary() {
    const completed = read();
    const native = assignments.filter((id) => completed.has(id)).length;
    const exercises = completed.size - native;
    const xp = native * 100 + exercises * 25;
    const rank =
      xp >= 4000
        ? "Lead engineer"
        : xp >= 1800
          ? "Systems engineer"
          : xp >= 600
            ? "Administrator"
            : xp >= 100
              ? "Technician"
              : "Trainee";
    const badges = [];
    if (completed.has("domain")) badges.push("Domain builder");
    if (assignments.slice(0, 3).every((id) => completed.has(id))) badges.push("Identity administrator");
    if (assignments.slice(3).every((id) => completed.has(id))) badges.push("Network troubleshooter");
    if (exercises >= 25) badges.push("25 work orders");
    if (exercises === 212) badges.push("Roadmap complete");
    return { xp, rank, native, exercises, badges, persistent };
  }
  // Compact, allowlisted completion flags only. No notes, passwords or machine data.
  function packed(other = "") {
    if (typeof other !== "string" || !/^[01]{220}$/.test(other)) other = "";
    const set = read();
    return ids.map((id, i) => (set.has(id) || other[i] === "1" ? "1" : "0")).join("");
  }
  function restore(bits) {
    if (typeof bits !== "string" || !/^[01]{220}$/.test(bits)) throw Error("Invalid practice record.");
    read();
    ids.forEach((id, i) => {
      if (bits[i] === "1") memory.add(id);
    });
    store(key, JSON.stringify([...memory]));
  }
  return { add, mode, summary, has: (id) => read().has(id), load, store, packed, restore };
})();
