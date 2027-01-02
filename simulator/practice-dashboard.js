(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const panel = byId("enterprise-record");
  const message = byId("practiceMessage");
  function display() {
    const { xp, rank, native, exercises, badges, persistent } = window.TrainingRecord.summary();
    panel.classList.toggle("hidden", !xp && location.hash !== "#enterprise-record");
    byId("practiceRank").textContent = rank + " · " + xp + " practice XP";
    byId("practiceCounts").textContent =
      native + "/8 workplace assignments · " + exercises + "/212 curriculum exercises";
    byId("practiceBadges").textContent = badges.join(" · ") || "Set up DC-01 to earn Domain builder.";
    if (!persistent)
      message.textContent = "Browser storage unavailable. Local changes last for this visit only.";
  }
  function showSection(section) {
    // The sticky navigation wraps onto several lines on a phone.
    section.style.scrollMarginTop = document.querySelector(".site-header").offsetHeight + 12 + "px";
    section.scrollIntoView({ behavior: "instant", block: "start" });
  }
  function visit() {
    display();
    if (location.hash === "#enterprise-record") showSection(panel);
  }
  window.addEventListener("hashchange", visit);
  window.addEventListener("pageshow", visit);
  window.addEventListener("storage", display);
  byId("practiceLeaderboard").onclick = () => window.PrempehLeaderboard.open();
  byId("practiceRanked").onclick = () => {
    document.querySelector('.track-tab[data-track="sysadmin"]').click();
    showSection(byId("tracks"));
  };
  const sync = byId("practiceSync");
  sync.onclick = async () => {
    sync.disabled = true;
    message.textContent = "Checking your account…";
    try {
      const cloud = window.PrempehCloud;
      await cloud.ready;
      if (!cloud.isConfigured()) throw new Error("Account service unavailable.");
      if (!cloud.isSignedIn() || cloud.isGuest()) {
        message.textContent = "Sign in, then select Sync practice record again.";
        cloud.openAccount();
        return;
      }
      await cloud.syncPractice();
      message.textContent = "Practice record synced. Sync again on your other devices to update them.";
      display();
    } catch {
      message.textContent = "Couldn’t sync. Check your connection and sign-in, then try again.";
    } finally {
      sync.disabled = false;
    }
  };
  display();
})();
