"use strict";
const Training = (() => {
  const R = TrainingRecord,
    C = Commission,
    D = PrempehDirectory,
    S = PrempehSystems;
  const path = "prempeh.training.assignment";
  const strip = document.querySelector("#shift");
  const jobs = [
    ["domain", "Set up the domain controller", "Systems technician", "room", "DC-01"],
    ["identity", "Provision an HR employee", "Directory administrator", "room", "DC-01"],
    ["client", "Bring the new employee online", "Desktop support", "hr", "HR-01"],
  ];
  const params = new URLSearchParams(location.search);
  let selected = params.get("order") || R.load(path, "domain");
  let result = "",
    reveal = false;
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  function button(text, run, cls) {
    const b = make("button", text, cls);
    b.type = "button";
    b.onclick = run;
    return b;
  }
  function link(text, to) {
    const a = make("a", text);
    a.href = to;
    return a;
  }
  function select(label, values, active, change) {
    const field = make("select");
    field.setAttribute("aria-label", label);
    for (const [value, text] of values) field.add(new Option(text, value));
    field.value = active;
    field.onchange = () => change(field.value);
    return field;
  }
  const order = () => window.RoomOrders?.rows.find((row) => row[3] === selected);
  function destination(row) {
    const [, topic, book] = row;
    if (book === "Networking") return ["Network technician", "noc", "NOC-01"];
    if (book === "Cybersecurity") return ["Security analyst", "noc", "NOC-02"];
    if (["Azure", "AWS"].includes(book)) return [book + " administrator", "office", "IT-MGR"];
    if (/driver|workstation|desktop|printer/i.test(row[4]))
      return ["Desktop support", "support", "TECH-01"];
    return [
      /identity/i.test(topic) ? "Directory administrator" : "Systems administrator",
      "room",
      "ADMIN",
    ];
  }
  function task() {
    const row = order();
    return row ? [row[3], row[4], ...destination(row)] : jobs.find((j) => j[0] === selected) || jobs[0];
  }
  function activate(id) {
    selected = id;
    R.store(path, id);
    result = "";
    reveal = false;
    if (params.has("order")) {
      params.delete("order");
      history.replaceState(null, "", "?build&learn");
    }
    updateTraining();
    strip.scrollIntoView({ block: "start" });
  }
  function pop(label, cls) {
    const modal = make("dialog", "", cls);
    modal.setAttribute("aria-label", label);
    modal.onclose = () => modal.remove();
    const top = make("div", "", "job-top");
    top.append(
      make("strong", label),
      button("Close", () => modal.close()),
    );
    modal.append(top);
    document.body.append(modal);
    modal.showModal();
    return modal;
  }
  function board() {
    const win = pop("Your work orders", "job-board");
    const summary = make("section", "", "job-stats");
    const { xp, rank, native, exercises, badges, persistent } = R.summary();
    summary.append(
      make("strong", rank + "   ·   " + xp + " practice XP"),
      make(
        "p",
        native +
          " of 8 workplace badges and tickets   /   " +
          exercises +
          " of 212 curriculum exercises",
      ),
      make("p", badges.join("   ·   ") || "Commission DC-01 to earn the Domain builder badge."),
      make(
        "p",
        "Earn 100 XP per workplace assignment and 25 per verified exercise, once each. Ranked projects count toward the monthly leaderboard.",
      ),
      link("Sync progress and view rankings", "/simulator/#enterprise-record"),
    );
    if (!persistent)
      summary.append(make("p", "Storage unavailable. Progress lasts for this visit only."));
    win.append(summary);
    const choose = (id, title, info, done) => {
      const item = button(
        "",
        () => {
          win.close();
          activate(id);
        },
        "job-row",
      );
      item.append(make("strong", (done ? "✓  " : "") + title), make("span", info));
      return item;
    };
    win.append(make("h2", "Workplace assignments"));
    jobs.forEach(([id, title, role, room], i) => {
      win.append(choose(id, i + 1 + "   ·   " + title, role + "   /   " + rooms[room], R.has(id)));
    });
    win.append(make("h2", "Incoming repairs"));
    for (const [id, [target, label]] of Object.entries(tickets)) {
      win.append(link((R.has(id) ? "✓  " : "") + target + "   ·   " + label, "?build&ticket=" + id));
    }
    win.append(link((R.has("trunk") ? "✓  " : "") + "#1042   ·   Connect the HR wing", "./"));
    win.append(make("h2", "Curriculum assignments"));
    const search = make("input");
    search.type = "search";
    search.placeholder = "Search topic, room or lab code";
    search.setAttribute("aria-label", "Search work orders");
    const filters = make("div", "", "job-filters"),
      list = make("div"),
      count = make("p");
    const filter = select(
      "Discipline",
      [["", "All disciplines"], ...Array.from(new Set(RoomOrders.rows.map((r) => r[2])), (v) => [v, v])],
      "",
      refresh,
    );
    const pending = select(
      "Progress",
      [
        ["", "All assignments"],
        ["open", "Unfinished"],
        ["done", "Verified"],
      ],
      "",
      refresh,
    );
    function refresh() {
      const term = search.value.trim().toLowerCase();
      list.replaceChildren();
      for (const row of RoomOrders.rows) {
        const [n, topic, book, code, title] = row;
        const [role, room, pc] = destination(row);
        const done = R.has("lab" + n);
        if (
          (filter.value && book !== filter.value) ||
          (pending.value && done !== (pending.value === "done"))
        )
          continue;
        if (![code, topic, book, title, role, rooms[room], pc].join(" ").toLowerCase().includes(term))
          continue;
        list.append(
          choose(code, code + "   ·   " + title, role + "   /   " + rooms[room] + "   /   " + pc, done),
        );
      }
      count.textContent = list.childElementCount + " matching work orders";
    }
    search.oninput = refresh;
    filters.append(search, filter, pending);
    win.append(filters, count, list);
    refresh();
  }
  function nextOrder() {
    const rows = RoomOrders.rows;
    const start = rows.indexOf(order()) + 1;
    const row = [...rows.slice(start), ...rows.slice(0, start)].find((r) => !R.has("lab" + r[0]));
    if (row) activate(row[3]);
    else board();
  }
  function openOrder() {
    const row = order();
    if (!row || page !== task()[3]) return;
    const win = pop(task()[2] + "   /   " + task()[4], "job-sheet");
    const content = make("div", "", "job-content");
    win.append(content);
    RoomOrders.open(content, row, {
      close: () => win.close(),
      next: () => {
        win.close();
        nextOrder();
      },
      credit: updateTraining,
    });
  }
  function shortcut(id) {
    if (!C.active || !order() || task()[4] !== id) return null;
    return { label: "Work order " + selected, run: openOrder };
  }
  function tests(id, sys, dir, net) {
    if (id === "domain") return C.checks(sys, dir, net);
    const user = D.byLogon(dir, "aboateng");
    const ready = S.domainUp(sys, "ADMIN", net);
    const member = !!user && D.groupsOf(dir, user.id).some((o) => o.name === "HR-Staff");
    if (id === "identity")
      return [
        ["Domain services available to ADMIN", ready],
        [
          "Enabled account aboateng under Human Resources",
          !!user?.enabled && D.get(dir, user.parent).name === "Human Resources",
        ],
        ["HR-Staff membership", member],
        ["No administrative rights", !!user && !D.tokenOf(dir, user.id).admin],
      ];
    return [
      ["DHCP service running", sys.machines["DC-01"].services.DHCP],
      [
        "HR-01 received its reserved staff lease",
        sys.machines["HR-01"].nic.dhcp &&
          sys.machines["HR-01"].lease?.segment === "staff" &&
          S.address(sys, "HR-01", net)?.ip === "10.20.10.11",
      ],
      ["HR-01 can reach the domain", S.domainUp(sys, "HR-01", net)],
      [
        "Ama signed in to HR-01 with HR-Staff access",
        member &&
          !!sys.machines["HR-01"].cached?.[user.id]?.token.groups.includes(
            D.list(dir).find((g) => g.name === "HR-Staff")?.id,
          ),
      ],
    ];
  }
  const find = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.classList.add("job-target");
    setTimeout(() => el.classList.remove("job-target"), 3200);
  };
  const go = (room) => {
    dispatchAction("go", room);
    strip.scrollIntoView({ block: "start" });
  };
  function plan(sys, dir, net) {
    const [id, title, role, room, pc] = task();
    const row = order();
    const action = (what, help, label, run) => ({ what, help, label, run });
    const visit = (room) =>
      action(
        "Go to " + rooms[room],
        "Choose the room on the floor plan, or use the room selector.",
        "Enter " + rooms[room],
        () => go(room),
      );
    const open = (id) => () => dispatchAction("computer", id);
    const focus = (what, help, selector) => action(what, help, "Show location", () => find(selector));
    const domain = sys.deployment;
    const domainFirst = () =>
      action(
        "Commission DC-01 first",
        "Return to your saved installation and finish setting up the domain.",
        "Resume Lab 1",
        () => activate("domain"),
      );
    if (row) {
      if (page !== room) return visit(room);
      return action(
        "Use the " + pc + " training desk",
        "Open the assigned case here or from the workstation’s Start menu. Each case uses isolated training settings and its own address plan.",
        "Open " + id,
        openOrder,
      );
    }
    if (id !== "domain" && !domain.verified) return domainFirst();
    if (id === "client" && !domain.identity)
      return action(
        "Create the employee account first",
        "Complete the HR provisioning ticket.",
        "Resume Lab 2",
        () => activate("identity"),
      );
    if (id === "client" && !sys.machines["DC-01"].services.DHCP) {
      if (page !== "room") return visit("room");
      return action(
        "Start DHCP on DC-01",
        "Sign in to DC-01. In Tools → Services, select DHCP and Start. The staff scope is already configured.",
        "Open DC-01",
        open("DC-01"),
      );
    }
    if (page !== room) return visit(room);
    const check = () =>
      action(
        "Test the deployment",
        "Verify the current configuration from the training network. A failed check can be retried.",
        "Run checks",
        verify,
      );
    if (id === "domain") {
      if (!cabinet.units[pc])
        return focus(
          "Mount DC-01 in the server cabinet",
          "Select Servers, then choose two empty units for DC-01. You can also select an empty bay in the 3D server cabinet.",
          ".cabinet",
        );
      if (!liveFeeds(pc).length)
        return focus(
          "Connect a power supply",
          "Select DC-01, connect PSU A and check the PDU. Either live feed is sufficient.",
          ".cabinet",
        );
      if (!powerById[pc])
        return focus(
          "Power on DC-01",
          "Select DC-01 in the server cabinet and choose Start server.",
          ".cabinet",
        );
      if (!runs[hostIds[pc]]?.connected)
        return focus(
          "Connect the server’s Ethernet lead",
          "Select DC-01 in the cabinet and choose Connect NIC. The switch end is prepatched to SW-01 port 1.",
          ".cabinet",
        );
      if (S.segment(sys, pc, net).name !== "staff")
        return action(
          "Repair the server uplink",
          "Restore SW-01 power. Patch the DC-01 jack to an enabled staff port.",
          "Inspect rack",
          () => go("rack"),
        );
      const admin = D.byLogon(dir, D.TRAINING.admin.logon);
      if (domain.stage === "online" && sys.machines[pc].cached?.[admin?.id]) return check();
      const instructions = {
        workgroup: C.staticReady(sys)
          ? [
              "Install the server roles",
              "Choose Add roles and features. Install Active Directory Domain Services, DNS Server and management tools.",
            ]
          : [
              "Configure static IPv4",
              "Sign in with the training local account. Open Configure this local server → Ethernet. Use the change request in Server Manager.",
            ],
        roles: [
          "Promote DC-01",
          "Choose Promote this server to a domain controller. Add a new forest, confirm DNS and the global catalog, then set a fictional DSRM password.",
        ],
        restart: ["Restart the server", "Sign back in locally and choose Restart now."],
        online: [
          "Sign in to the new domain",
          "Unlock DC-01. Use Administrator and the training password shown. Inspect AD DS and DNS in Server Manager, then return to the room.",
        ],
      };
      return action(...instructions[domain.stage], "Open DC-01", open(pc));
    }
    if (tests(id, sys, dir, net).every((v) => v[1])) return check();
    if (id === "identity")
      return action(
        "Create Ama Boateng’s account",
        "Open Tools → Active Directory Users and Computers. Under Headquarters → Human Resources create aboateng. Add the account to HR-Staff only, keeping default Domain Users.",
        "Open DC-01",
        open(pc),
      );
    if (!runs[hostIds[pc]]?.connected)
      return focus(
        "Cable HR-01",
        "Run Cat6 at HR-01 and connect the PC. Then patch its jack to SW-01.",
        '[data-action="site-trace"][data-value="HR-01"]',
      );
    if (S.segment(sys, pc, net).name !== "staff")
      return action(
        "Patch HR-01 into SW-01",
        "Select the jack labelled HR-01 in the patch panel and an unused SW-01 port, such as 3. Then return to Human resources.",
        "Open rack",
        () => go("rack"),
      );
    return action(
      "Sign in as aboateng",
      "Use the training password you created. Complete any password change, then return to the room.",
      "Open HR-01",
      open(pc),
    );
  }
  /** The written steps for the open assignment or ticket, or null in a free build. */
  function steps() {
    if (!C.active) {
      const id = freeBuild ? drill : "trunk";
      return id ? { title: freeBuild ? "Repair " + tickets[id][0] : "Ticket #1042", rows: LabSteps.list(id) } : null;
    }
    const { sys, dir } = PrempehDesktop.trainingState();
    const [id, title, , room] = task();
    const row = order();
    const done = row ? R.has("lab" + row[0]) : !!sys.deployment[id === "domain" ? "verified" : id];
    return { title, rows: LabSteps.list(id, { sys, dir, net: network(), room, done }) };
  }
  function openSteps() {
    const plan = steps();
    if (!plan) return;
    const win = pop("Steps   ·   " + plan.title, "job-board steps-board");
    win.append(LabSteps.draw(plan.rows));
    win.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
  }
  function progress(rows) {
    const now = rows.findIndex((s) => !s.done);
    return now < 0 ? "All " + rows.length + " steps done" : "Step " + (now + 1) + " of " + rows.length;
  }
  function verify() {
    const { sys, dir } = PrempehDesktop.trainingState();
    const [id] = task();
    const net = network();
    const report = tests(id, sys, dir, net);
    const health =
      id === "domain" && sys.deployment.stage === "online" ? PrempehDesktop.domainHealth(net) : null;
    if (health) report.push(["DC-01 passes the local AD DS and DNS checks", health.ok]);
    if (id !== "domain") report.unshift(["Lab 1 verified in this building", sys.deployment.verified]);
    if (id === "client") report.unshift(["Lab 2 verified in this building", sys.deployment.identity]);
    const success = report.every(([, ok]) => ok);
    const gained = success && R.add(id);
    if (success) PrempehDesktop.completeAssignment(id);
    result = success
      ? gained
        ? "Verified   ·   +100 practice XP"
        : "Verified   ·   XP already awarded"
      : "Some checks failed. Review the report below.";
    updateTraining();
    const win = pop(result, "job-board");
    for (const [text, ok] of report)
      win.append(make("p", (ok ? "✓  " : "✕  ") + text, ok ? "job-ok" : "job-fail"));
    if (health) {
      const details = make("details");
      details.open = !health.ok;
      details.append(make("summary", "Domain diagnostics · dcdiag"));
      for (const check of health.checks) {
        const state = { ok: "Passed", warn: "Warning", bad: "Failed", skip: "Skipped" }[check.state];
        details.append(
          make(
            "p",
            state + " · " + check.name + " — " + check.detail,
            check.state === "bad" ? "job-fail" : "",
          ),
        );
      }
      win.append(details);
    }
    if (success) win.append(nextButton(id, () => win.close()));
  }
  function nextButton(id, close = () => {}) {
    const target = id === "domain" ? "identity" : id === "identity" ? "client" : "IAM05";
    return button(
      target === "IAM05"
        ? "Open the curriculum cases"
        : "Next   ·   " + jobs.find((j) => j[0] === target)[1],
      () => {
        close();
        activate(target);
      },
      "job-main",
    );
  }
  function renderDesk() {
    const { sys, dir } = PrempehDesktop.trainingState();
    const [id, title, role, room, pc] = task();
    const row = order();
    const index = jobs.findIndex((j) => j[0] === id);
    const done = row ? R.has("lab" + row[0]) : !!sys.deployment[id === "domain" ? "verified" : id];
    const step = plan(sys, dir, network());
    const mode = R.mode(),
      stats = R.summary();
    strip.hidden = false;
    const lead = make("div", "", "job-lead");
    lead.append(
      make("small", (row ? id : "LAB 0" + (index + 1)) + "   /   " + role.toUpperCase()),
      make("h2", title),
      make("p", done ? "✓ Verified   ·   " + step.what : step.what),
    );
    if (!done && (mode === "beginner" || reveal)) lead.append(make("p", step.help, "job-hint"));
    const guide = steps().rows;
    lead.querySelector("small").textContent += "   /   " + progress(guide).toUpperCase();
    const controls = make("div", "", "job-controls");
    controls.append(
      button(step.label, step.run, "job-main"),
      button("Show all " + guide.length + " steps", openSteps, "job-steps"),
      button("Work orders", board),
    );
    if (mode === "intermediate")
      controls.append(
        button(reveal ? "Hide hint" : "Hint", () => {
          reveal = !reveal;
          updateTraining();
        }),
      );
    controls.append(
      select(
        "Guidance level",
        [
          ["beginner", "Beginner"],
          ["intermediate", "Intermediate"],
          ["advanced", "Advanced"],
        ],
        mode,
        (value) => {
          R.mode(value);
          reveal = false;
          updateTraining();
        },
      ),
    );
    if (done) controls.append(row ? button("Next work order", nextOrder) : nextButton(id));
    strip.replaceChildren(lead, controls);
    const aside = document.querySelector("aside");
    aside.querySelector("small").textContent =
      stats.rank.toUpperCase() + "   /   " + stats.xp + " PRACTICE XP";
    aside.querySelector("h1").textContent = row
      ? "Work order " + id
      : ["Server room", "Account request", "New starter"][index];
    aside.querySelector("p").textContent = row
      ? rooms[room] +
        "   /   " +
        pc +
        ". Work from the evidence in this training case. Its settings are isolated from the company network."
      : [
          "Install DC-01 and create the prempehtech.local forest. SW-01 and the patch panel are ready. The ADMIN workstation will test DNS and directory access.",
          "Provision aboateng in the Human Resources OU. Give Ama HR-Staff membership without administrator rights.",
          "Start DHCP on DC-01. Cable the HR workstation, check its lease and sign in as Ama.",
        ][index];
    const mission = document.getElementById("job-status") || make("div");
    mission.id = "job-status";
    mission.replaceChildren();
    if (id === "domain") {
      const dc = sys.machines["DC-01"];
      const checks = [
        ["Server mounted", cabinet.units[pc]],
        ["Power on", powerById[pc]],
        ["Ethernet connected", S.segment(sys, pc, network()).name === "staff"],
        ["Static IPv4", C.staticReady(sys)],
        ["Roles installed", sys.deployment.stage !== "workgroup"],
        ["Forest online", dc.joined && dc.services.DNS && dc.services["Active Directory"]],
        ["Deployment verified", done],
      ];
      for (const [label, ok] of checks)
        mission.append(make("div", (ok ? "✓   " : "○   ") + label, ok ? "job-ok" : ""));
    }
    if (
      !row &&
      id !== "domain" &&
      step.run !== verify &&
      sys.deployment.verified &&
      (id !== "client" || sys.deployment.identity)
    )
      mission.append(button("Run checks", verify));
    if (result) mission.append(make("p", result));
    mission.append(
      link("Free build", "?build"),
      link("Practice record", "/simulator/#enterprise-record"),
    );
    aside.querySelector("#status").before(mission);
    document.querySelector(".job-launch")?.remove();
    if (row && page === room) {
      const launch = button("Work order " + id + "   ·   " + pc, openOrder, "job-launch");
      document.querySelector(".scene ~ .bar")?.append(launch);
    }
  }
  function update() {
    if (C.active) {
      if (params.has("order") && order()) R.store(path, selected);
      renderDesk();
      return;
    }
    if (!freeBuild && stage === "closed") R.add("trunk");
    if (page === "plan" || drill || !freeBuild) {
      const prompt = make(
        "span",
        drill || !freeBuild
          ? "Workplace practice   ·   " + R.summary().xp + " XP"
          : "Free build   /   Explore the company at your own pace.",
      );
      strip.className = "job-entry";
      const guide = steps();
      if (guide) {
        const now = guide.rows.find((s) => !s.done);
        const lead = make("div", "", "job-lead");
        lead.append(
          make("small", guide.title.toUpperCase() + "   /   " + progress(guide.rows).toUpperCase()),
          LabSteps.write(make("p"), now ? now.text : "This ticket is finished."),
          button("Show all " + guide.rows.length + " steps", openSteps, "job-steps job-main"),
        );
        strip.replaceChildren(lead);
      } else strip.replaceChildren();
      strip.append(
        prompt,
        link(
          R.has("domain") ? "Continue 3D training →" : "Lab 1   ·   Set up the domain controller →",
          "?build&learn",
        ),
      );
      strip.hidden = false;
    } else strip.hidden = true;
  }
  return { update, shortcut, steps, openSteps };
})();
function updateTraining() {
  Training.update();
}
