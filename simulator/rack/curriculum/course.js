"use strict";
(() => {
  const steps = {
    ...foundationSteps,
    ...operationsSteps,
    ...defenseSteps,
    ...cloudSteps,
  };
  const books = [
    "Networking",
    "Systems / Server",
    "Cybersecurity",
    "Azure",
    "AWS",
  ];
  const names = [
    "Networking",
    "Systems administration",
    "Cybersecurity",
    "Microsoft Azure",
    "AWS",
  ];
  const colors = ["#56d5c2", "#8bbdff", "#c4a0fc", "#69caff", "#f8bf71"];
  const embedded = !!window.Commission;
  let main = document.querySelector("main");
  let desk = null;
  const key = "prempeh.build-order.v1";
  let records = {};
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && typeof saved === "object" && !Array.isArray(saved))
        records = saved;
    } catch {
      unavailable();
    }
  }
  function unavailable() {
    (
      document.querySelector("#storage") || document.querySelector("#notice")
    ).textContent =
      "Browser storage unavailable. Export your record before leaving.";
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(records));
    } catch {
      unavailable();
    }
  }
  read();
  for (const [n] of roadmap)
    if (records[n]?.done) TrainingRecord.add("lab" + n);
  const pad = (n) => String(n).padStart(3, "0");
  const labLink = (n) => "#" + roadmap[n - 1][3];
  const completed = (n) => !!records[n]?.done;
  const displayBook = (book) => names[books.indexOf(book)];
  const numDone = (rows) => rows.filter(([n]) => completed(n)).length;
  function element(parent, tag, content = "", cls = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = content;
    parent.append(el);
    return el;
  }
  function link(p, label, to, cls = "") {
    const a = element(p, "a", label, cls);
    a.href = to;
    return a;
  }
  function button(p, label, click, cls = "") {
    const b = element(p, "button", label, cls);
    b.type = "button";
    b.onclick = click;
    return b;
  }
  function download(name, content) {
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function report() {
    const lines = [
      "PrempehTech   /   Enterprise IT practice record",
      new Date().toISOString(),
      numDone(roadmap) + " of " + roadmap.length + " verified on this device",
      "",
    ];
    for (const [n, , book, code, title] of roadmap) {
      const r = records[n];
      if (!r) continue;
      lines.push(
        pad(n) + " · " + code + " · " + title,
        book + " · " + (r.done ? "Verified " + r.done : "In progress"),
      );
      if (r.applied)
        steps[n][2].forEach(([label], i) =>
          lines.push(label + " = " + r.applied[i]),
        );
      if (r.done) lines.push(steps[n][3], steps[n][4][4]);
      if (r.notes) lines.push("Notes", r.notes);
      lines.push("");
    }
    download("PrempehTech-practice.txt", lines.join("\n"));
  }
  function meter(p, title, rows) {
    const count = numDone(rows);
    const heading = element(p, "div", "", "balance");
    element(heading, "span", title);
    element(heading, "span", count + " / " + rows.length);
    const progress = element(p, "progress");
    progress.max = rows.length;
    progress.value = count;
    progress.setAttribute("aria-label", title);
  }
  const filters = { q: "", book: "", status: "" };
  function catalog() {
    document.title = "Enterprise IT lab curriculum | PrempehTech";
    const hero = element(main, "section", "", "hero");
    const intro = element(hero, "div", "", "intro");
    element(intro, "div", "ENTERPRISE IT   /   BUILD ORDER", "eyebrow");
    element(intro, "h1", "Lab curriculum");
    element(
      intro,
      "p",
      "Build the network, administer identities, investigate incidents and connect cloud services. Follow the published sequence or open a single exercise.",
    );
    if (!TrainingRecord.has("domain"))
      link(
        intro,
        "Start in 3D   ·   Set up the domain controller →",
        "../?build&learn",
        "primary",
      );
    const next = roadmap.find(([n]) => !completed(n));
    const actions = element(intro, "div", "", "actions");
    if (next)
      link(
        actions,
        (numDone(roadmap) || records[next[0]] ? "Continue" : "Start") +
          " at " +
          pad(next[0]) +
          "   →",
        labLink(next[0]),
        "primary",
      );
    button(actions, "Export record", report);
    const progress = element(hero, "div", "", "progress");
    meter(progress, "Verified exercises", roadmap);
    element(
      progress,
      "p",
      "Each exercise uses simulated evidence and its own settings. Your changes stay separate from the 3D free build and live cloud accounts.",
    );
    link(progress, "Explore the 3D enterprise  ↗", "../?build&learn");
    const tracks = element(main, "div", "", "tracks");
    const cards = books.map((book, i) => {
      const b = button(tracks, "", () => {
        filters.book = filters.book === book ? "" : book;
        refresh();
      });
      b.style.setProperty("--track", colors[i]);
      meter(
        b,
        names[i],
        roadmap.filter((row) => row[2] === book),
      );
      return b;
    });
    const toolbar = element(main, "div", "", "toolbar");
    const search = element(toolbar, "input");
    search.type = "search";
    search.placeholder = "Search by skill, step, host or lab ID";
    search.setAttribute("aria-label", "Search labs");
    search.value = filters.q;
    const status = element(toolbar, "select");
    status.setAttribute("aria-label", "Progress filter");
    for (const [label, value] of [
      ["All progress", ""],
      ["Not started", "new"],
      ["In progress", "active"],
      ["Verified", "done"],
    ])
      status.add(new Option(label, value));
    status.value = filters.status;
    button(toolbar, "Clear", () => {
      filters.book =
        filters.q =
        filters.status =
        search.value =
        status.value =
          "";
      refresh();
    });
    const summary = element(main, "p", "", "summary");
    summary.setAttribute("role", "status");
    const list = element(main, "div", "", "list");
    function refresh() {
      filters.q = search.value;
      filters.status = status.value;
      cards.forEach((c, i) =>
        c.setAttribute("aria-pressed", String(books[i] === filters.book)),
      );
      const rows = roadmap.filter(([n, topic, book, code, title]) => {
        if (filters.book && book !== filters.book) return false;
        const state = completed(n) ? "done" : records[n] ? "active" : "new";
        if (filters.status && filters.status !== state) return false;
        const terms = [
          pad(n),
          topic,
          book,
          displayBook(book),
          code,
          title,
          steps[n][0],
          steps[n][1],
        ]
          .join(" ")
          .toLowerCase();
        return filters.q
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((word) => terms.includes(word));
      });
      summary.textContent =
        rows.length +
        (rows.length === 1 ? " exercise" : " exercises") +
        (filters.book ? " · " + displayBook(filters.book) : "") +
        "  /  " +
        numDone(rows) +
        " verified";
      list.replaceChildren();
      if (!rows.length)
        element(
          list,
          "p",
          "No matches. Try another term or clear the filters.",
        );
      for (const [n, topic, book, code, title] of rows) {
        const row = link(list, "", labLink(n), "row");
        row.style.setProperty("--track", colors[books.indexOf(book)]);
        element(row, "span", pad(n), "num");
        const body = element(row, "div");
        element(body, "strong", title);
        element(body, "small", code + "   ·   " + topic);
        element(row, "span", displayBook(book), "book");
        element(
          row,
          "span",
          completed(n) ? "✓ Verified" : records[n] ? "Resume →" : "Open →",
          completed(n) ? "verified" : "go",
        );
      }
    }
    search.oninput = refresh;
    status.onchange = refresh;
    refresh();
  }
  function normalize(v) {
    return String(v ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  }
  function matches(field, value) {
    // Preserve case in typed identifiers and allow surrounding spaces.
    return field[2] === null
      ? String(value ?? "").trim() === field[1].trim()
      : normalize(value) === normalize(field[1]);
  }
  function inputFor(parent, field, value) {
    const [label, answer, b, c, hint] = field;
    const group = element(parent, "div", "", "field");
    const container = element(group, "label");
    element(container, "span", label);
    const input = element(container, b === null ? "input" : "select");
    if (b !== null) {
      input.add(new Option("Choose…", ""));
      const options = [answer, b, c];
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      for (const option of options) input.add(new Option(option, option));
    } else {
      input.maxLength = 250;
      input.spellcheck = false;
      input.autocomplete = "off";
      input.placeholder = "Enter the training value";
      input.setAttribute("autocapitalize", "off");
      if (!embedded || TrainingRecord.mode() === "beginner")
        element(group, "small", hint);
    }
    input.value = value ?? "";
    return input;
  }
  /** Numbered steps for one exercise. Each answer stays covered until the learner asks for it. */
  function guide(fields, verification) {
    const open = !embedded || TrainingRecord.mode() === "beginner";
    const box = element(main, "details", "", "panel lab-guide");
    box.open = open;
    const list = [
      ["Read the ticket and the starting evidence below. The values you need are there."],
      ...fields.map(([label, answer, other, , hint]) => [
        other === null
          ? "In “" + label + "”, type the value. " + hint
          : "In “" + label + "”, choose the option that fits the ticket.",
        answer,
      ]),
      ["Tap Apply & test. Each setting is checked. Fix any highlighted one and test again."],
      ["Answer the last question: " + verification[0], verification[1]],
      ["Tap Verify exercise. The exercise is then marked as done."],
    ];
    element(box, "summary", "How to complete this exercise   ·   " + list.length + " steps");
    const steps = element(box, "ol", "", "lab-steps");
    const covered = [];
    for (const [text, answer] of list) {
      const item = element(steps, "li", text);
      if (!answer || !open) continue;
      const show = button(
        item,
        "Show answer",
        () => {
          show.textContent = answer;
          show.disabled = true;
        },
        "answer",
      );
      covered.push(show);
    }
    if (covered.length)
      button(box, "Show all answers", (e) => {
        covered.forEach((b) => b.click());
        e.currentTarget.remove();
      });
    else element(box, "p", "Choose Beginner guidance in the room to see the answers here.");
  }
  function workspace(row) {
    const [n, topic, book, code, title, pg] = row;
    const [brief, evidence, fields, result, verification] = steps[n];
    const record = (records[n] ??= {});
    save();
    if (!embedded) document.title = code + " · " + title + " | PrempehTech";
    main.style.setProperty("--track", colors[books.indexOf(book)]);
    const nav = element(main, "div", "", "balance trail");
    if (embedded) button(nav, "← Back to room", desk.close);
    else {
      link(nav, "← All labs", "#catalog");
      link(nav, "Open in the 3D workplace", "../?build&learn&order=" + code);
    }
    element(nav, "span", "STEP " + pad(n) + "   /   " + roadmap.length);
    element(
      main,
      "div",
      displayBook(book) + "   /   " + code + "   /   " + topic,
      "eyebrow",
    );
    element(main, "h1", title);
    guide(fields, verification);
    const layout = element(main, "div", "", "workspace");
    const left = element(layout, "section", "", "panel");
    element(left, "h2", "01   Read the ticket");
    element(left, "p", brief, "brief");
    element(left, "h3", "Starting evidence");
    element(left, "pre", evidence);
    const plan = element(left, "details");
    element(plan, "summary", "Network diagram & address plan");
    element(
      plan,
      "p",
      "The roadmap uses one physical host and six virtual switches. Open either page at full size to check a network or host.",
    );
    for (const [src, title] of [
      ["network.png", "Roadmap topology"],
      ["inventory.png", "Virtual machines and IP addresses"],
    ]) {
      const path = (embedded ? "./curriculum/" : "") + src;
      const ref = link(plan, title + " ↗", path, "reference");
      ref.target = "_blank";
      ref.rel = "noopener";
      const image = element(ref, "img");
      image.alt = title;
      image.loading = "lazy";
      image.src = path;
    }
    const details = element(left, "details");
    element(details, "summary", "Reference & lab notes");
    element(details, "p", book + " workbook · page " + pg + "   /   " + code);
    link(
      details,
      "Open build order ↗",
      "/assets/youtube-videos/lab-roadmap.pdf#page=" +
        [20, 41, 45, 53, 74, 77, 98, 119, 140, 152, 167, 185, 202, 212]
          .filter((i) => n > i)
          .reduce((x) => x + 1, 3),
    ).target = "_blank";
    const notes = element(details, "textarea");
    notes.value = record.notes || "";
    notes.maxLength = 2000;
    notes.setAttribute("aria-label", "Your notes");
    notes.placeholder = "What changed? What would you check next?";
    notes.oninput = () => {
      record.notes = notes.value;
      save();
    };
    const right = element(layout, "div");
    const form = element(right, "form", "", "panel");
    element(
      form,
      "h2",
      "02   " +
        (book === "Cybersecurity"
          ? "Record your findings"
          : "Configure the scenario"),
    );
    element(
      form,
      "small",
      "Practice simulation · Use the lab’s exact spelling for typed values.",
    );
    const controls = fields.map((field, i) =>
      inputFor(form, field, record.draft?.[i]),
    );
    const actions = element(form, "div", "", "actions");
    const apply = element(actions, "button", "Apply & test", "primary");
    apply.type = "submit";
    const undo = button(actions, "Undo edits", () => {
      controls.forEach((c, i) => (c.value = record.applied?.[i] || ""));
      edit();
      show();
    });
    const status = element(form, "p", "", "feedback");
    status.setAttribute("role", "status");
    const checks = element(right, "section", "", "panel checks");
    checks.hidden = true;
    const capture = () => controls.map((c) => c.value.trim());
    function clear() {
      controls.forEach((c) => c.removeAttribute("aria-invalid"));
      status.textContent = "";
      checks.replaceChildren();
      checks.hidden = true;
    }
    function edit() {
      clear();
      record.draft = capture();
      save();
      undo.disabled =
        JSON.stringify(record.draft) ===
        JSON.stringify(record.applied || controls.map(() => ""));
    }
    function show() {
      if (
        !record.applied ||
        JSON.stringify(record.applied) !== JSON.stringify(record.draft)
      )
        return;
      const wrong = fields.flatMap((f, i) =>
        matches(f, record.applied[i]) ? [] : [i],
      );
      for (const i of wrong) controls[i].setAttribute("aria-invalid", "true");
      checks.hidden = false;
      const header = element(
        checks,
        "h2",
        wrong.length ? "Test report" : "03   Verify the result",
      );
      if (wrong.length) {
        status.textContent =
          fields.length -
          wrong.length +
          " of " +
          fields.length +
          " checks passed. Review the highlighted settings.";
        for (const i of wrong) {
          const [name, , , , hint] = fields[i];
          element(
            checks,
            "p",
            name + " · " + (record.applied[i] || "Missing value"),
            "bad",
          );
          if (hint && (!embedded || TrainingRecord.mode() !== "advanced"))
            element(checks, "small", hint);
        }
        if (embedded && TrainingRecord.mode() !== "beginner") {
          controls[wrong[0]].focus();
          return;
        }
        const coaching = element(checks, "details");
        element(coaching, "summary", "Compare with the expected settings");
        for (const i of wrong)
          element(coaching, "p", fields[i][0] + " → " + fields[i][1]);
        controls[wrong[0]].focus();
        return;
      }
      status.textContent = "All " + fields.length + " checks passed.";
      element(checks, "pre", result, "success");
      const choice = inputFor(checks, verification.slice(0, 4), record.check);
      const response = element(checks, "p", "", "feedback");
      response.setAttribute("role", "status");
      const close = button(
        checks,
        "Verify exercise",
        () => {
          if (!matches(verification, choice.value)) {
            response.textContent = "Review the simulated output and try again.";
            choice.focus();
            return;
          }
          record.check = choice.value;
          record.done = new Date().toISOString();
          TrainingRecord.add("lab" + n);
          save();
          finish();
        },
        "primary",
      );
      function finish() {
        response.textContent = "✓ Verified. " + verification[4];
        choice.disabled = true;
        close.remove();
        if (embedded) {
          desk.credit();
          button(checks, "Return to the workplace", desk.close, "primary");
          button(checks, "Next work order →", desk.next);
        } else if (n < roadmap.length)
          link(
            checks,
            "Next   ·   " + roadmap[n][3] + " →",
            labLink(n + 1),
            "primary",
          );
        else link(checks, "View your progress", "#catalog", "primary");
        button(checks, "Export record", report);
      }
      if (record.done) finish();
      header.tabIndex = -1;
    }
    form.oninput = edit;
    form.onsubmit = (e) => {
      e.preventDefault();
      clear();
      const submitted = capture();
      if (JSON.stringify(submitted) !== JSON.stringify(record.applied)) {
        delete record.done;
        delete record.check;
      }
      record.applied = record.draft = submitted;
      save();
      undo.disabled = true;
      show();
      if (!controls.some((c) => c.hasAttribute("aria-invalid")))
        checks.querySelector("h2").focus();
    };
    undo.disabled =
      JSON.stringify(record.draft || []) ===
      JSON.stringify(record.applied || []);
    show();
    if (embedded) return;
    const navBottom = element(main, "div", "", "balance trail");
    if (n > 1) link(navBottom, "← " + roadmap[n - 2][3], labLink(n - 1));
    link(navBottom, "Lab list", "#catalog");
    if (n < roadmap.length)
      link(navBottom, roadmap[n][3] + " →", labLink(n + 1));
  }
  function renderCourse() {
    main.replaceChildren();
    main.style.removeProperty("--track");
    const row = roadmap.find(
      (item) => item[3] === location.hash.slice(1).toUpperCase(),
    );
    if (row) workspace(row);
    else catalog();
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  if (embedded) {
    window.RoomOrders = {
      rows: roadmap,
      open(container, row, actions) {
        main = container;
        desk = actions;
        read();
        workspace(row);
      },
    };
    return;
  }
  window.addEventListener("hashchange", renderCourse);
  renderCourse();
})();
