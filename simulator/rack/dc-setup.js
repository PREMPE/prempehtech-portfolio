"use strict";
// Server Manager before promotion. After the restart, the ordinary desktop takes over.
window.openCommissioning = function ({ root, h, net, state, directory, commit, onClose }) {
  const S = window.PrempehSystems,
    C = window.Commission;
  const host = h("div", { class: "commission" });
  root.replaceChildren(host);
  const title = h("strong", {}, "DC-01");
  const body = h("div", { class: "dc-body" });
  const status = h("p", { role: "alert", class: "dc-error" });
  const actions = h("div", { class: "dc-actions" });
  const page = h("div", { class: "dc-pane" }, body, status, actions);
  const stage = () => state().deployment.stage;
  const button = (label, click, primary = false) =>
    h(
      "button",
      {
        type: "button",
        class: primary ? "dc-next" : "",
        onclick: () => {
          status.textContent = "";
          try {
            click();
          } catch (err) {
            status.textContent = err.message;
            status.scrollIntoView({ block: "nearest" });
          }
        },
      },
      label,
    );
  const heading = (text) => h("h2", { tabIndex: -1 }, text);
  const note = (text) => h("p", {}, text);
  function show(name, content, buttons) {
    title.textContent = name;
    body.replaceChildren(...content);
    actions.replaceChildren(...buttons);
    status.textContent = "";
    page.scrollTop = 0;
    body.querySelector("h2")?.focus({ preventScroll: true });
  }
  function field(label, value = "", type = "text") {
    const input = h("input", {
      type,
      value,
      autocomplete: type === "password" ? "new-password" : "off",
      spellcheck: false,
      autocapitalize: "off",
      maxLength: 128,
    });
    return { input, row: h("label", { class: "dc-field" }, h("span", {}, label), input) };
  }
  function option(label, checked = false) {
    const input = h("input", { type: "checkbox", checked });
    return { input, row: h("label", { class: "dc-check" }, input, label) };
  }
  const ticket = () =>
    h(
      "details",
      { class: "dc-ticket", open: TrainingRecord.mode() === "beginner" },
      h("summary", {}, "Change request  •  SYS-001"),
      note("DC-01   /   " + C.name + "   /   PREMPEHTECH"),
      note(
        "IPv4 " +
          C.adapter.ip +
          "   ·   Mask " +
          C.adapter.mask +
          "   ·   Gateway " +
          C.adapter.gateway +
          "   ·   Preferred DNS " +
          C.adapter.dns,
      ),
      note(
        "Install AD DS and DNS. Create a new forest with a global catalog. Use a fictional restore password for this exercise.",
      ),
    );
  function login() {
    const u = field("User name", ".\\" + S.LOCAL.logon);
    const p = field("Password", "", "password");
    const sign = button(
      "Sign in",
      () => {
        const r = S.signIn(state(), directory(), C.host, u.input.value, p.input.value, "server", net());
        p.input.value = "";
        if (!r.ok) throw Error(r.message);
        if (stage() === "restart") return restart();
        dashboard();
      },
      true,
    );
    p.input.onkeydown = (e) => {
      if (e.key === "Enter") sign.click();
    };
    show(
      "Windows Server   /   Local sign-in",
      [
        heading("Sign in to DC-01"),
        note("WORKGROUP   ·   Local administrator"),
        u.row,
        p.row,
        note("Training account   ·   .\\" + S.LOCAL.logon + "   /   " + S.LOCAL.password),
        note("Use the training password only."),
      ],
      [sign],
    );
    p.input.focus();
  }
  function dashboard() {
    const configured = C.staticReady(state());
    const role = stage() === "roles";
    show(
      "Server Manager   /   Dashboard",
      [
        heading("Welcome to Server Manager"),
        ticket(),
        h(
          "div",
          { class: "dc-summary" },
          h("strong", {}, "Local Server"),
          note(
            "DC-01   ·   WORKGROUP   ·   " +
              (configured ? C.adapter.ip : "Obtain an IP address automatically"),
          ),
          note(
            role ? "AD DS and DNS installed. Configuration required." : "No directory roles installed.",
          ),
        ),
        h(
          "div",
          { class: "dc-start" },
          button("Configure this local server", local),
          button("Add roles and features", roles),
          role && button("Promote this server to a domain controller", forest, true),
        ),
      ],
      [button("Sign out", login)],
    );
  }
  function local() {
    show(
      "Server Manager   /   Local Server",
      [
        heading("Properties for DC-01"),
        ticket(),
        note("Computer name   ·   DC-01"),
        note("Workgroup   ·   WORKGROUP"),
        button(
          "Ethernet   ·   " + (C.staticReady(state()) ? C.adapter.ip : "IPv4 address assigned by DHCP"),
          ethernet,
        ),
      ],
      [button("Dashboard", dashboard)],
    );
  }
  function ethernet() {
    const fields = [
      ["ip", "IP address"],
      ["mask", "Subnet mask"],
      ["gateway", "Default gateway"],
      ["dns", "Preferred DNS server"],
    ].map(([id, label]) => ({ id, ...field(label, state().machines[C.host].nic[id]) }));
    show(
      "Ethernet Properties",
      [
        heading("Internet Protocol Version 4 (TCP/IPv4)"),
        ticket(),
        note("Use the following IP address and DNS server addresses."),
        ...fields.map((f) => f.row),
      ],
      [
        button("Cancel", local),
        button(
          "OK",
          () => {
            const settings = Object.fromEntries(fields.map((f) => [f.id, f.input.value.trim()]));
            commit(C.configure(state(), settings, net()));
            dashboard();
          },
          true,
        ),
      ],
    );
  }
  function roles() {
    if (!C.staticReady(state()))
      throw Error("Set the static IPv4 address under Local Server → Ethernet first.");
    if (stage() === "roles") return dashboard();
    const ad = option("Active Directory Domain Services");
    const dns = option("DNS Server");
    const management = option("Include management tools", true);
    function pick() {
      show(
        "Add Roles and Features Wizard",
        [
          heading("Select server roles"),
          note("Role-based installation   /   DC-01   /   " + C.adapter.ip),
          ad.row,
          dns.row,
          management.row,
        ],
        [
          button("Cancel", dashboard),
          button(
            "Next",
            () => {
              if (!ad.input.checked || !dns.input.checked || !management.input.checked)
                throw Error("The change requires AD DS, DNS Server and management tools.");
              show(
                "Add Roles and Features Wizard",
                [
                  heading("Confirm installation selections"),
                  note("Destination server   ·   DC-01"),
                  note(
                    "Active Directory Domain Services, DNS Server, Group Policy Management and administration tools.",
                  ),
                ],
                [
                  button("Previous", pick),
                  button(
                    "Install",
                    () => {
                      commit(
                        C.advance(
                          state(),
                          "roles",
                          { ad: ad.input.checked, dns: dns.input.checked },
                          net(),
                        ),
                      );
                      dashboard();
                    },
                    true,
                  ),
                ],
              );
            },
            true,
          ),
        ],
      );
    }
    pick();
  }
  function forest() {
    const kind = h(
      "select",
      { "aria-label": "Deployment operation" },
      new Option("Add a domain controller to an existing domain", "existing"),
      new Option("Add a new domain to an existing forest", "child"),
      new Option("Add a new forest", "new"),
    );
    const domain = field("Root domain name"),
      netbios = field("NetBIOS domain name");
    const dns = option("Domain Name System (DNS) server", true),
      gc = option("Global Catalog (GC)", true);
    const a = field("DSRM password", "", "password"),
      b = field("Confirm DSRM password", "", "password");
    const wizard = "Active Directory Domain Services Configuration Wizard";
    function deployment() {
      show(
        wizard,
        [heading("Deployment Configuration"), ticket(), kind, domain.row],
        [
          button("Cancel", dashboard),
          button(
            "Next",
            () => {
              if (kind.value !== "new" || domain.input.value.trim().toLowerCase() !== C.name)
                throw Error("Choose Add a new forest and enter the root domain from SYS-001.");
              options();
            },
            true,
          ),
        ],
      );
    }
    function options() {
      show(
        wizard,
        [
          heading("Domain Controller Options"),
          ticket(),
          dns.row,
          gc.row,
          netbios.row,
          note(
            "Directory Services Restore Mode (DSRM)   ·   Use a fictional password with at least 8 characters and three character types. It is discarded after checking.",
          ),
          a.row,
          b.row,
        ],
        [
          button("Previous", deployment),
          button(
            "Next",
            () => {
              const args = {
                forest: kind.value,
                domain: domain.input.value,
                dns: dns.input.checked,
                gc: gc.input.checked,
                netbios: netbios.input.value,
                recovery: a.input.value,
                confirm: b.input.value,
              };
              const next = C.advance(state(), "promote", args, net());
              a.input.value = b.input.value = "";
              show(
                wizard,
                [
                  heading("Prerequisites Check"),
                  note("✓ Static IPv4, roles, DNS and forest settings passed."),
                  note("New forest   ·   " + C.name + "   /   PREMPEHTECH"),
                  note(
                    "DC-01 will host the global catalog and the DNS zone. The first restart activates the directory and joins the prepared ADMIN workstation.",
                  ),
                ],
                [
                  button("Previous", options),
                  button(
                    "Install",
                    () => {
                      if (!C.ready(state(), net()))
                        throw Error("Restore the network connection before promoting DC-01.");
                      commit(next);
                      restart();
                    },
                    true,
                  ),
                ],
              );
            },
            true,
          ),
        ],
      );
    }
    deployment();
  }
  function restart() {
    show(
      "Server Manager   /   Configuration required",
      [
        heading("Restart required"),
        note(
          "Promotion is staged. Restart DC-01, then sign in with the training domain administrator account.",
        ),
      ],
      [
        button(
          "Restart now",
          () => {
            commit(C.advance(state(), "reboot", {}, net()));
            show(
              "Windows Server",
              [
                heading("Restarting DC-01…"),
                note("Starting directory services and registering DNS records."),
              ],
              [],
            );
            setTimeout(() => {
              if (host.isConnected) onClose();
            }, 1100);
          },
          true,
        ),
      ],
    );
  }
  host.append(h("div", { class: "dc-title" }, title, h("span", {}, "DC-01")), page);
  login();
};
