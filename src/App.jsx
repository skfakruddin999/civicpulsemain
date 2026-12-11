import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, Bell, Check, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, Clock3, Construction, Droplets,
  Eye, FileCheck2, Filter, Flag, Gauge, Globe2, LayoutDashboard, Lightbulb,
  ListFilter, LocateFixed, LogOut, MapPin, Menu, MessageCircle, MoreHorizontal, Plus,
  Search, ShieldCheck, Sparkles, ThumbsUp, Trash2, TrendingUp, UploadCloud,
  Users, Waves, X, Building2, Camera, ClipboardList, CircleAlert, Map as MapIcon, RotateCcw
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import { categories, departments, pilotAreas as defaultPilotAreas, seedIssues } from "./data";
import { auth, db, storage, firebaseEnabled } from "./firebase";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged
} from "firebase/auth";
import {
  addDoc, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, updateDoc,
  serverTimestamp, setDoc
} from "firebase/firestore";
import { ref, uploadString, getDownloadURL } from "firebase/storage";

const iconMap = { roads: Construction, sanitation: Trash2, streetlights: Lightbulb, water: Droplets, drainage: Waves, "public-space": Building2 };
const statusLabels = {
  submitted: "Submitted", under_review: "Under review", assigned: "Assigned",
  in_progress: "In progress", awaiting_verification: "Awaiting citizen confirmation",
  verified_resolved: "Verified resolved", reopened: "Reopened", rejected: "Declined"
};
const statusTone = {
  submitted: "blue", under_review: "amber", assigned: "violet", in_progress: "blue",
  awaiting_verification: "amber", verified_resolved: "green", reopened: "rose", rejected: "gray"
};
const fmtDate = (t) => new Date(t || Date.now()).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const timeAgo = (t) => {
  const h = Math.max(1, Math.floor((Date.now() - t) / 3600000));
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
const scoreIssue = (s, risk, affected, createdAt) => {
  const waiting = Math.min(5, Math.max(1, (Date.now() - createdAt) / 86400000));
  return Number((0.35 * s + 0.25 * risk + 0.20 * affected + 0.20 * waiting).toFixed(1));
};
const makeId = () => `CP-${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 90 + 10)}`;
const MATCH_RADIUS_METERS = 25;
const demoCitizens = [
  { uid: "demo-citizen-aarav", name: "Aarav Mehta", email: "aarav@demo.civicpulse" },
  { uid: "demo-citizen-meera", name: "Meera Rao", email: "meera@demo.civicpulse" },
  { uid: "demo-citizen-rohan", name: "Rohan Kumar", email: "rohan@demo.civicpulse" }
];
const departmentForCategory = {
  roads: "roads", sanitation: "sanitation", streetlights: "electrical",
  water: "water", drainage: "water", "public-space": "public-works"
};
const departmentName = category => departments.find(d => d.id === departmentForCategory[category])?.name || "Public Works";
const distanceMeters = (a, b) => {
  if (!Number.isFinite(Number(a?.lat)) || !Number.isFinite(Number(a?.lng)) || !Number.isFinite(Number(b?.lat)) || !Number.isFinite(Number(b?.lng))) return Infinity;
  const rad = n => n * Math.PI / 180;
  const dLat = rad(Number(b.lat) - Number(a.lat));
  const dLng = rad(Number(b.lng) - Number(a.lng));
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(Number(a.lat))) * Math.cos(rad(Number(b.lat))) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
function groupIncidents(issues, radius = MATCH_RADIUS_METERS) {
  const groups = [];
  [...issues].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(issue => {
    let group = issue.incidentId ? groups.find(g => g.id === issue.incidentId && g.category === issue.category) : null;
    if (!group && !issue.incidentId) {
      group = groups.filter(g => g.category === issue.category)
        .map(g => ({ group: g, distance: Math.min(...g.reports.map(r => distanceMeters(issue, r))) }))
        .filter(x => x.distance <= radius).sort((a, b) => a.distance - b.distance)[0]?.group;
    }
    if (group) group.reports.push(issue);
    else groups.push({ id: issue.incidentId || `INC-${issue.id}`, category: issue.category, reports: [issue] });
  });
  return groups.map(g => {
    const reports = [...g.reports].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const head = reports[0];
    return {
      ...g, reports, head,
      status: reports.some(r => r.status === "reopened") ? "reopened" : (reports.find(r => r.status !== "verified_resolved")?.status || "verified_resolved"),
      priorityScore: Math.max(...reports.map(r => Number(r.priorityScore) || 0)),
      firstReportedAt: reports[0]?.createdAt,
      lastReportedAt: reports[reports.length - 1]?.createdAt,
      pilotArea: head?.pilotArea || "Configurable demo pilot area",
      pilotAreaId: head?.pilotAreaId || "",
      area: head?.area || "Location not set",
      lat: Number(head?.lat), lng: Number(head?.lng),
      department: reports.find(r => r.department)?.department || departmentName(g.category),
      reporters: [...new Set(reports.map(r => r.reporterId))]
    };
  });
}
const loadPilotAreas = () => {
  try { return JSON.parse(localStorage.getItem("civicpulse_pilot_areas")) || defaultPilotAreas; }
  catch { return defaultPilotAreas; }
};
function LandingPage({onLogin,onRegister,onDemo}) {
  return <main className="landing-shell"><header className="landing-header"><div className="brand"><div className="brand-mark"><Activity size={19}/></div><span>civic<span className="brand-light">pulse</span></span></div><div><button className="btn-quiet landing-login" onClick={onLogin}>Log in</button><button className="btn-outline" onClick={onRegister}>Register</button></div></header>
    <div className="landing-content"><section className="landing-hero"><div className="landing-copy"><div className="eyebrow">COMMUNITY REPORTING · VIJAYAWADA PILOT DEMO</div><h1>Local issues,<br/><em>visible progress.</em></h1><p>Raise a complaint with its location and photo, then follow the shared work and repair evidence through to a citizen confirmation.</p><div className="landing-actions"><button className="btn-primary" onClick={onLogin}>Log in <ArrowRight size={16}/></button><button className="btn-outline" onClick={onRegister}>Register as a citizen</button></div><div className="landing-disclaimer"><CircleAlert size={15}/> Demo entry uses simulated accounts and fictional data. Registration always creates a citizen account.</div></div><div className="landing-art"><div className="landing-orbit"/><div className="hero-pin"><MapPin size={28}/></div><div className="float-card landing-float"><span className="float-dot green"/><b>One incident</b><small>Multiple reports · shared repair proof</small></div></div></section>
      <section className="landing-demo"><div><div className="eyebrow">HACKATHON DEMONSTRATION</div><h2>Explore the complete workflow.</h2><p>Local browser demo works without Firebase. Sample accounts, reports, coordinates and assignments are fictional.</p></div><div className="landing-demo-buttons"><button className="demo-entry" onClick={()=>onDemo("citizen")}><span className="demo-entry-icon"><Users size={18}/></span><span><b>Demo Citizen</b><small>Submit and track complaints</small></span><ArrowRight size={16}/></button><button className="demo-entry" onClick={()=>onDemo("admin")}><span className="demo-entry-icon admin"><Gauge size={18}/></span><span><b>Demo Ward Admin</b><small>Review grouped incidents</small></span><ArrowRight size={16}/></button></div></section>
      <div className="landing-footnote">Configurable demonstration pilot areas: Kothapet, Vinchipeta and One Town · Not official VMC zones or boundaries.</div>
    </div>
  </main>;
}
const loadLocal = () => {
  try { const v = localStorage.getItem("civicpulse_issues"); return v ? JSON.parse(v) : seedIssues; }
  catch { return seedIssues; }
};

function App() {
  const [issues, setIssues] = useState(loadLocal);
  const [user, setUser] = useState(null);
  const [pilotAreaConfig, setPilotAreaConfig] = useState(loadPilotAreas);
  const [page, setPage] = useState("landing");
  const [selected, setSelected] = useState(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState("");
  const [successIssueId, setSuccessIssueId] = useState("");
  const [modal, setModal] = useState("");
  const [queryText, setQueryText] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [toast, setToast] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authBusy, setAuthBusy] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, text: "Your report CP-1048 is now in progress.", at: Date.now() - 3600000, read: false },
    { id: 2, text: "A repair is awaiting your verification.", at: Date.now() - 7200000, read: false }
  ]);

  useEffect(() => {
    localStorage.setItem("civicpulse_issues", JSON.stringify(issues));
  }, [issues]);
  useEffect(() => {
    if (user) localStorage.setItem("civicpulse_user", JSON.stringify(user));
    else localStorage.removeItem("civicpulse_user");
  }, [user]);
  useEffect(() => { localStorage.setItem("civicpulse_pilot_areas", JSON.stringify(pilotAreaConfig)); }, [pilotAreaConfig]);
  useEffect(() => {
    if (!firebaseEnabled) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) { setUser(null); return; }
      const snap = await getDoc(doc(db, "users", fbUser.uid));
      const found = snap.data();
      const profile = { uid: fbUser.uid, name: found?.name || fbUser.displayName || fbUser.email?.split("@")[0] || "Resident", email: fbUser.email || "", role: found?.role || "citizen" };
      setUser(profile);
      setPage(profile.role === "admin" ? "admin" : "overview");
    });
    return unsub;
  }, []);
  useEffect(() => {
    if (!firebaseEnabled) return;
    const unsub = onSnapshot(query(collection(db, "issues"), orderBy("createdAt", "desc"), limit(500)), snap => {
      setIssues(snap.docs.map(d => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toMillis?.() || Date.now(), updatedAt: d.data().updatedAt?.toMillis?.() || Date.now() })));
    });
    return unsub;
  }, []);

  const isAdmin = user?.role === "admin";
  const myIssues = issues.filter(i => i.reporterId === user?.uid);
  const incidents = useMemo(() => groupIncidents(issues), [issues]);
  const selectedIncident = incidents.find(i => i.id === selectedIncidentId);
  const visibleIssues = useMemo(() => issues.filter(i => {
    const matchText = `${i.title} ${i.description} ${i.area} ${i.id}`.toLowerCase().includes(queryText.toLowerCase());
    return matchText && (categoryFilter === "all" || i.category === categoryFilter) && (statusFilter === "all" || i.status === statusFilter);
  }).sort((a,b) => b.priorityScore - a.priorityScore), [issues, queryText, categoryFilter, statusFilter]);
  const stats = {
    total: issues.length,
    active: issues.filter(i => !["verified_resolved", "rejected"].includes(i.status)).length,
    progress: issues.filter(i => i.status === "in_progress").length,
    verified: issues.filter(i => i.status === "verified_resolved").length
  };

  const notify = (text) => {
    setToast(text);
    setTimeout(() => setToast(""), 3200);
    setNotifications(n => [{ id: Date.now(), text, at: Date.now(), read: false }, ...n]);
  };

  const persistIssue = async (issue) => {
    if (firebaseEnabled) {
      const { id, ...data } = issue;
      await setDoc(doc(db, "issues", id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
    }
  };

  const addIssue = async (form) => {
    const createdAt = Date.now();
    const probableIncident = groupIncidents(issues).map(g => ({ group: g, distance: Math.min(...g.reports.map(r => distanceMeters(form, r))) }))
      .filter(x => x.group.category === form.category && x.distance <= MATCH_RADIUS_METERS).sort((a, b) => a.distance - b.distance)[0]?.group;
    let id = makeId();
    while (issues.some(existing => existing.id === id)) id = makeId();
    const issue = {
      id, ...form, incidentId: probableIncident?.id || `INC-${id}`,
      reporterId: user.uid, reporterName: user.name, synthetic: Boolean(user.simulated),
      status: "submitted", department: departmentName(form.category),
      priorityScore: scoreIssue(form.severity, form.safetyRisk, form.affectedLevel, createdAt),
      supportCount: 0, createdAt, submittedAt: createdAt, updatedAt: createdAt, verificationStatus: "not_started",
      updates: [{ status: "submitted", message: "Issue reported by a resident.", at: createdAt }]
    };
    if (firebaseEnabled) {
      let photo = form.photo || "";
      if (photo.startsWith("data:")) {
        const r = ref(storage, `issues/${issue.id}/report.jpg`);
        await uploadString(r, photo, "data_url");
        photo = await getDownloadURL(r);
      }
      const saved = { ...issue, photo, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
      await setDoc(doc(db, "issues", issue.id), saved);
    }
    setIssues(prev => [issue, ...prev]);
    notify(`Your report ${issue.id} has been submitted.`);
    setSuccessIssueId(issue.id);
    setPage("success");
    setModal("");
  };

  const changeStatus = async (issue, status, message, extra = {}) => {
    const update = { status, message, at: Date.now() };
    const next = { ...issue, ...extra, status, updatedAt: Date.now(), updates: [...(issue.updates || []), update] };
    if (firebaseEnabled) {
      let uploaded = {};
      if (extra.afterPhoto?.startsWith("data:")) {
        const r = ref(storage, `issues/${issue.id}/after-${Date.now()}.jpg`);
        await uploadString(r, extra.afterPhoto, "data_url");
        uploaded.afterPhoto = await getDownloadURL(r);
      }
      await updateDoc(doc(db, "issues", issue.id), { ...next, ...uploaded, updatedAt: serverTimestamp() });
    }
    setIssues(prev => prev.map(i => i.id === issue.id ? next : i));
    notify(`${issue.id}: ${statusLabels[status] || status}`);
    setSelected(next);
  };

  const supportIssue = async (issue) => {
    if ((issue.voters || []).includes(user.uid)) return notify("You have already supported this issue.");
    const next = { ...issue, supportCount: (issue.supportCount || 0) + 1, voters: [...(issue.voters || []), user.uid] };
    setIssues(prev => prev.map(i => i.id === issue.id ? next : i));
    await persistIssue(next);
    notify("Your support has been added.");
  };

  const verifyIssue = async (issue, verified) => {
    if (verified) {
      await changeStatus(issue, "verified_resolved", "Citizen independently confirmed that the repair is complete.", { verificationStatus: "verified", verifiedAt: Date.now(), verifiedBy: user.name });
    }
  };

  const updateIncident = async (incident, status, message, extra = {}) => {
    if (!incident) return;
    const ids = new Set(incident.reports.map(r => r.id));
    const at = Date.now();
    const updated = incident.reports.map(issue => ({
      ...issue, ...extra, status, updatedAt: at,
      updates: [...(issue.updates || []), { status, message, at, by: user?.name || "Demo Ward Admin" }]
    }));
    setIssues(prev => prev.map(issue => ids.has(issue.id) ? updated.find(x => x.id === issue.id) : issue));
    if (firebaseEnabled) await Promise.all(updated.map(({ id, ...data }) => setDoc(doc(db, "issues", id), { ...data, updatedAt: serverTimestamp() }, { merge: true })));
    notify(`${incident.id}: ${statusLabels[status] || status}`);
  };

  const resolveIncident = async (incident, photo, department) => {
    if (!incident || !photo) throw new Error("Add repair evidence before resolving this incident.");
    const at = Date.now();
    let sharedPhoto = photo;
    if (firebaseEnabled && photo.startsWith("data:")) {
      const uploadRef = ref(storage, `incidents/${incident.id}/repair-${at}.jpg`);
      await uploadString(uploadRef, photo, "data_url");
      sharedPhoto = await getDownloadURL(uploadRef);
    }
    const extra = {
      department, afterPhoto: sharedPhoto, incidentResolvedAt: at, resolvedAt: at,
      incidentResolvedBy: user?.name || "Demo Ward Admin", resolvedBy: user?.name || "Demo Ward Admin",
      incidentResolutionType: "admin_evidence", resolutionType: "admin_evidence",
      verificationStatus: "pending", verificationStatusLabel: "Awaiting independent citizen confirmation"
    };
    await updateIncident(incident, "awaiting_verification", "Incident marked resolved by the administrator with repair evidence. Citizen confirmation remains separate.", extra);
    setPage("admin");
  };

  const flagIncident = async issue => {
    const incident = incidents.find(g => g.reports.some(r => r.id === issue.id));
    if (!incident) return;
    await updateIncident(incident, "reopened", `Flagged by ${user?.name || "a citizen"}: the problem remains unresolved.`, {
      verificationStatus: "flagged_by_citizen", flaggedAt: Date.now(), flaggedBy: user?.name || "Citizen"
    });
  };

  const linkPossibleDuplicate = async (incident, candidate) => {
    if (!incident || incident.category !== candidate.category) return;
    const ids = new Set([...incident.reports, ...candidate.reports].map(r => r.id));
    const at = Date.now();
    const merged = [...incident.reports, ...candidate.reports].map(issue => ({
      ...issue, incidentId: incident.id, updatedAt: at,
      updates: [...(issue.updates || []), { status: issue.status, message: `Linked to ${incident.id} after administrator duplicate review.`, at, by: user?.name || "Demo Ward Admin" }]
    }));
    setIssues(prev => prev.map(issue => ids.has(issue.id) ? merged.find(x => x.id === issue.id) : issue));
    if (firebaseEnabled) await Promise.all(merged.map(({ id, ...data }) => setDoc(doc(db, "issues", id), { ...data, updatedAt: serverTimestamp() }, { merge: true })));
    notify("Possible duplicate linked to the incident.");
  };

  const resetDemoData = () => {
    setIssues(seedIssues);
    setPilotAreaConfig(defaultPilotAreas);
    setSelected(null);
    setSelectedIncidentId("");
    localStorage.setItem("civicpulse_issues", JSON.stringify(seedIssues));
    localStorage.setItem("civicpulse_pilot_areas", JSON.stringify(defaultPilotAreas));
    notify("Fictional Vijayawada demo data has been reset.");
  };

  const signIn = async (email, password, name, role) => {
    setAuthBusy(true);
    try {
      if (firebaseEnabled) {
        let credential;
        if (authMode === "register") credential = await createUserWithEmailAndPassword(auth, email, password);
        else credential = await signInWithEmailAndPassword(auth, email, password);
        const uid = credential.user.uid;
        let role = "citizen";
        let accountName = name || email.split("@")[0];
        if (authMode === "register") {
          const profile = { uid, name: accountName, email, role: "citizen", createdAt: Date.now() };
          await setDoc(doc(db, "users", uid), profile, { merge: true });
        } else {
          const snap = await getDoc(doc(db, "users", uid));
          role = snap.data()?.role || "citizen";
          accountName = snap.data()?.name || accountName;
        }
        setUser({ uid, name: accountName, email, role });
        setPage(role === "admin" ? "admin" : "overview");
      } else {
        const profile = { uid: email.toLowerCase(), name: name || email.split("@")[0], email, role: "citizen" };
        setUser(profile);
        setPage("overview");
      }
      setModal("");
      notify("Welcome to CivicPulse.");
    } catch (e) { notify(e.message || "Unable to sign in."); }
    finally { setAuthBusy(false); }
  };

  const logout = async () => {
    if (firebaseEnabled) await signOut(auth);
    setUser(null);
    setPage("landing");
    notify("You have signed out.");
  };

  const switchDemoRole = (role, citizen = demoCitizens[0]) => {
    setUser(role === "admin"
      ? { uid: "demo-admin", name: "Jordan Lee", email: "admin@civicpulse.demo", role: "admin", simulated: true }
      : { ...citizen, role: "citizen", simulated: true });
    setPage(role === "admin" ? "admin" : "overview");
    setModal("");
    notify(`Switched to ${role} demo view.`);
  };

  const openIssue = (issue) => {
    setSelected(issue);
    if (isAdmin) {
      const group = incidents.find(g => g.reports.some(r => r.id === issue.id));
      setSelectedIncidentId(group?.id || "");
      setPage("incident");
    } else setPage("issue");
  };
  const nav = [
    { group: "Workspace", items: [
      { id: "overview", label: "Home", icon: LayoutDashboard, citizenOnly: true },
      { id: "my-issues", label: "Track complaints", icon: FileCheck2, citizenOnly: true },
      { id: "admin", label: "Pilot area work queue", icon: Gauge, adminOnly: true }
    ]},
    { group: "More", items: [
      { id: "map", label: "Explore map", icon: MapIcon },
      { id: "issues", label: "Community reports", icon: ClipboardList },
      { id: "analytics", label: "Insights", icon: TrendingUp }
    ]}
  ];

  if (!user) return <>
    <LandingPage onLogin={() => { setAuthMode("login"); setModal("login"); }} onRegister={() => { setAuthMode("register"); setModal("login"); }} onDemo={switchDemoRole}/>
    {modal === "login" && <AuthModal mode={authMode} setMode={setAuthMode} busy={authBusy} onClose={() => setModal("")} onSubmit={signIn} onDemo={switchDemoRole}/>}
    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Activity size={19}/></div><span>civic<span className="brand-light">pulse</span></span></div>
        <div className="workspace-switch"><div className="workspace-dot"/> <span>{isAdmin ? "Vijayawada demo pilot" : "Community workspace"}</span><ChevronDown size={14}/></div>
        <div className="side-label">MENU</div>
        {nav.map(group => <div key={group.group} className="nav-group">
          <div className="nav-heading">{group.group}</div>
          {group.items.filter(x => (!x.adminOnly || isAdmin) && (!x.citizenOnly || !isAdmin)).map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => {setPage(item.id);setMobileNav(false);}}>
              <Icon size={17}/><span>{item.label}</span>{item.id === "my-issues" && <span className="nav-count">{myIssues.length}</span>}
            </button>;
          })}
        </div>)}
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><b>Need a hand?</b><p>Explore the quick guide to CivicPulse.</p><button onClick={() => setModal("help")}>Open guide <ArrowRight size={13}/></button></div>
          <div className="profile-row">
            <div className="avatar">{user.name?.split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase() || "G"}</div>
            <div className="profile-copy"><b>{user.name}</b><span>{isAdmin ? "Administrator" : "Community member"}</span></div>
            <button className="icon-btn subtle" title="Sign out" onClick={logout}><LogOut size={16}/></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileNav(!mobileNav)}><Menu/></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14}/><b>{pageTitle(page)}</b></div>
          <div className="top-actions">
            <div className="demo-switch"><span className="live-dot"/> {user.simulated ? "Simulated demo" : "Account"} <button onClick={() => switchDemoRole(isAdmin ? "citizen" : "admin")}>{isAdmin ? "Citizen view" : "Admin view"}</button></div>
            <button className="icon-btn notification-btn" onClick={() => setModal("notifications")}><Bell size={18}/>{notifications.some(n=>!n.read)&&<i/>}</button>
            <button className="top-avatar" onClick={() => setModal("profile")}>{user.name?.[0] || "G"}</button>
          </div>
        </header>

        <div className="content">
          {page === "overview" && <CitizenOverview issues={myIssues} onReport={() => setModal("report")} onTrack={() => setPage("my-issues")} onOpen={openIssue} />}
          {page === "issues" && <IssuesPage issues={visibleIssues} queryText={queryText} setQueryText={setQueryText} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onOpen={openIssue} />}
          {page === "my-issues" && <IssuesPage issues={myIssues} onOpen={openIssue} mine />}
          {page === "map" && <MapPage issues={issues} onOpen={openIssue}/>}
          {page === "issue" && selected && <IssueDetail issue={issues.find(i=>i.id===selected.id)||selected} user={user} isAdmin={false} onBack={() => setPage("my-issues")} onSupport={supportIssue} onStatus={changeStatus} onVerify={verifyIssue} onFlag={flagIncident} notify={notify}/>}
          {page === "incident" && selectedIncident && <IncidentDetail incident={selectedIncident} onBack={() => setPage("admin")} onUpdate={updateIncident} onResolve={resolveIncident} notify={notify}/>}
          {page === "success" && <SuccessPage issue={issues.find(i => i.id === successIssueId)} onTrack={() => setPage("my-issues")} onReport={() => setModal("report")}/>}
          {page === "admin" && <PilotAdminPage issues={issues} incidents={incidents} areas={pilotAreaConfig} onOpenIncident={group => { setSelectedIncidentId(group.id); setPage("incident"); }} onLinkDuplicate={linkPossibleDuplicate} onReset={resetDemoData} onSaveAreas={setPilotAreaConfig}/>}
          {page === "analytics" && <AnalyticsPage issues={issues} stats={stats}/>}
        </div>
      </main>

      {modal === "report" && <CivicReportModal onClose={() => setModal("")} onSubmit={addIssue} notify={notify} areas={pilotAreaConfig}/>}
      {modal === "notifications" && <NotificationsModal items={notifications} onClose={() => setModal("")} onRead={() => setNotifications(n=>n.map(x=>({...x,read:true})))}/>}
      {modal === "profile" && <CivicProfileModal user={user} onClose={() => setModal("")} onRole={switchDemoRole} onSwitchCitizen={citizen => switchDemoRole("citizen", citizen)} onLogout={logout} onSignIn={() => { setAuthMode("login"); setModal("login"); }}/>} 
      {modal === "help" && <HelpModal onClose={() => setModal("")}/>}
      {modal === "login" && <AuthModal mode={authMode} setMode={setAuthMode} busy={authBusy} onClose={() => setModal("")} onSubmit={signIn} onDemo={switchDemoRole}/>}
      {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
      <button className="floating-report" onClick={() => setModal("report")}><Plus size={19}/><span>Report an issue</span></button>
    </div>
  );
}

function pageTitle(p) {
  return ({ overview:"Overview", map:"Explore map", issues:"All reports", "my-issues":"My reports", issue:"Issue details", admin:"Admin dashboard", analytics:"Insights" })[p] || "Overview";
}
function SectionTitle({eyebrow,title,description,action}) {
  return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</div>;
}
function StatCard({label,value,change,icon:Icon,tone="blue"}) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><div className="stat-meta"><span>{label}</span><strong>{value}</strong><small>{change}</small></div><ArrowDownRight className="stat-arrow" size={17}/></div>;
}
function StatusBadge({status}) { return <span className={`status-badge ${statusTone[status]||"gray"}`}><i/>{statusLabels[status]||status}</span>; }
function IssueCard({issue,onOpen,compact=false}) {
  const Icon = iconMap[issue.category] || Flag;
  return <button className={`issue-card ${compact?"compact":""}`} onClick={()=>onOpen(issue)}>
    <div className="issue-card-top"><div className={`category-icon ${issue.category}`}><Icon size={17}/></div><StatusBadge status={issue.status}/></div>
    <div className="issue-card-body"><h3>{issue.title}</h3><p>{issue.description}</p>{issue.photo&&<img className="issue-thumb" src={issue.photo} alt="Complaint evidence"/>}</div>
    <div className="issue-card-meta"><span><MapPin size={13}/>{issue.area}</span><span><Clock3 size={13}/>{timeAgo(issue.createdAt)}</span></div>
    <div className="issue-card-bottom"><span className="issue-id">{issue.id}</span><span className="support-mini"><ThumbsUp size={13}/>{issue.supportCount||0} supporting</span><span className="priority-pill">P {issue.priorityScore}</span></div>
  </button>;
}
function Overview({issues,stats,onReport,onOpen,onNavigate}) {
  const urgent = [...issues].sort((a,b)=>b.priorityScore-a.priorityScore).slice(0,3);
  return <div className="page-enter">
    <div className="hero-panel">
      <div className="hero-copy"><div className="hero-kicker"><span className="live-dot"/> COMMUNITY PULSE · LIVE OVERVIEW</div><h1>Your neighborhood,<br/><em>in focus.</em></h1><p>Small actions create better places. See what needs attention, make a report, and follow every step toward a fix.</p><div className="hero-actions"><button className="btn-primary" onClick={onReport}><Plus size={17}/> Report an issue</button><button className="btn-quiet" onClick={()=>onNavigate("map")}>Explore the map <ArrowRight size={16}/></button></div></div>
      <div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-pin"><MapPin size={28}/></div><div className="float-card fc-one"><span className="float-dot green"/> <b>{stats.verified} verified fixes</b><small>Community confirmed</small></div><div className="float-card fc-two"><span className="float-dot amber"/> <b>{stats.active} active reports</b><small>Being taken care of</small></div><div className="hero-glow"/></div>
    </div>
    <div className="stat-grid">
      <StatCard label="Total reports" value={stats.total} change="Across this community" icon={ClipboardList}/>
      <StatCard label="Needs attention" value={stats.active} change="Open and active" icon={CircleAlert} tone="amber"/>
      <StatCard label="In progress" value={stats.progress} change="Work underway" icon={Activity} tone="violet"/>
      <StatCard label="Verified fixes" value={stats.verified} change="Confirmed by residents" icon={ShieldCheck} tone="green"/>
    </div>
    <div className="section-head"><div><div className="eyebrow">PRIORITY QUEUE</div><h2>Where attention matters most.</h2><p>Issues surfaced by severity, safety and community impact.</p></div><button className="text-link" onClick={()=>onNavigate("issues")}>View all reports <ArrowRight size={15}/></button></div>
    <div className="issue-grid">{urgent.map(i=><IssueCard key={i.id} issue={i} onOpen={onOpen}/>)}</div>
    <div className="bottom-feature"><div className="feature-symbol"><ShieldCheck size={22}/></div><div><b>Progress deserves proof.</b><p>Every repair can be documented, and every resident can help confirm the result.</p></div><button className="btn-outline" onClick={()=>onNavigate("analytics")}>See community insights <ArrowRight size={15}/></button></div>
  </div>;
}
function CitizenOverview({issues,onReport,onTrack,onOpen}) {
  const recent = [...issues].sort((a,b)=>b.createdAt-a.createdAt).slice(0,2);
  return <div className="page-enter">
    <div className="citizen-welcome"><div className="eyebrow">CIVICPULSE · VIJAYAWADA PILOT DEMO</div><h1>Your neighborhood,<br/><em>in focus.</em></h1><p>Raise a local concern or check what is happening with a complaint you have already submitted.</p></div>
    <div className="citizen-actions">
      <button className="citizen-action-card raise" onClick={onReport}><span className="action-icon"><Plus size={22}/></span><span><b>Raise a Complaint</b><small>Share the issue, location and a photo.</small></span><ArrowRight size={18}/></button>
      <button className="citizen-action-card track" onClick={onTrack}><span className="action-icon"><FileCheck2 size={22}/></span><span><b>Track a Complaint</b><small>{issues.length ? `${issues.length} complaint${issues.length===1?"":"s"} in this demo account` : "View updates, status and repair evidence."}</small></span><ArrowRight size={18}/></button>
    </div>
    <div className="citizen-secondary"><div className="section-head"><div><div className="eyebrow">RECENT ACTIVITY</div><h2>Your latest complaints</h2><p>History and profile tools remain available in the navigation.</p></div><button className="text-link" onClick={onTrack}>View history <ArrowRight size={15}/></button></div>
      {recent.length ? <div className="issue-grid">{recent.map(i=><IssueCard key={i.id} issue={i} onOpen={onOpen} compact/>)}</div> : <EmptyState title="No complaints yet" text="Use Raise a Complaint to report a local issue."/>}
    </div>
  </div>;
}
function IssuesPage({issues,queryText="",setQueryText=()=>{},categoryFilter="all",setCategoryFilter=()=>{},statusFilter="all",setStatusFilter=()=>{},onOpen,mine=false}) {
  return <div className="page-enter">
    <SectionTitle eyebrow={mine?"YOUR ACTIVITY":"COMMUNITY FEED"} title={mine?"Your reports.":"Every report, in view."} description={mine?"Follow the issues you have raised and see what happens next.":"Explore local reports and support the issues that need attention."} action={<span className="count-chip">{issues.length} reports</span>}/>
    {!mine&&<div className="filter-bar"><div className="search-field"><Search size={16}/><input value={queryText} onChange={e=>setQueryText(e.target.value)} placeholder="Search reports, locations, IDs..."/></div><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>}
    {issues.length?<div className="issue-grid">{issues.map(i=><IssueCard key={i.id} issue={i} onOpen={onOpen}/>)}</div>:<EmptyState title="Nothing here just yet" text="Try changing your filters or report the first issue in your area."/>}
  </div>;
}
function MapPage({issues,onOpen}) {
  const [filter,setFilter]=useState("all");
  const shown=issues.filter(i=>filter==="all"||i.status===filter);
  const center=[16.5062,80.648];
  return <div className="page-enter">
    <SectionTitle eyebrow="LOCAL PICTURE" title="The neighborhood map." description="A clearer view of what is happening around your community." action={<span className="count-chip">{shown.length} mapped issues</span>}/>
    <div className="map-toolbar"><div className="map-legend"><span><i className="legend-dot red"/> High priority</span><span><i className="legend-dot amber"/> In progress</span><span><i className="legend-dot green"/> Resolved</span></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
    <div className="map-frame"><MapContainer center={center} zoom={14} scrollWheelZoom style={{height:"100%",width:"100%"}}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>{shown.map(i=><Marker key={i.id} position={[i.lat,i.lng]} icon={makeMarker(i)}><Popup><div className="map-popup"><b>{i.title}</b><span>{i.area}</span><button onClick={()=>onOpen(i)}>View report →</button></div></Popup></Marker>)}</MapContainer></div>
    <div className="map-foot"><MapPin size={15}/> Locations are approximate in this demo. Sensitive reports should use generalized locations.</div>
  </div>;
}
function makeMarker(i) {
  const color=i.status==="verified_resolved"?"#16a36a":i.priorityScore>=4?"#e45c54":"#e4a13c";
  return L.divIcon({className:"custom-marker-wrap",html:`<div style="background:${color};width:18px;height:18px;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #0003"></div>`,iconSize:[18,18],iconAnchor:[9,9]});
}
function IssueDetail({issue,user,isAdmin,onBack,onSupport,onStatus,onVerify,onFlag,notify}) {
  const [department,setDepartment]=useState(issue.department||departments[0].name);
  const [note,setNote]=useState("");
  const [afterPhoto,setAfterPhoto]=useState("");
  const [busy,setBusy]=useState(false);
  const hasVoted=(issue.voters||[]).includes(user.uid);
  const update=(status,message,extra={})=>onStatus(issue,status,message,extra);
  const uploadEvidence=async()=>{
    if(!afterPhoto)return notify("Add an after-photo before submitting evidence.");
    setBusy(true);
    try { await update("awaiting_verification","Repair evidence uploaded. Waiting for citizen verification.",{afterPhoto,verificationStatus:"pending",resolvedAt:Date.now()}); }
    finally { setBusy(false); }
  };
  return <div className="page-enter">
    <button className="back-link" onClick={onBack}><ChevronLeft size={16}/> Back to reports</button>
    <div className="detail-layout">
      <div className="detail-main">
        <div className="detail-topline"><span className="issue-id">{issue.id}</span><StatusBadge status={issue.status}/><span className="priority-pill">Priority {issue.priorityScore}/5</span></div>
        <h1 className="detail-title">{issue.title}</h1><p className="detail-description">{issue.description}</p>
        <div className="detail-meta"><span><MapPin size={15}/>{issue.area}</span><span><Clock3 size={15}/>{fmtDate(issue.createdAt)}</span><span><Users size={15}/>{issue.supportCount||0} supporting</span></div>
        <div className="detail-photo">{issue.photo?<img src={issue.photo} alt="Reported issue"/>:<div className="photo-placeholder"><Camera size={27}/><b>Issue photo</b><span>Evidence submitted by the community</span></div>}</div>
        <div className="report-metadata">{issue.synthetic&&<b>Fictional demonstration report</b>}<span>Location: {Number(issue.lat).toFixed(6)}, {Number(issue.lng).toFixed(6)} · {issue.locationSource==="manual"?"Manually entered":"GPS"}{issue.locationAccuracy?` · ±${Math.round(issue.locationAccuracy)} m accuracy`:""}</span>{issue.locationCapturedAt&&<span>GPS captured in app: {new Date(issue.locationCapturedAt).toLocaleString()}</span>}<span>Photo selected in app: {issue.photoSelectedAt?new Date(issue.photoSelectedAt).toLocaleString():"Not recorded"}</span><span>Submitted: {new Date(issue.submittedAt||issue.createdAt).toLocaleString()}</span><span>Demo pilot area: {issue.pilotArea||"Not set"} · {issue.area}</span></div>
        <div className="detail-section"><div className="section-head small"><div><div className="eyebrow">ACTIVITY</div><h2>Every step, accounted for.</h2></div></div><div className="timeline">{(issue.updates||[]).map((u,i)=><div className="timeline-row" key={i}><div className={`timeline-dot ${i===issue.updates.length-1?"current":""}`}/><div><b>{statusLabels[u.status]||u.status}</b><p>{u.message}</p><span>{new Date(u.at).toLocaleString()}</span></div></div>)}</div></div>
        {issue.afterPhoto&&<div className="verify-panel"><div className="verify-heading"><ShieldCheck size={20}/><div><b>Resolved by admin with evidence</b><p>This is an administrator resolution. Citizen confirmation is recorded separately.</p></div></div><p>Resolved {new Date(issue.incidentResolvedAt||issue.resolvedAt||issue.updatedAt).toLocaleString()} by {issue.incidentResolvedBy||issue.resolvedBy||"Demo Ward Admin"}.</p><img className="after-image" src={issue.afterPhoto} alt="Shared incident repair evidence"/>{issue.verificationStatus==="verified"&&<div className="citizen-confirmation"><CheckCircle2 size={16}/> Independently confirmed by {issue.verifiedBy||"a citizen"} on {new Date(issue.verifiedAt||issue.updatedAt).toLocaleString()}.</div>}{issue.verificationStatus==="flagged_by_citizen"&&<div className="citizen-confirmation flagged"><CircleAlert size={16}/> A citizen flagged this incident as unresolved.</div>}</div>}
        {issue.status==="awaiting_verification"&&issue.reporterId===user.uid&&<div className="verify-panel"><div className="verify-heading"><ShieldCheck size={20}/><div><b>Does the repair look complete?</b><p>Review the shared repair evidence. Your confirmation is independent of the admin resolution.</p></div></div><div className="verify-actions"><button className="btn-primary" onClick={()=>onVerify(issue,true)}><Check size={16}/> Yes, it's fixed</button><button className="btn-outline" onClick={()=>onFlag(issue)}>Still needs attention</button></div></div>}
      </div>
      <aside className="detail-side">
        <div className="side-panel"><div className="eyebrow">COMMUNITY SUPPORT</div><div className="support-number">{issue.supportCount||0}</div><p>people have supported this report.</p><button className="btn-outline full" disabled={hasVoted} onClick={()=>onSupport(issue)}><ThumbsUp size={15}/>{hasVoted?"You supported this":"Support this issue"}</button></div>
        <div className="side-panel"><div className="eyebrow">REPORT DETAILS</div><div className="detail-field"><span>Category</span><b>{categories.find(c=>c.id===issue.category)?.label||issue.category}</b></div><div className="detail-field"><span>Reported by</span><b>{issue.reporterName||"Community member"}</b></div><div className="detail-field"><span>Department</span><b>{issue.department||"Not assigned"}</b></div><div className="detail-field"><span>Last updated</span><b>{fmtDate(issue.updatedAt)}</b></div></div>
        {isAdmin&&<div className="side-panel admin-controls"><div className="eyebrow">ADMIN CONTROLS</div><label>Assign department</label><select value={department} onChange={e=>setDepartment(e.target.value)}>{departments.map(d=><option key={d.id}>{d.name}</option>)}</select><button className="btn-outline full" onClick={()=>update("assigned",`Assigned to ${department}.`,{department})}>Save assignment</button><label>Update status</label><select value={issue.status} onChange={e=>update(e.target.value,`Status updated to ${statusLabels[e.target.value]}.`)}>{Object.entries(statusLabels).filter(([k])=>!["verified_resolved"].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><label>Repair evidence</label><label className="upload-mini">{afterPhoto?<img src={afterPhoto}/>:<><UploadCloud size={17}/> Add after-photo</>}<input type="file" accept="image/*" onChange={e=>readImage(e.target.files?.[0],setAfterPhoto)}/></label><button className="btn-primary full" disabled={busy} onClick={uploadEvidence}>{busy?"Uploading...":"Submit repair evidence"}</button><label>Admin note</label><textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a progress note..."/><button className="btn-outline full" onClick={()=>{if(note.trim()){update(issue.status,note.trim());setNote("");}}}>Add update</button></div>}
      </aside>
    </div>
  </div>;
}
function AdminPage({issues,onOpen,onStatus}) {
  const [tab,setTab]=useState("active");
  const list=issues.filter(i=>tab==="active"?!["verified_resolved","rejected"].includes(i.status):i.status==="awaiting_verification");
  const counts={active:issues.filter(i=>!["verified_resolved","rejected"].includes(i.status)).length,verify:issues.filter(i=>i.status==="awaiting_verification").length};
  return <div className="page-enter">
    <SectionTitle eyebrow="OPERATIONS" title="Good work starts with clarity." description="Review incoming reports, direct work to the right team, and close the loop with evidence."/>
    <div className="stat-grid three"><StatCard label="Open workload" value={counts.active} change="Needs review or action" icon={ClipboardList}/><StatCard label="Awaiting verification" value={counts.verify} change="Evidence submitted" icon={ShieldCheck} tone="amber"/><StatCard label="Verified resolutions" value={issues.filter(i=>i.status==="verified_resolved").length} change="Confirmed by residents" icon={CheckCircle2} tone="green"/></div>
    <div className="section-head"><div><div className="eyebrow">WORK QUEUE</div><h2>Issues that need a decision.</h2></div><div className="tabs"><button className={tab==="active"?"selected":""} onClick={()=>setTab("active")}>Active ({counts.active})</button><button className={tab==="verify"?"selected":""} onClick={()=>setTab("verify")}>Verify ({counts.verify})</button></div></div>
    <div className="admin-table"><div className="table-head"><span>ISSUE</span><span>PRIORITY</span><span>STATUS</span><span>REPORTED</span><span/></div>{list.sort((a,b)=>b.priorityScore-a.priorityScore).map(i=><button className="table-row" key={i.id} onClick={()=>onOpen(i)}><span className="table-issue"><b>{i.title}</b><small>{i.id} · {i.area}</small></span><span><span className={`priority-pill ${i.priorityScore>=4?"high":""}`}>{i.priorityScore}/5</span></span><span><StatusBadge status={i.status}/></span><span className="table-date">{fmtDate(i.createdAt)}</span><ChevronRight size={16}/></button>)}{!list.length&&<EmptyState title="Queue is clear" text="No issues in this view right now."/>}</div>
  </div>;
}
function PilotAdminPage({issues,incidents,areas,onOpenIncident,onLinkDuplicate,onReset,onSaveAreas}) {
  const [areaFilter,setAreaFilter]=useState("all");
  const [categoryFilter,setCategoryFilter]=useState("all");
  const [statusFilter,setStatusFilter]=useState("active");
  const [search,setSearch]=useState("");
  const [areaDraft,setAreaDraft]=useState(areas);
  useEffect(()=>setAreaDraft(areas),[areas]);
  const list=incidents.filter(g=>{
    const text=`${g.head.title} ${g.area} ${g.pilotArea} ${g.id} ${g.reports.map(r=>r.id).join(" ")}`.toLowerCase();
    const active=!['verified_resolved','rejected'].includes(g.status);
    return (areaFilter==="all"||g.pilotAreaId===areaFilter) &&
      (categoryFilter==="all"||g.category===categoryFilter) &&
      (statusFilter==="all"||(statusFilter==="active"&&active)||(statusFilter===g.status)) &&
      text.includes(search.toLowerCase());
  }).sort((a,b)=>b.priorityScore-a.priorityScore);
  const activeCount=incidents.filter(g=>!['verified_resolved','rejected'].includes(g.status)).length;
  const waitingCount=incidents.filter(g=>g.status==="awaiting_verification").length;
  const possibleDuplicates=[];
  for(let i=0;i<incidents.length;i++) for(let j=i+1;j<incidents.length;j++) {
    const left=incidents[i],right=incidents[j];
    if(left.category!==right.category||left.id===right.id) continue;
    const distance=distanceMeters(left.head,right.head);
    if(distance>MATCH_RADIUS_METERS&&distance<=100) possibleDuplicates.push({left,right,distance});
  }
  const byArea=list.reduce((map,g)=>{const key=g.pilotArea||"Configurable demo pilot area";(map[key] ||= []).push(g);return map;},{});
  const categoryLabel=id=>categories.find(c=>c.id===id)?.label||id;
  const saveAreas=()=>{
    const clean=areaDraft.map(a=>({...a,name:a.name.trim(),localities:a.localities.map(x=>x.trim()).filter(Boolean)})).filter(a=>a.name);
    onSaveAreas(clean);
  };
  return <div className="page-enter">
    <SectionTitle eyebrow="VIJAYAWADA · FICTIONAL HACKATHON DEMO" title="Pilot area work queue." description="Configurable demo pilot areas only. These groupings are not official VMC zones or ward boundaries." action={<button className="btn-outline" onClick={onReset}><RotateCcw size={14}/> Reset demo data</button>}/>
    <div className="demo-notice"><CircleAlert size={16}/><span>Demo accounts, sample reports, coordinates and department assignments are fictional. No live VMC integration or municipal authorization is represented.</span></div>
    <div className="stat-grid three"><StatCard label="Open incidents" value={activeCount} change="Consolidated work items" icon={ClipboardList}/><StatCard label="Awaiting citizen confirmation" value={waitingCount} change="Admin evidence is attached" icon={ShieldCheck} tone="amber"/><StatCard label="Citizen reports" value={issues.length} change="Original reports are preserved" icon={Users} tone="green"/></div>
    <div className="admin-filter-bar"><div className="search-field"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search incidents, areas or complaint IDs"/></div><select aria-label="Pilot area filter" value={areaFilter} onChange={e=>setAreaFilter(e.target.value)}><option value="all">All pilot areas</option>{areas.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><select aria-label="Category filter" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select><select aria-label="Status filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active incidents</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
    {Object.entries(byArea).length ? Object.entries(byArea).map(([areaName,areaGroups])=>{
      const byCategory=areaGroups.reduce((map,g)=>{(map[g.category] ||= []).push(g);return map;},{});
      return <section className="pilot-area-section" key={areaName}><div className="pilot-area-heading"><div><div className="eyebrow">PILOT ZONE / AREA</div><h2>{areaName}</h2></div><span className="count-chip">{areaGroups.length} incidents</span></div>
        {Object.entries(byCategory).map(([category,categoryGroups])=><div className="pilot-category-section" key={category}><h3>{categoryLabel(category)} <small>{categoryGroups.length} incident{categoryGroups.length===1?"":"s"}</small></h3>
          <div className="incident-card-grid">{categoryGroups.map(g=><button className="incident-card" key={g.id} onClick={()=>onOpenIncident(g)}>
            <div className="incident-card-head"><span className="issue-id">{g.id}</span><StatusBadge status={g.status}/></div>
            <h4>{g.head.title}</h4><p className="incident-location">{g.area} · {Number(g.lat).toFixed(5)}, {Number(g.lng).toFixed(5)}</p>
            <div className="incident-photos">{g.reports.filter(r=>r.photo).slice(0,4).map(r=><img key={r.id} src={r.photo} alt={`Photo for ${r.id}`}/>)}{g.reports.length>4&&<span>+{g.reports.length-4}</span>}</div>
            <div className="incident-facts"><span><Users size={14}/>{g.reporters.length} citizens · {g.reports.length} reports</span><b className={`priority-pill ${g.priorityScore>=4?"high":""}`}>P {g.priorityScore.toFixed(1)}</b></div>
            <div className="incident-facts"><span>First {new Date(g.firstReportedAt).toLocaleString()}</span></div><div className="incident-facts"><span>Last {new Date(g.lastReportedAt).toLocaleString()}</span></div>
            <div className="incident-foot"><span>{g.department}</span><span>Open incident <ArrowRight size={14}/></span></div>
          </button>)}</div>
        </div>)}
      </section>;
    }) : <EmptyState title="No incidents match these filters" text="Try another area, category or status."/>}
    {!!possibleDuplicates.length&&<section className="possible-duplicates"><div className="section-head"><div><div className="eyebrow">ADMIN REVIEW</div><h2>Possible nearby duplicates</h2><p>Same category, 25–100 metres apart. These reports are not merged automatically.</p></div><span className="count-chip">{possibleDuplicates.length} to review</span></div>
      {possibleDuplicates.slice(0,8).map(({left,right,distance})=><div className="possible-duplicate-row" key={`${left.id}-${right.id}`}><div><b>{left.pilotArea} · {categoryLabel(left.category)}</b><span>{left.head.id} ({left.area}) and {right.head.id} ({right.area}) · {Math.round(distance)} m apart</span></div><button className="btn-outline" onClick={()=>onLinkDuplicate(left,right)}>Link to {left.id}</button></div>)}
    </section>}
    <details className="area-config"><summary><span><b>Edit pilot-area configuration</b><small>These are editable demonstration groupings, not official municipal boundaries.</small></span><ChevronDown size={16}/></summary>
      <div className="area-config-list">{areaDraft.map((area,index)=><div className="area-config-row" key={area.id}><label>Area name<input value={area.name} onChange={e=>setAreaDraft(prev=>prev.map((x,i)=>i===index?{...x,name:e.target.value}:x))}/></label><label>Localities, comma separated<input value={area.localities.join(", ")} onChange={e=>setAreaDraft(prev=>prev.map((x,i)=>i===index?{...x,localities:e.target.value.split(",")}:x))}/></label></div>)}
        <div className="area-config-actions"><button className="btn-outline" onClick={()=>setAreaDraft(prev=>[...prev,{id:`pilot-${Date.now()}`,name:"New demo pilot area",localities:["Locality"]}])}><Plus size={14}/> Add pilot area</button><button className="btn-primary" onClick={saveAreas}>Save area configuration</button></div>
      </div>
    </details>
  </div>;
}
function IncidentDetail({incident,onBack,onUpdate,onResolve,notify}) {
  const [department,setDepartment]=useState(incident.department||departmentName(incident.category));
  const [status,setStatus]=useState(incident.status);
  const [repairPhoto,setRepairPhoto]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setDepartment(incident.department||departmentName(incident.category));setStatus(incident.status);},[incident.department,incident.status,incident.category]);
  const saveStatus=()=>onUpdate(incident,status,`Incident status updated to ${statusLabels[status]||status}.`,{department});
  const resolve=async()=>{setBusy(true);try{await onResolve(incident,repairPhoto,department);}catch(e){notify(e.message||"Could not resolve incident.");}finally{setBusy(false);}};
  return <div className="page-enter"><button className="back-link" onClick={onBack}><ChevronLeft size={16}/> Back to pilot area queue</button>
    <SectionTitle eyebrow={`${incident.pilotArea} · ${categories.find(c=>c.id===incident.category)?.label||incident.category}`} title={incident.head.title} description={`${incident.id} · ${incident.reports.length} linked citizen reports from ${incident.reporters.length} citizens`}/>
    <div className="incident-detail-layout"><div className="incident-detail-main">
      <div className="incident-map"><MapContainer center={[incident.lat,incident.lng]} zoom={17} scrollWheelZoom style={{height:"100%",width:"100%"}}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><Marker position={[incident.lat,incident.lng]} icon={makeMarker(incident)}/></MapContainer></div>
      <div className="incident-location-detail"><MapPin size={16}/><span>{incident.area} · {Number(incident.lat).toFixed(6)}, {Number(incident.lng).toFixed(6)}</span><StatusBadge status={incident.status}/></div>
      <div className="detail-section"><div className="eyebrow">LINKED CITIZEN REPORTS</div><h2>One incident · every original report</h2><div className="linked-report-list">{incident.reports.map(r=><article className="linked-report" key={r.id}><div className="linked-report-copy"><b>{r.id} · {r.title}</b><span>{r.reporterName} · {new Date(r.createdAt).toLocaleString()}</span><span>{r.locationSource==="manual"?"Manually entered location":"GPS location"}{r.locationAccuracy?` · ±${Math.round(r.locationAccuracy)} m accuracy`:""}</span><p>{r.description}</p></div>{r.photo&&<img src={r.photo} alt={`Citizen report ${r.id}`}/>}</article>)}</div></div>
      {(incident.reports.find(r=>r.afterPhoto))&&<div className="verify-panel"><div className="verify-heading"><ShieldCheck size={20}/><div><b>Resolved by admin with evidence</b><p>Administrator evidence and citizen confirmation are recorded separately.</p></div></div><p>Resolved {new Date(incident.reports.find(r=>r.incidentResolvedAt||r.resolvedAt)?.incidentResolvedAt||incident.reports.find(r=>r.resolvedAt)?.resolvedAt).toLocaleString()} by {incident.reports.find(r=>r.incidentResolvedBy||r.resolvedBy)?.incidentResolvedBy||incident.reports.find(r=>r.resolvedBy)?.resolvedBy||"Demo Ward Admin"}.</p><img className="after-image" src={incident.reports.find(r=>r.afterPhoto)?.afterPhoto} alt="Shared incident repair evidence"/></div>}
    </div><aside className="incident-detail-side"><div className="side-panel"><div className="eyebrow">INCIDENT SUMMARY</div><div className="detail-field"><span>Category</span><b>{categories.find(c=>c.id===incident.category)?.label||incident.category}</b></div><div className="detail-field"><span>Area</span><b>{incident.area}</b></div><div className="detail-field"><span>Citizens reporting</span><b>{incident.reporters.length}</b></div><div className="detail-field"><span>First reported</span><b>{new Date(incident.firstReportedAt).toLocaleString()}</b></div><div className="detail-field"><span>Last reported</span><b>{new Date(incident.lastReportedAt).toLocaleString()}</b></div><div className="detail-field"><span>Priority</span><b>{incident.priorityScore.toFixed(1)} / 5</b></div><div className="detail-field"><span>Department</span><b>{incident.department}</b></div></div>
      <div className="side-panel admin-controls"><div className="eyebrow">ADMIN CONTROLS · DEMO</div><label>Assign responsibility</label><select value={department} onChange={e=>setDepartment(e.target.value)}>{departments.map(d=><option key={d.id} value={d.name}>{d.name}</option>)}</select><label>Current incident status</label><select value={status} onChange={e=>setStatus(e.target.value)}>{Object.entries(statusLabels).filter(([k])=>k!=="verified_resolved").map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button className="btn-outline full" onClick={saveStatus}>Save assignment and status</button><label>One repair-evidence photograph</label><label className="upload-mini">{repairPhoto?<img src={repairPhoto} alt="Repair evidence preview"/>:<><UploadCloud size={17}/> Add repair evidence</>}<input type="file" accept="image/*" onChange={e=>readImage(e.target.files?.[0],(photo,at)=>setRepairPhoto(photo))}/></label><button className="btn-primary full" disabled={busy||!repairPhoto} onClick={resolve}>{busy?"Resolving incident…":"Resolve incident once"}</button><p className="admin-help">This action updates the incident and every linked complaint with one shared timestamp, administrator identity and repair photo.</p></div>
    </aside></div>
  </div>;
}
function SuccessPage({issue,onTrack,onReport}) {
  return <div className="success-page page-enter"><div className="success-card"><div className="success-mark"><Check size={30}/></div><div className="eyebrow">COMPLAINT SUBMITTED</div><h1>Thank you for speaking up.</h1><p>Your report has been saved. Keep this unique ID to follow its progress.</p><div className="success-id">{issue?.id||"Complaint saved"}</div><StatusBadge status="submitted"/><div className="success-actions"><button className="btn-primary" onClick={onTrack}>Track my complaints <ArrowRight size={15}/></button><button className="btn-outline" onClick={onReport}>Raise another complaint</button></div></div></div>;
}
function AnalyticsPage({issues,stats}) {
  const byCategory=categories.map(c=>({name:c.label.split(" ")[0],reports:issues.filter(i=>i.category===c.id).length}));
  const byStatus=Object.entries(statusLabels).map(([key,name])=>({name,reports:issues.filter(i=>i.status===key).length})).filter(x=>x.reports);
  const rate=stats.total?Math.round(stats.verified/stats.total*100):0;
  return <div className="page-enter">
    <SectionTitle eyebrow="COMMUNITY INSIGHTS" title="A more informed neighborhood." description="A transparent snapshot of reported issues and verified outcomes."/>
    <div className="stat-grid three"><StatCard label="Reports received" value={stats.total} change="All time" icon={ClipboardList}/><StatCard label="Verified resolution rate" value={`${rate}%`} change="Citizen-confirmed fixes" icon={ShieldCheck} tone="green"/><StatCard label="Active issues" value={stats.active} change="Currently open" icon={Activity} tone="amber"/></div>
    <div className="chart-grid"><div className="chart-card"><div className="chart-title"><div><div className="eyebrow">BY CATEGORY</div><h3>What the community reports.</h3></div></div><div className="bar-list">{byCategory.map(x=><div className="bar-item" key={x.name}><div><span>{x.name}</span><b>{x.reports}</b></div><div className="bar-track"><i style={{width:`${Math.max(3,stats.total?x.reports/stats.total*100:0)}%`}}/></div></div>)}</div></div><div className="chart-card"><div className="eyebrow">STATUS BREAKDOWN</div><h3>Where things stand.</h3><div className="status-breakdown">{byStatus.map((x,i)=><div className="status-line" key={x.name}><span className={`status-swatch sw-${i%5}`}/><span>{x.name}</span><b>{x.reports}</b></div>)}</div><div className="insight-callout"><Sparkles size={16}/><span>Resolution figures only count issues confirmed by citizens.</span></div></div></div>
  </div>;
}
function CivicReportModal({onClose,onSubmit,notify,areas}) {
  const firstArea=areas[0];
  const [form,setForm]=useState({title:"",description:"",category:"",severity:3,safetyRisk:3,affectedLevel:3,area:firstArea?.localities?.[0]||"",pilotAreaId:firstArea?.id||"",pilotArea:firstArea?.name||"",lat:16.5063,lng:80.6485,locationSource:"manual",locationAccuracy:null,locationCapturedAt:null,photo:"",photoSelectedAt:null});
  const [busy,setBusy]=useState(false);
  const [locating,setLocating]=useState(false);
  const set=(key,value)=>setForm(old=>({...old,[key]:value}));
  const changeArea=id=>{const area=areas.find(a=>a.id===id);setForm(old=>({...old,pilotAreaId:id,pilotArea:area?.name||"",area:area?.localities?.[0]||""}));};
  const manualCoordinate=(key,value)=>setForm(old=>({...old,[key]:value,locationSource:"manual",locationAccuracy:null,locationCapturedAt:null}));
  const captureLocation=()=>{
    if(!navigator.geolocation){notify("GPS is unavailable here. Enter the coordinates manually.");return;}
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position=>{
      const capturedAt=Date.now();
      setForm(old=>({...old,lat:position.coords.latitude,lng:position.coords.longitude,locationSource:"gps",locationAccuracy:position.coords.accuracy,locationCapturedAt:capturedAt}));
      setLocating(false);notify("GPS location captured. Review the coordinates before submitting.");
    },()=>{setLocating(false);setForm(old=>({...old,locationSource:"manual",locationAccuracy:null,locationCapturedAt:null}));notify("GPS permission or signal unavailable. Enter a location manually.");},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  };
  const submit=async e=>{
    e.preventDefault();
    if(!form.category)return notify("Choose a complaint category.");
    if(!form.title.trim()||!form.description.trim()||!form.area.trim()||!Number.isFinite(Number(form.lat))||!Number.isFinite(Number(form.lng)))return notify("Complete the title, description, locality and coordinates.");
    setBusy(true);try{await onSubmit({...form,lat:Number(form.lat),lng:Number(form.lng)});}catch(err){notify(err.message||"Could not submit complaint.");}finally{setBusy(false);}
  };
  return <Modal onClose={onClose} wide><div className="modal-head"><div><div className="eyebrow">RAISE A COMPLAINT</div><h2>Report a local issue.</h2><p>Category is required. Location and photos help reviewers identify an incident.</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><form className="report-form" onSubmit={submit}>
    <label>Short title<input required maxLength="90" value={form.title} onChange={e=>set("title",e.target.value)} placeholder="e.g. Pothole beside the college entrance"/></label>
    <div className="form-two"><label>Category <span className="required-mark">Required</span><select required value={form.category} onChange={e=>set("category",e.target.value)}><option value="">Choose a category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label>Pilot zone / area<select required value={form.pilotAreaId} onChange={e=>changeArea(e.target.value)}><option value="">Choose a demo pilot area</option>{areas.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></div>
    <label>Locality / landmark<input required value={form.area} onChange={e=>set("area",e.target.value)} placeholder="Choose or enter locality, such as PSCMRCET"/></label>
    <label>Description<textarea required rows="3" maxLength="1200" value={form.description} onChange={e=>set("description",e.target.value)} placeholder="Describe what is happening and how it affects people."/></label>
    <div className="form-three">{[["severity","Severity"],["safetyRisk","Safety risk"],["affectedLevel","People affected"]].map(([key,label])=><label key={key}>{label}<select value={form[key]} onChange={e=>set(key,Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label>)}</div>
    <div className="location-block"><div className="location-heading"><div><b>Complaint location</b><small>{form.locationSource==="gps"?`GPS · accuracy ±${Math.round(form.locationAccuracy||0)} m`:"Manual entry · approximate example coordinates until edited"}</small></div><button type="button" className="btn-outline" onClick={captureLocation} disabled={locating}><LocateFixed size={15}/>{locating?"Finding location…":"Use current GPS location"}</button></div><div className="form-two"><label>Latitude<input required type="number" step="any" value={form.lat} onChange={e=>manualCoordinate("lat",e.target.value)}/></label><label>Longitude<input required type="number" step="any" value={form.lng} onChange={e=>manualCoordinate("lng",e.target.value)}/></label></div><p>GPS may be unavailable or imprecise. Manual coordinates are clearly recorded as manually entered.</p></div>
    <div className="photo-input-section"><b>Photograph <small>Optional, but useful evidence</small></b><div className="photo-input-buttons"><label className="btn-outline"><Camera size={16}/> Capture with camera<input type="file" accept="image/*" capture="environment" onChange={e=>readImage(e.target.files?.[0],(photo,at)=>setForm(old=>({...old,photo,photoSelectedAt:at})))}/></label><label className="btn-outline"><UploadCloud size={16}/> Choose from gallery<input type="file" accept="image/*" onChange={e=>readImage(e.target.files?.[0],(photo,at)=>setForm(old=>({...old,photo,photoSelectedAt:at})))}/></label></div>{form.photo&&<div className="photo-preview-row"><img src={form.photo} alt="Selected complaint photograph"/><div><b>Photo ready</b><span>Selected in app: {new Date(form.photoSelectedAt).toLocaleString()}</span><button type="button" className="text-link" onClick={()=>setForm(old=>({...old,photo:"",photoSelectedAt:null}))}>Remove photo</button></div></div>}<small className="metadata-note">Photo selection time is recorded by this app; it is not a verified or tamper-proof camera timestamp.</small></div>
    <div className="metadata-note">Submission time is recorded separately when you submit. GPS and photo metadata describe the information captured by this app and are not represented as tamper-proof.</div>
    <div className="modal-actions"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy?"Submitting…":"Submit complaint"}<ArrowRight size={16}/></button></div>
  </form></Modal>;
}
function ReportModal({onClose,onSubmit,notify}) {
  const [form,setForm]=useState({title:"",description:"",category:"roads",severity:3,safetyRisk:3,affectedLevel:3,area:"Central District",lat:17.385,lng:78.486,photo:""});
  const [busy,setBusy]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const submit=async e=>{e.preventDefault();if(!form.title.trim()||!form.description.trim())return notify("Add a title and description.");setBusy(true);try{await onSubmit(form);}catch(err){notify(err.message||"Could not submit report.");}finally{setBusy(false);}};
  return <Modal onClose={onClose} wide><div className="modal-head"><div><div className="eyebrow">MAKE A DIFFERENCE</div><h2>Report a local issue.</h2><p>Clear details help the right people take action.</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><form className="report-form" onSubmit={submit}>
    <label>What needs attention?<input required value={form.title} onChange={e=>set("title",e.target.value)} placeholder="e.g. Pothole near the school crossing"/></label>
    <div className="form-two"><label>Category<select value={form.category} onChange={e=>set("category",e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label>Neighborhood<input value={form.area} onChange={e=>set("area",e.target.value)} placeholder="Area or landmark"/></label></div>
    <label>Describe the issue<textarea required rows="3" value={form.description} onChange={e=>set("description",e.target.value)} placeholder="What happened? How does it affect people?"/></label>
    <div className="form-three">{[["severity","Severity"],["safetyRisk","Safety risk"],["affectedLevel","People affected"]].map(([k,l])=><label key={k}>{l}<select value={form[k]} onChange={e=>set(k,Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label>)}</div>
    <div className="form-two"><label>Latitude<input type="number" step="any" value={form.lat} onChange={e=>set("lat",Number(e.target.value))}/></label><label>Longitude<input type="number" step="any" value={form.lng} onChange={e=>set("lng",Number(e.target.value))}/></label></div>
    <label className="upload-box">{form.photo?<img src={form.photo} alt="Report preview"/>:<><UploadCloud size={22}/><b>Add a photo</b><span>JPEG or PNG · Keep personal details out of the frame</span></>}<input type="file" accept="image/*" onChange={e=>readImage(e.target.files?.[0],v=>set("photo",v))}/></label>
    <div className="score-preview"><Sparkles size={16}/><span>Priority scoring will be calculated automatically from severity, safety, impact and waiting time.</span></div>
    <div className="modal-actions"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy?"Submitting...":"Submit report"} <ArrowRight size={16}/></button></div>
  </form></Modal>;
}
function AuthModal({mode,setMode,busy,onClose,onSubmit,onDemo}) {
  const [name,setName]=useState("");const [email,setEmail]=useState("");const [password,setPassword]=useState("");
  return <Modal onClose={onClose}><div className="modal-head"><div><div className="eyebrow">WELCOME TO CIVICPULSE</div><h2>{mode==="login"?"Good to see you.":"Join your community."}</h2><p>{mode==="login"?"Sign in to follow the issues that matter.":"Create an account to report and track local issues. Registration creates a citizen account only."}</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><form className="report-form" onSubmit={e=>{e.preventDefault();onSubmit(email,password,name);}}>{mode==="register"&&<label>Your name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label><button className="btn-primary full" disabled={busy}>{busy?"Please wait...":mode==="login"?"Sign in":"Create citizen account"}</button></form><div className="auth-divider">Simulated hackathon demo · not a municipal login</div><div className="demo-buttons"><button className="btn-outline" onClick={()=>onDemo("citizen")}>Demo Citizen</button><button className="btn-outline" onClick={()=>onDemo("admin")}>Demo Ward Admin</button></div><p className="auth-switch">{mode==="login"?"New to CivicPulse?":"Already have an account?"} <button onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Create an account":"Sign in"}</button></p></Modal>;
}
function NotificationsModal({items,onClose,onRead}) {useEffect(()=>onRead(),[]);return <Modal onClose={onClose}><div className="modal-head"><div><div className="eyebrow">UPDATES</div><h2>Notifications</h2><p>Small updates. Meaningful progress.</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><div className="notification-list">{items.map(n=><div className="notification-item" key={n.id}><div className="notification-icon"><Bell size={16}/></div><div><b>{n.text}</b><span>{timeAgo(n.at)}</span></div></div>)}</div></Modal>;}
function ProfileModal({user,onClose,onRole,onLogout,onSignIn}) {return <Modal onClose={onClose}><div className="modal-head"><div><div className="eyebrow">YOUR ACCOUNT</div><h2>{user.name}</h2><p>{user.email||"Demo account"} · {user.role}</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><div className="profile-actions"><button className="btn-primary full" onClick={onSignIn}>Sign in / Create account</button><button className="btn-outline full" onClick={()=>{onRole("citizen");onClose();}}>Switch to citizen demo</button><button className="btn-outline full" onClick={()=>{onRole("admin");onClose();}}>Switch to admin demo</button><button className="btn-quiet full" onClick={onLogout}><LogOut size={15}/> Sign out</button></div></Modal>;}
function CivicProfileModal({user,onClose,onRole,onSwitchCitizen,onLogout,onSignIn}) {
  return <Modal onClose={onClose}><div className="modal-head"><div><div className="eyebrow">YOUR ACCOUNT</div><h2>{user.name}</h2><p>{user.email||"Demo account"} · {user.role}{user.simulated?" · simulated demo":""}</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><div className="profile-actions"><button className="btn-primary full" onClick={onSignIn}>Sign in / Create account</button>{user.simulated&&user.role==="citizen"&&demoCitizens.filter(c=>c.uid!==user.uid).map(c=><button className="btn-outline full" key={c.uid} onClick={()=>{onSwitchCitizen(c);onClose();}}>Switch to Demo Citizen · {c.name}</button>)}<button className="btn-outline full" onClick={()=>{onRole("citizen");onClose();}}>Switch to Demo Citizen</button><button className="btn-outline full" onClick={()=>{onRole("admin");onClose();}}>Switch to Demo Ward Admin</button><button className="btn-quiet full" onClick={onLogout}><LogOut size={15}/> Sign out</button></div></Modal>;
}
function HelpModal({onClose}) {return <Modal onClose={onClose}><div className="modal-head"><div><div className="eyebrow">QUICK GUIDE</div><h2>How CivicPulse works.</h2><p>One report can start a better outcome.</p></div><button className="icon-btn" onClick={onClose}><X/></button></div><div className="guide-list">{[["01","Report","Share what happened, where it happened and a photo if you have one."],["02","Prioritize","Reports are organized by safety, severity, impact and waiting time."],["03","Track","Follow reviews, assignments and progress updates."],["04","Verify","Review repair evidence and confirm whether the problem is fixed."]].map(x=><div key={x[0]}><span>{x[0]}</span><div><b>{x[1]}</b><p>{x[2]}</p></div></div>)}</div></Modal>;}
function Modal({children,onClose,wide=false}) {return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className={`modal ${wide?"modal-wide":""}`}>{children}</div></div>;}
function EmptyState({title,text}) {return <div className="empty-state"><div><Search size={23}/></div><b>{title}</b><p>{text}</p></div>;}
function readImage(file,callback) {if(!file)return;if(!file.type.startsWith("image/"))return;if(file.size>5*1024*1024){alert("Please choose an image smaller than 5 MB.");return;}const selectedAt=Date.now();const reader=new FileReader();reader.onload=()=>{const source=reader.result;const image=new Image();image.onload=()=>{try{const scale=Math.min(1,1600/Math.max(image.width,image.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);callback(canvas.toDataURL("image/jpeg",.82),selectedAt);}catch{callback(source,selectedAt);}};image.onerror=()=>callback(source,selectedAt);image.src=source;};reader.readAsDataURL(file);}

export default App;
