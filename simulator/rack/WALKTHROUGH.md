# Simulated machines: walkthrough and notes

Everything runs in the browser. Accounts, addresses and servers are made up, and nothing connects to a real system.
State is saved under `prempeh.enterprise.directory.v1` and `prempeh.enterprise.systems.v1`. `PrempehDesktop.reset()` starts again.

## Steps for learners

`steps.js` holds the written steps for Labs 1 to 3, ticket #1042 and the four repairs. Each step names the exact button, and the page ticks it off from the state of the building. **Show all steps** opens the list, and a **Steps** button stays above every computer. Curriculum exercises build their steps from their own fields. In the building, only Beginner guidance offers those answers. If a button's label changes, change it in `steps.js` too; `tests/test_lab_steps.py` follows the tickets on a phone.

## Starting the 3D course

Open [3D Enterprise](./?build&learn). A new training building has an access switch, two cable runs, a management workstation and an empty server cabinet. The floor plan leads to room photos and **Explore in 3D**. Both views use the same equipment state. Use fictional training passwords throughout.

1. Enter the server room. Mount DC-01 in any free two-unit bay, connect a power supply, start it and connect NIC 1. Open DC-01 with the local training account. Under **Configure this local server → Ethernet**, use the static IPv4 plan in SYS-001. Install AD DS, DNS and management tools, add a new forest, complete prerequisites and restart. The restore password is discarded after validation.
2. Sign in as the domain administrator. Inspect the AD DS and DNS pages. Return to the room and run the checks. The prepared ADMIN workstation automatically joins during the restart and tests the new domain. Disconnecting its cable should make verification fail.
3. Follow the next assignment in Active Directory Users and Computers. Create Ama Boateng under Human Resources, then open **Properties → Member Of → Add** and choose HR-Staff. Return to the room and run the checks.
4. Start DHCP from **Tools → Services** on DC-01. The scope and reservation already exist. Run a cable to HR-01, connect the PC, patch its jack to a free staff port and sign in as aboateng. Verify the lease and access.

**Work orders** also opens four repair tickets, the original trunk exercise and the curriculum. The 212 curriculum cases run with their own evidence and settings inside the assigned room. They share exercise records with the standalone catalog. Their changes do not affect the building.

Training uses separate browser storage under `prempeh.training.`. Restart clears this training building and assignment selection. Free build, repair tickets, curriculum worksheets and earned badges are kept. Personal practice XP is awarded once per assignment. On the simulator practice panel, a signed-in learner can choose to merge only completion flags with account metadata. Each device keeps its own building and passwords. This record is excluded from monthly scoring.

### DNS and DHCP in the new domain

A new training building starts with an empty DNS zone. The restart adds the records for the domain and DC-01. Each joined computer then adds its own record the first time it can reach the domain: ADMIN straight away, HR-01 when it gets its address, and FS-01 or VMH-01 after they are mounted and started. Linux machines, printers and guest devices don't register. Add their records by hand in DNS Manager, with New Host and New Alias. A record that is deleted stays deleted until `ipconfig /registerdns` runs on that computer.

DHCP is off on purpose until Lab 3. Server Manager, Services, the DHCP console and Monitoring all say so. After the first start it is an ordinary service, and stopping it shows as a fault.

Free build, the repair tickets and training buildings saved before this change keep the records they have.

## Script order

`engine.js`, `cli.js`, `directory.js`, `linux.js`, `gateway.js`, `systems.js`, `winshell.js`, `connection.js`, `printing.js`, `events.js`, `everyday-apps.js`, `apps.js`, `gateway-apps.js`, `wireless.js`, `power.js`, `facility-apps.js`, `desktop.js`, `building.js`, `wiring.js`, `cabinet.js`, `edge.js`, `facilities.js`, `campus.js`, `print-room.js`, `hall.js`, `finishes.js`, `desks.js`, `rack-models.js`, `interiors.js`, `walk.js`, `company.js`, all with `defer`.
`desktop.js` loads `desktop.css` into its own shadow root. Do not link that file from the page.

## Opening a machine

`PrempehDesktop.open({root, device: {id, role, room}, network, power, tasks, onClose})`

- `network()` returns the rack snapshot. It is only read. Add `machines: {ID: false}` for each machine that is off.
- `tasks` is `[{label, run}]`. Each one appears as a shortcut and in the Start menu. The screen closes before `run()` is called, so `run()` should close the dialog too.
- `onClose()` is called when the player steps away.

## Training accounts

| Account | Password | Use |
| --- | --- | --- |
| Administrator | Training-Lab1 | Servers and management tools |
| mokafor | Welcome-Lab1 | HR, member of HR-Staff |
| dreyes | Welcome-Lab2 | HR, not in HR-Staff at first |
| pnair | Welcome-Lab3 | IT |
| .\localadmin | Training-Local1 | Any workstation, without the domain |

KIOSK and TECH-02 are guest devices outside the domain, so only the local account works there.

## Walkthrough

1. **Accounts.** On DC-01, sign in as Administrator. Server Manager, Tools, Active Directory Users and Computers. Create a user in Headquarters, Human Resources.
2. **First sign-in.** On HR-03, sign in as that user and choose a new password. Disable the account on DC-01 and try again.
3. **Permissions.** On HR-03, sign in as dreyes, open File Explorer and go to `\\FS-01\HR`. Access is denied. Add Daniel Reyes to HR-Staff on DC-01, sign out and in on HR-03, and open it again.
4. **Effective access.** On FS-01, open File Explorer, select Human Resources, then Properties, Effective access. Change the share permission to Read and compare.
5. **DNS.** On DC-01, open Services and stop DNS. On HR-03, `ping fs-01` fails and `ping 10.20.10.6` works. Start DNS again.
6. **DHCP.** Stop DHCP on DC-01. On HR-03, run `ipconfig /release` and `ipconfig /renew`, and look at the address. Start DHCP and renew.
7. **The rack.** Unplug HR-01 or put its port in another VLAN. Network Connections on HR-01 changes within a second.
8. **Linux.** On ADMIN, open Hyper-V Manager, take a checkpoint of LNX-01 and connect to it. Edit `/etc/nginx/sites-enabled/default` with `sudo nano`, remove a semicolon, and restart nginx. Read the log, fix it, or apply the checkpoint. Check `http://intranet` in the web browser.
9. **Storage and backup.** On ADMIN, back up the FS-01 files. On FS-01, open Disk Management and fail one disk: the files still open. Fail the second: they are gone. Replace both disks, create the mirror, and restore from ADMIN.
10. **Cloud.** On ADMIN, open Cloud portal and connect a network. A range that overlaps 10.20.0.0/16 is refused. Create a virtual machine and ping it from HR-03 before and after allowing office traffic. Run the identity sync.
11. **Monitoring.** On NOC-01, sign in as Administrator and open Monitoring. Start a practice fault, find the cause and fix it.

12. **Firewall rules.** On ADMIN, open FW-01 Firewall. Test a connection from HR-03 to 203.0.113.10 and read each check. Add a rule that denies Secure web from Staff to Outside. It changes nothing at the bottom of the list. Move it to the top and test again.
13. **Traffic log.** On KIOSK, ping 10.20.10.5. In the log on FW-01, find the rule that dropped it.
14. **Routes.** In R-01 Router, delete the route to 10.20.20.0/24. Staff still reach the internet and guests do not, because replies have no way back. Put it back with next hop 10.20.0.2.
15. **Address translation.** Turn it off on R-01, test from HR-03, then turn it on again.

## Router and firewall

`gateway.js` holds the rules, routes, interfaces, address translation and log. `gateway-apps.js` draws the two tools on ADMIN, IT-MGR, NOC-01 and NOC-02. Settings are saved with the other systems, so guided practice and free build share them.

`network().edge` is read and never changed: `{gateway, transit, fibre, online, staff, guest}`. Without it, every lead counts as connected. It may also carry `power: {router, firewall}`. `staff` or `guest` set to false while all three links are up is treated as a block at the rack panel, after the rules.

`PrempehSystems.zoneOnline(sys, 'staff' or 'guest', network())` returns `{ok, code, message, hops, steps}` for an ordinary computer opening a secure web page. `steps` lists each check on FW-01 and R-01.

| Device | Interface | Address | Link |
| --- | --- | --- | --- |
| FW-01 | Inside.10 (Staff) | 10.20.10.1/24 | `gateway` |
| FW-01 | Inside.20 (Guest) | 10.20.20.1/24 | `gateway` |
| FW-01 | Outside | 10.20.0.2/30 | `transit` |
| R-01 | LAN | 10.20.0.1/30 | `transit` |
| R-01 | WAN | 192.0.2.2/30 | `fibre` |

Limits: IPv4 only, no dynamic routing, no inbound port forwarding, and the tools work over the console cable, so the devices can be managed even when a rule or a lead is wrong. The log holds the last 100 connections made by ping, tracert, curl, ssh, the web browser and the connection test. DNS lookups follow the rules but are not logged.

## Wi-Fi and battery backup tools

`wireless.js` and `power.js` hold the logic, and `facility-apps.js` draws **Wireless** and **UPS Monitor** on ADMIN, IT-MGR, NOC-01 and NOC-02. Their checks also appear in Monitoring. Wi-Fi settings are saved with the other systems. The building owns the access points' locations, the battery and its history, and passes them in through `network()`:

| Reading | Contents |
| --- | --- |
| `wireless` | `{locations: {'AP-01': 'lobby'}}`, using the room keys in `building.js`. Without it, both access points count as mounted, powered and on a trunk port. |
| `ups` | `{installed, mains, wh, capacity, base, loads: {'DC-01': 120}, log}`. Without it, UPS Monitor says that no battery backup is reported. |

`PrempehPower.status(ups, machines)` turns readings into load, source and minutes left. `PrempehPower.record(log, before, after, minute)` compares two of those and returns the history with anything new added. `minute` is the simulation's own clock. Pass a saved log through `PrempehPower.cleanLog()` when it is loaded.

1. **A tagged network.** With AP-01 on an access port, the HR tablet is online and the visitor's phone is not. In Wireless, Devices, check the phone's connection. On SW-01, create VLAN 20 and make the access point's port a trunk that allows VLANs 1 and 20. Check again.
2. **Roaming.** Move the HR tablet to Network operations. It changes to AP-02, or loses the signal if only AP-01 is mounted.
3. **Channels.** Put AP-01's 2.4 GHz radio on channel 4 and scan Reception. Use Compare channels to find a better one.
4. **Staff accounts.** Disable mokafor in Active Directory. The tablet can no longer join the staff network, and the visitor's phone still can.
5. **Power cut.** Install the UPS, start a server, cut utility power and advance the time. Compare the load and run time, then read the event history and the outage summary.

Finance and Sales are one floor up, above the IT manager and Network operations, so signal reaches them weakly through the floor. Ottawa hears nothing from headquarters and needs its own access point.

Limits: signal comes from distance, walls, floors, power and three fixed neighbouring networks. Channels are 20 MHz wide, and there is no weather radar, roaming delay or interference from other equipment. The practice devices are not computers you can sign in to, and their addresses are not listed as DHCP leases.

## Fixing a connection from the desktop

`connection.js` adds two tools. It needs only its script tag, and nothing new in `network()`.

- **Connection Troubleshooter**, on every Windows machine, checks the adapter, link, address, gateway, DNS, remembered names, company sign-in and internet, and stops at the first problem. It can renew the address or clear remembered names. An administrator can also turn the adapter on or go back to automatic settings. It says only what the computer can see, so it never names the port, VLAN or riser at fault.
- **Help Desk**, on ADMIN, IT-MGR and the Network operations computers, lists the reports people send from the troubleshooter. A report shows whether neighbouring computers are affected too, and whether the computer works now.

Network Connections can release and renew the address, and shows when the lease was obtained. A port with a link that leads nowhere, for example in the wrong VLAN, now shows a link and a 169.254 address. Before, it looked unplugged.

1. Open the Finance repair ticket. On FIN-01, run the troubleshooter and report the problem.
2. On ADMIN, open the report in Help Desk. SALES-01 has no link either, so look for something they share.
3. Repair it, then check that the report shows **Working now** and close it.

## Printers

`printing.js` adds **Printers** on every Windows machine except DC-01, and **Print Management** on FS-01, ADMIN and IT-MGR. Notepad can print. FS-01 is the print server, and every Windows computer has a Print Spooler service of its own. PRN-01 (10.20.10.31, mono) starts with a shared queue, HR-Laser. PRN-02 (10.20.10.32, color) has no queue yet.

The printers are machines without a desktop, so `machines` and `hosts` in `network()` work for them as for a PC. The building may also pass `printers`:

```js
printers: {'PRN-01': {room: 'hr', jam: false, paper: {sheets: 250, at: 0}, toner: {pages: 1500, at: 0}}}
```

`at` is the printer's page counter when the tray was filled or the cartridge changed. Anything left out counts as fine and never runs out. `PrempehDesktop.printer(id, network())` returns `{pages, state, message, waiting}`, where `state` is `ready`, `printing`, `offline`, `jam`, `paper` or `toner`. Calling it also lets waiting documents print while no screen is open. A page takes 1.5 seconds.

1. **Setup.** On ADMIN, open Print Management. Under Drivers, add Office Color PS. Under Printers, make a printer named Front-Color with port `prn-02` and that driver. Use Check port, then print a test page.
2. **Adding it.** On HR-03, sign in as mokafor, open Printers and add Front-Color. Print a file from Notepad and look under Finished documents.
3. **Wrong driver.** Change the driver to Office Mono PCL6 and print again. The document prints, but nobody can read it.
4. **Permissions.** In Permissions for HR-Laser, remove Everyone and allow HR-Staff to print. Sign in on HR-03 as dreyes, who cannot add it until a member of HR-Staff.
5. **A stuck document.** Start practice faults in Monitoring until the HR printer is blocked. Stop the spooler on FS-01, delete only the damaged file from the spool folder, and start it again. In Command Prompt that is `net stop spooler`, `del C:\Windows\System32\spool\PRINTERS\00001.SPL` and `net start spooler`.

Limits: people connect through FS-01, not straight to a printer's address. There are no printer pools, paper sizes or print previews, and only practice faults make a damaged document.

## Event logs

`events.js` adds **Event Viewer** on every Windows machine, and `wevtutil` in Command Prompt. It needs only its script tag, after `printing.js` and before `apps.js`. Nothing new is needed in `network()`.

The lab compares each machine with how it looked a moment ago and logs what changed. Practice faults, a change made in a tool, a command, a pulled lead and a power cut all leave events the same way. A machine without power logs nothing until it starts again.

| Log | Events |
| --- | --- |
| System | 6005 start, 7036 service started or stopped, 27 and 32 link, 1001 no DHCP answer, 1014 DNS timeout, 1129 and 1500 domain, 104 log cleared |
| Security (administrators only) | 4624 and 4625 sign-ins, 4740 and 4767 lockout, 1102 log cleared |
| NetworkProfile | 10000 and 10001 connected and disconnected |
| DNS Server, on DC-01 | 2 and 3 started and stopped |
| PrintService, on FS-01 | 300, 301, 303, 304, 306 queues, 307 printed, 310 deleted, 316 driver, 372 failed, and the lab's own event 1 when documents wait on a printer that does not answer |

**Administrative Events** gathers the critical, error and warning events. Filters combine time, level, source, event IDs and keywords. Event IDs accept lists, ranges and exclusions, such as `1000-1999, -1014`.

1. **Follow a fault.** Stop DNS on DC-01. On HR-03, open Event Viewer and read events 1014 and 1129. On ADMIN, choose Connect to Another Computer, pick DC-01 and find event 7036 from the same minute.
2. **A quiet cause.** Stop the Print Spooler on FS-01. Administrative Events stays empty, because a service stopped by hand is only Information. Filter System by 7036.
3. **Changed settings.** Change the port or the permissions of HR-Laser and look for event 306 on FS-01.
4. **Command line.** On FS-01, run `wevtutil qe System /c:5 /rd:true`, then `wevtutil qe System /q:"*[System[(EventID=7036)]]"`.

Changes to power and cabling are noticed the next time a screen opens. To log them when they happen, the building may call `PrempehDesktop.observe(network())` after each change. It is quick when nothing changed.

Limits: each log keeps its newest 50 events. Guided practice and free build share the logs but not the wiring, so switching between them logs links going down or up. Wrong DNS records, firewall rules, disks and Linux faults leave no Windows event here. Use the firewall's traffic log, Disk Management and the logs on LNX-01.

## Domain controller health

After DC-01 becomes a domain controller, three places show whether the domain works. All three use the same checks, and checking never changes the lab.

- **Server Manager**, AD DS and DNS pages: the domain, its services, the zone, and **Check domain health**. The result stays on screen until the next check, and says when something has changed since.
- **Active Directory Users and Computers**, Domain Controllers: the computer account for DC-01. **Show DC-01** on the AD DS page opens it.
- **Command Prompt** on DC-01: `dcdiag`, `dcdiag /test:dns`, `dcdiag /test:<name>` and `dcdiag /q`, which prints only problems. `nslookup prempehtech.local` shows the domain's address.

The building may call `PrempehDesktop.domainHealth(network())`. It returns `{ok, checks}`, where each check is `{id, area, name, state, detail}`. `area` is `ad` or `dns`, and `state` is `ok`, `warn`, `bad` or `skip`. `ok` is false when any check is `bad`. A missing internet connection is only a `warn`, so a domain can be healthy before the ISP link exists.

1. On DC-01, open Server Manager, AD DS, and choose **Check domain health**. All four checks pass.
2. Stop DNS in Services and check again. Run `dcdiag`: it stops after Connectivity, because the server cannot be found by name.
3. Start DNS. In DNS Manager, point the record for the domain itself at 10.20.10.66. Connectivity passes and Advertising fails. Put 10.20.10.5 back.

Limits: the checks assume DC-01 is already a domain controller, so the building decides when to show them. There is one domain controller, so replication is not tested, and the zone has no service (SRV) records.

## The computer itself

A computer opened on the page fills the window. `desktop.js` marks the page's `dialog` with `at-computer`, and `company.css` styles it. It uses the same pictures and backgrounds as the Enterprise Desktop, from `assets/desktop-icons` and `assets/wallpapers`.

- **Start** lists every program by name, with search and tiles. The magnifying glass on the taskbar opens the same search.
- The network symbol on the taskbar shows the real state of that machine's cable and address. The clock opens a calendar, and the far right edge shows the desktop.
- Drag a window to the top or a side to fit it there, or press Alt and an arrow key. Drag a corner to resize it.
- `everyday-apps.js` adds **Notepad**, **Calculator**, **Task Manager**, **System Information** and **Settings** (backgrounds). It must load before `apps.js`.
- Notes and backgrounds are kept per person and machine in `prempeh.enterprise.personal.v1`, or `prempeh.training.personal.v1` during training. **Restart** clears the training copy.

## Known gaps

- PowerShell, roles and features, and Group Policy beyond the password and lockout rules are not included.
- One domain controller, one file server and one site. No replication or failover.
- DHCP leases do not expire by themselves, and DNS answers stay cached until `ipconfig /flushdns`.
- VLANs 1 and 10 lead to the staff network and VLAN 20 to the guest network. A PC in any other VLAN has a link but gets no address.
- Files hold plain text. Linux has a fixed set of commands, listed by `help`.
- VMH-01 is managed from ADMIN, IT-MGR or its own console in the server room.
- Practice faults and their checks run in the browser, so they are for learning only. Do not use them for ranked play or prizes.

## Build from scratch

Select **Build from scratch** on the headquarters map, or open `/simulator/rack/?build`. The guided ticket and free build have independent wiring, switch settings and power states. Computer accounts and services are shared. Restart resets the current physical workspace only.

1. In Human resources, run Cat6 for HR-01, then connect the PC to its wall outlet. Note its PP number.
2. In the server room, select **Servers**, choose DC-01 and mount it in two adjacent empty units. Connect PSU A and PSU B, start the server and use **Open DC-01** for its console. Run Cat6 for DC-01 and connect its NIC. Open the bench rack, mount SW-01, connect it to the PDU with Supply, then power it on.
3. Select the DC-01 panel jack and an empty switch port. Repeat for HR-01. The panel uses fixed room labels. Each jack becomes available after installing its run.
4. Drag a connected switch plug to another free port, or select the two sockets in order. The opposite end stays fixed. An occupied destination preserves the existing cable.
5. Verify both links. Unplug HR-01 at its desk and try an uncached domain sign-in. Reconnect, reopen the computer and try again. Previously cached sign-ins may still work offline.
6. Add SW-02 and an uplink. Use the console to configure VLANs. Network operations shows physical link status. An active link alone does not prove VLAN reachability.

The current site has two mountable switches, a dedicated uplink at SW-01 and eleven workstation locations and three mountable servers. Cable runs model connectivity, not path length or conduit geometry.

## Simulate a power failure

Mount FS-01 on a free pair of units and connect only PSU A. Leave DC-01 on both feeds. Start both machines and trip PDU A. DC-01 should stay online while FS-01 loses power. Restore PDU A, restart FS-01 and verify its link. The two PDUs serve the server cabinet only.

Before relocating a server, shut it down, unplug both power cords and disconnect its NIC. The patch panel run remains in place. Existing saved builds from before this cabinet update start with all three servers mounted and both power cords connected.

## Connect the office to the ISP

In **Build from scratch**, open **Server room → Edge**. Start with SW-01 mounted and powered. The dedicated uplink leaves all 24 front ports available.

1. Mount R-01 and FW-01, connect power to each and start them.
2. Select Fibre, then ISP fibre and WAN. Select Cat6, then LAN and Outside. Connect Inside to Uplink with another Cat6 lead.
3. Check all three links in Network operations. On a connected workstation with an address and gateway, compare a ping to the simulated external host 203.0.113.10 with one to a local peer.
4. Block guest internet at FW-01. Verify staff still have access. Restore guest access, simulate an ISP outage and compare the two pings again. Local connectivity should survive.
5. Restore the ISP. Disconnect the Inside lead and test the local gateway. Reconnect the lead to recover.

The rack panel has an outbound switch for each network. Rules, routes and the traffic log are in FW-01 Firewall and R-01 Router on ADMIN. Nothing has real network access.

## Inventory, wireless and power drills

In **Build from scratch**, the floor plan lists the current equipment locations and stock. Select a mounted item to visit its room. Choose a machine or AP in **Trace a network path** to inspect the first missing link, switch ports, VLAN and outbound path. The same trace is available in Network operations.

1. In Reception, mount AP-01, run its cable and connect the AP. In the server room, patch the corresponding PP jack to a powered SW-01 access port. The lab assumes PoE on enabled access ports.
2. Return to Reception and join the test client. Disconnect the AP to lose signal. Reconnect to restore it. Two APs are available, one per room. To relocate one, unplug the patch lead, disconnect the AP, remove the run and return it to stock.
3. In the server room, install the UPS, start a server and cut utility power. Advance the simulation five minutes per click. The 300 Wh battery supports the server cabinet only. Load is 10 W plus 120 W for DC-01, 180 W for FS-01 and 240 W for VMH-01 when running. Restoring mains recharges at 120 W of simulated input. Restart servers manually after depletion.

The test client in the room checks its AP’s wired uplink only. Signal, roaming and authentication are in the Wireless tool. Desktop Wi-Fi adapters are outside this model.

## Second floor and Ottawa

Open `/simulator/rack/?build`. The six ground-floor rooms share a corridor. The cards below the plan open Finance, Sales & support and the Ottawa branch. Choose a workstation to open its desktop.

Unplug the desk lead before dragging a workstation marker or choosing **Move** and tapping the photo. The room photos stay fixed. Positions affect estimated cable length. At the wall outlet choose a tray or perimeter route before running Cat6. This exercise treats permanent links longer than 90 metres as failed certification and blocks service on them. **Trace** shows the route to the server room. A dashed line means the run is still planned.

The floor 02 riser serves both upstairs departments. Ottawa uses a simulated private Ethernet circuit with a powered handoff at each end and a local Cat6 run. The Toronto panel presents the remote connection to the core switch. This model has no independent Ottawa router.

### Repair practice

Each ticket has its own saved physical layout. **Restart** resets the current layout. Machine and directory settings remain shared. Tickets test the path to SW-01, so a working internet connection is optional.

- **Ottawa** — Check both carrier handoffs and the fibre in Building services.
- **Finance** — Compare Sales and Finance traces, inspect the riser in the server room and verify both upstairs connections.
- **Sales** — Check the length, remove the rack patch lead, unplug the PC and remove the run. Choose the shorter path, run Cat6, plug the PC back in and repatch the panel to SW-01.
- **HR** — Follow the trace from the desk to the patch panel and restore the disconnected lead.

Use **Floor plan** and **Return to my build** to resume your own wiring.

## Walk inside a room

In free build, choose a room on the map and select **Explore in 3D**. WebGL is required for this optional view. It loads a local copy of Three.js r160 under the MIT license in `vendor/three-LICENSE.txt`. Nine spaces share a training layout across two Toronto floors and the Ottawa branch. The room gallery shows rendered views on devices without WebGL. Walk through the rear doorway or use **Corridor** to reach the hall. Walk to a numbered door and enter the room. The lift at the end connects the two Toronto floors. Ottawa remains a separate site reached from the map.

- Walk with WASD or the on-screen buttons. Drag to look around. Arrow keys also move and turn.
- Select a monitor to open the computer, or select a rack to reach its detailed controls.
- Select **Run Cat6** to install a run. Before connecting the lead, choose **Route lead** and select a floor point. The lab blocks service above its simulated 10 m desk lead allowance. Unplug and straighten the lead to remove that bend.
- To move a desk, unplug its lead first. For a printer, also turn off its power. Choose **Move desk** and select clear floor space. Positions and wiring are shared with the photo view. Use **Room photo** to return.

## Physical printers

Choose **Place PRN-01** or **Place PRN-02** under Network printers in any free build room. Turn it on, install the cable run, connect it and patch its jack to a switch. The network and print server still need to be configured. Open the printer panel to check stock, load paper, replace toner or clear a jam. **Check status** updates the counter and pending print progress.

To move a printer between rooms, switch it off, disconnect both ends and remove the run. Store the printer and place it in the destination room. The printer keeps its supplies and panel number.

### Operating hardware in 3D

In the server room, select a vented empty bay in the server cabinet. Choose a server to mount across two units. Select its faceplate to connect PSU A or B and start it. The switch rack uses single bays. Attach the PDU before powering a switch. Use **Open switch rack** for individual patch ports and the console. The front indicators reflect simulated power and patch state. Power and network changes feed Event Viewer even when a desktop is closed.

Room positions, trays and cable lengths are training approximations. The office panorama and materials are credited in `materials/README.md`.

## Enterprise IT curriculum

Open [Lab curriculum](./curriculum/) to follow the published roadmap or filter the catalog by track, progress or keyword. Open a lab by its reference, for example [HOST01](./curriculum/#HOST01). Review the ticket, evidence and network diagram. Apply your settings, review any failed checks, then verify the simulated result. Reference pages link to the original PDF.

These exercises use local practice scenarios with synthetic inputs and expected results. The 3D free build has its own device names, addressing and wiring. Exercises do not provision virtual machines, access cloud subscriptions or affect competition scores. Drafts, verified results and notes stay under `prempeh.build-order.v1` in this browser. **Export record** downloads a readable copy. Use training data only.

The [room gallery](./gallery/) includes the floor plan, equipment close-ups and views captured in the simulator. In a fresh build, install equipment before expecting to see populated racks.
