(() => {
  "use strict";

  const config = window.PREMPEHTECH_CLOUD_CONFIG || {};
  const STORAGE_KEY = "prempehtech-simulator-progress-v1";
  let client = null;
  let user = null;
  let authMode = "signin";

  const $ = (id) => document.getElementById(id);

  function configured() {
    return Boolean(
      config.enabled &&
      config.url &&
      config.anonKey &&
      window.supabase &&
      typeof window.supabase.createClient === "function"
    );
  }

  function localProgress() {
    try { return normalizeProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")); }
    catch (_) { return normalizeProgress(null); }
  }

  const normalizeProgress = value => window.PrempehSecurity.progress(value);

  function mergeProgress(local, remote) {
    const a = normalizeProgress(local);
    const b = normalizeProgress(remote);
    return {
      completed: { ...a.completed, ...b.completed },
      completedLevels: { ...a.completedLevels, ...b.completedLevels },
      xp: Math.max(a.xp, b.xp)
    };
  }

  function emitProgress(value) {
    window.dispatchEvent(new CustomEvent("prempeh-cloud-progress", {
      detail: normalizeProgress(value)
    }));
  }

  function setSaveStatus(text) {
    const el = $("saveStatus");
    if (el) el.textContent = text;
  }

  function setMessage(id, text, type) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.className = "account-message" + (type ? " " + type : "");
  }

  function renderAuth() {
    if (!configured()) return;
    const accountBtn = $("accountBtn");
    if (accountBtn) {
      accountBtn.classList.remove("hidden");
      accountBtn.textContent = user?.is_anonymous ? "Guest player" : user ? "Account / Synced" : "Sign In / Save";
    }
    $("signedOutView")?.classList.toggle("hidden", Boolean(user));
    $("signedInView")?.classList.toggle("hidden", !user);
    if (user) {
      $("signedInEmail").textContent = user.email || "Guest player — keep this browser data to retain your identity";
      setSaveStatus("Cloud synced");
    } else {
      setSaveStatus("This device");
    }
  }

  async function saveProgress(progress) {
    if (!client || !user) return;
    setSaveStatus("Syncing…");
    const payload = normalizeProgress(progress);
    const { error } = await client
      .from("simulator_progress")
      .upsert({
        user_id: user.id,
        progress: payload,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
    if (error) {
      setSaveStatus("Saved locally");
      throw error;
    }
    setSaveStatus("Cloud synced");
  }

  async function syncFromCloud() {
    if (!client || !user) return;
    setSaveStatus("Syncing…");
    const requestedUserId = user.id;
    const { data, error } = await client
      .from("simulator_progress")
      .select("progress")
      .eq("user_id", requestedUserId)
      .maybeSingle();

    if (error) {
      setSaveStatus("Saved locally");
      throw error;
    }

    if (!user || user.id !== requestedUserId) return;
    const merged = mergeProgress(localProgress(), data ? data.progress : {});
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    emitProgress(merged);
    await saveProgress(merged);
    return merged;
  }

  let guestSession = null;
  async function ensurePlayer() {
    await window.PrempehCloud.ready;
    if (user) return user;
    if (!client) throw new Error('Player service unavailable');
    if (!guestSession) {
      guestSession = (async () => {
        const {data,error} = await client.auth.signInAnonymously();
        if (error) throw error;
        if (!data?.user || !data?.session) throw new Error('Guest session unavailable');
        user = data.user;
        renderAuth();
        return user;
      })().finally(() => { guestSession = null; });
    }
    return guestSession;
  }

  async function signIn(email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    syncFromCloud().catch(() => setSaveStatus("Sync pending"));
    renderAuth();
    return user;
  }

  async function signUp(email, password) {
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: "https://prempehtech.ca/simulator/" }
    });
    if (error) throw error;
    user = data.session ? data.user : null;
    if (data.session && user) syncFromCloud().catch(() => setSaveStatus("Sync pending"));
    renderAuth();
    return { user: data.user, session: data.session };
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
    user = null;
    renderAuth();
  }

  function openDialog() {
    $("accountOverlay")?.classList.remove("hidden");
    setMessage("accountMessage", "");
    setMessage("syncMessage", "");
    setTimeout(() => $("accountEmail")?.focus(), 0);
  }

  function closeDialog() {
    $("accountOverlay")?.classList.add("hidden");
    window.dispatchEvent(new Event("prempeh-account-closed"));
  }

  function setAuthMode(mode) {
    authMode = mode === "signup" ? "signup" : "signin";
    document.querySelectorAll(".auth-mode").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.authMode === authMode);
    });
    const submit = $("accountSubmit");
    const pass = $("accountPassword");
    if (submit) submit.textContent = authMode === "signup" ? "Create Account" : "Sign In";
    if (pass) pass.autocomplete = authMode === "signup" ? "new-password" : "current-password";
    setMessage("accountMessage", "");
  }

  async function init() {
    $("accountBtn")?.addEventListener("click", openDialog);
    $("accountClose")?.addEventListener("click", closeDialog);
    $("accountOverlay")?.addEventListener("click", (event) => {
      if (event.target === $("accountOverlay")) closeDialog();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !$("accountOverlay")?.classList.contains("hidden")) closeDialog();
    });


    if (!configured()) {
      setSaveStatus("This device");
      return;
    }

    client = window.supabase.createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    document.querySelectorAll(".auth-mode").forEach((btn) => {
      btn.addEventListener("click", () => setAuthMode(btn.dataset.authMode));
    });

    $("accountForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = $("accountEmail").value.trim();
      const password = $("accountPassword").value;
      const submit = $("accountSubmit");
      if (!email || password.length < 8) {
        setMessage("accountMessage", "Enter a valid email and a password of at least 8 characters.", "error");
        return;
      }
      submit.disabled = true;
      setMessage("accountMessage", authMode === "signup" ? "Creating your account…" : "Signing you in…");
      try {
        if (authMode === "signup") {
          const result = await signUp(email, password);
          if (result.session) {
            setMessage("accountMessage", "Account created. Your progress will sync in the background.", "success");
            closeDialog();
          } else {
            setMessage("accountMessage", "Account created. Check your email to confirm it, then sign in.", "success");
          }
        } else {
          await signIn(email, password);
          setMessage("accountMessage", "Signed in. Your progress will sync in the background.", "success");
          closeDialog();
        }
      } catch (error) {
        setMessage("accountMessage", error && error.message ? error.message : "Account action failed. Try again.", "error");
      } finally {
        $("accountPassword").value = "";
        submit.disabled = false;
      }
    });

    $("syncNowBtn")?.addEventListener("click", async () => {
      setMessage("syncMessage", "Syncing…");
      try {
        await syncFromCloud();
        setMessage("syncMessage", "Progress synced successfully.", "success");
      } catch (error) {
        setMessage("syncMessage", "Cloud sync failed. Your progress is still saved on this device.", "error");
      }
    });

    $("signOutBtn")?.addEventListener("click", async () => {
      try {
        await signOut();
        setMessage("accountMessage", "Signed out. Guest progress will continue saving on this device.", "success");
      } catch (_) { setMessage("syncMessage", "Sign-out failed. Please retry before leaving a shared device.", "error"); }
    });
    const { data } = await client.auth.getSession();
    user = data && data.session ? data.session.user : null;
    renderAuth();

    if (user) {
      syncFromCloud().catch(() => {});
    }

    client.auth.onAuthStateChange((_event, session) => {
      user = session ? session.user : null;
      renderAuth();
      // Supabase holds an auth lock during this callback; defer API calls.
      if (user) setTimeout(() => syncFromCloud().catch(() => {}), 0);
    });


  }

  window.PrempehCloud = {
    leaderboard: async (track='all',month=null,offset=0) => {
      if(!client)throw new Error('Account service unavailable. Please retry after the page finishes loading.');
      const {data,error}=await client.rpc('simulator_monthly_leaderboard_page',{p_track:track,p_month:month||null,p_offset:offset});
      if(error&&['PGRST202','42883'].includes(error.code)&&offset===0){
        const fallback=await client.rpc('simulator_monthly_leaderboard',{p_track:track,p_month:month||null});
        if(fallback.error)throw fallback.error;
        const rows=fallback.data||[];rows.legacyLimited=true;return rows;
      }
      if(error)throw error;return data||[];
    },
    setLeaderboardProfile: async (name,optIn) => {
      if(!client||!user)throw new Error('Sign in to join the leaderboard.');
      if(optIn)await saveProgress(localProgress());
      const {error}=await client.rpc('simulator_leaderboard_profile',{p_name:name,p_opt_in:optIn});
      if(error)throw error;
    },
    ownLeaderboardProfile: async () => {
      if(!client||!user)return null;
      const {data,error}=await client.rpc('simulator_my_leaderboard_profile');
      if(error)throw error;return data?.[0]||null;
    },
    competitionStatus: async () => {
      if(!client)throw new Error('Account service unavailable');
      const {data,error}=await client.rpc('simulator_competition_status');
      if(error)throw error;return data[0];
    },
    startCompetition: async (name,track,slot) => {
      if(!client||!user)throw new Error('Sign in before entering');
      const {data,error}=await client.rpc('simulator_competition_start',{p_name:name,p_track:track,p_slot:slot});
      if(error){if(track==='cyber'&&slot>=16&&['22023','23514'].includes(error.code))error.code='CURRICULUM_SETUP';throw error;}return data;
    },
    recordLabActivity: async (run,tasks,evidence=[]) => {
      if(!client||!user)throw new Error('Sign in to record lab activity');
      const {data,error}=await client.rpc('simulator_competition_verify',{p_run:run,p_evidence:evidence});
      if(error)throw error;if(!data?.accepted){const rejected=new Error(data?.message||'Server verification did not accept the lab evidence');rejected.code='LAB_EVIDENCE';throw rejected;}window.dispatchEvent(new Event('prempeh-monthly-points-synced'));return data.validated;
    },
    labActivity: async (name,month=null) => {
      if(!client)throw new Error('Account service unavailable');
      const {data,error}=await client.rpc('simulator_monthly_activity',{p_name:name,p_month:month});
      if(error)throw error;return data||[];
    },
    finishCompetition: async run => {
      if(!client||!user)throw new Error('Sign in to record points');
      const {data,error}=await client.rpc('simulator_competition_finish',{p_run:run});
      if(error)throw error;window.dispatchEvent(new Event('prempeh-monthly-points-synced'));return data;
    },
    milestonePublic: async () => {
      if(!client)throw new Error('Service unavailable');
      const {data,error}=await client.rpc('simulator_milestone_status');if(error)throw error;return data;
    },
    milestonePrivate: async () => {
      if(!client||!user)throw new Error('Player session required');
      const {data,error}=await client.rpc('simulator_my_milestone');if(error)throw error;return data;
    },
    milestoneContact: async (choice,email=null) => {
      if(!client||!user)throw new Error('Player session required');
      const {error}=await client.rpc('simulator_milestone_contact',{p_choice:choice,p_email:email});if(error)throw error;
    },
    playerService: async (action,args={}) => {
      const names={createRecovery:'simulator_recovery_create',redeemRecovery:'simulator_recovery_redeem',prizes:'simulator_my_prizes',claim:'simulator_prize_claim'};
      if(!names[action]||!client||!user)throw new Error('Start a guest session first');
      const {data,error}=await client.rpc(names[action],args);if(error)throw error;return data;
    },
    // Opt-in personal milestones. They never enter the scored progress or prize RPCs.
    async syncPractice() {
      if (!client || !user || user.is_anonymous) throw new Error("Sign in to sync practice.");
      const id = user.id;
      const record = window.TrainingRecord;
      const {data, error} = await client.auth.getUser();
      if (error || !data.user || data.user.id !== id || user?.id !== id) throw new Error("Check your sign-in.");
      const remote = data.user.user_metadata?.enterprise_practice_v1;
      const merged = record.packed(remote);
      if (remote !== merged) {
        const saved = await client.auth.updateUser({data: {enterprise_practice_v1: merged}});
        if (saved.error || saved.data?.user?.id !== id || user?.id !== id ||
            saved.data.user.user_metadata?.enterprise_practice_v1 !== merged) {
          throw new Error("Practice sync failed.");
        }
      }
      record.restore(merged);
    },
    isGuest:()=>Boolean(user?.is_anonymous),
    ensurePlayer,
    playerKey: () => user?.id||"guest",
    openAccount: openDialog,
    isConfigured: configured,
    isSignedIn: () => Boolean(user),
    saveProgress,
    syncFromCloud
  };

  window.PrempehCloud.ready = init().catch(() => setSaveStatus("This device"));
})();
