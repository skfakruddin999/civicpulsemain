export const categories = [
  { id: "roads", label: "Roads & potholes", icon: "Construction" },
  { id: "sanitation", label: "Garbage & sanitation", icon: "Trash2" },
  { id: "streetlights", label: "Streetlights", icon: "Lightbulb" },
  { id: "water", label: "Water & leakage", icon: "Droplets" },
  { id: "drainage", label: "Drainage", icon: "Waves" },
  { id: "public-space", label: "Public infrastructure", icon: "Building2" }
];

// These are editable demonstration groupings for the Vijayawada pilot, not official VMC boundaries.
export const pilotAreas = [
  { id: "kothapet", name: "Kothapet Pilot Area", localities: ["PSCMRCET", "Kothapet"] },
  { id: "vinchipeta", name: "Vinchipeta Pilot Area", localities: ["Vinchipeta", "Old Rajarajeswari Peta"] },
  { id: "one-town", name: "One Town Pilot Area", localities: ["One Town", "Kaleswara Rao Market"] }
];

export const departments = [
  { id: "roads", name: "Road Maintenance" },
  { id: "sanitation", name: "Sanitation" },
  { id: "electrical", name: "Electrical Services" },
  { id: "water", name: "Water & Drainage" },
  { id: "public-works", name: "Public Works" }
];

const now = Date.now();
const syntheticPhoto = (label, color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#eef1f6"/><rect x="24" y="24" width="592" height="312" rx="20" fill="${color}"/><path d="M80 266h480M110 226l88-70 72 44 78-96 76 62 78-33" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><text x="320" y="310" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" fill="#fff">${label}</text></svg>`)}`;

const potholePhotoA = syntheticPhoto("FICTIONAL DEMO · ROAD REPORT", "#64748b");
const potholePhotoB = syntheticPhoto("FICTIONAL DEMO · ROAD REPORT", "#52647d");
const potholePhotoC = syntheticPhoto("FICTIONAL DEMO · ROAD REPORT", "#718096");

export const seedIssues = [
  {
    id: "CP-3101", incidentId: "INC-CP-3101", title: "Pothole beside PSCMRCET entrance",
    description: "A deep pothole is affecting two-wheelers near the campus entrance.",
    category: "roads", severity: 5, safetyRisk: 5, affectedLevel: 4,
    lat: 16.5063, lng: 80.6485, locationAccuracy: 8, locationSource: "gps",
    area: "PSCMRCET", pilotAreaId: "kothapet", pilotArea: "Kothapet Pilot Area",
    status: "submitted", priorityScore: 4.8, supportCount: 0,
    reporterId: "demo-citizen-aarav", reporterName: "Aarav Mehta", department: "Road Maintenance",
    createdAt: now - 1000 * 60 * 60 * 30, submittedAt: now - 1000 * 60 * 60 * 30,
    photo: potholePhotoA, photoSelectedAt: now - 1000 * 60 * 60 * 30,
    verificationStatus: "not_started", synthetic: true,
    updates: [{ status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 30 }]
  },
  {
    id: "CP-3102", incidentId: "INC-CP-3101", title: "Road defect near the college gate",
    description: "The same road defect is difficult to see after dusk; reporting it for follow-up.",
    category: "roads", severity: 4, safetyRisk: 4, affectedLevel: 3,
    lat: 16.50636, lng: 80.64854, locationAccuracy: 12, locationSource: "gps",
    area: "PSCMRCET", pilotAreaId: "kothapet", pilotArea: "Kothapet Pilot Area",
    status: "submitted", priorityScore: 4.2, supportCount: 0,
    reporterId: "demo-citizen-meera", reporterName: "Meera Rao", department: "Road Maintenance",
    createdAt: now - 1000 * 60 * 60 * 18, submittedAt: now - 1000 * 60 * 60 * 18,
    photo: potholePhotoB, photoSelectedAt: now - 1000 * 60 * 60 * 18,
    verificationStatus: "not_started", synthetic: true,
    updates: [{ status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 18 }]
  },
  {
    id: "CP-3103", incidentId: "INC-CP-3101", title: "Pothole near PSCMRCET",
    description: "A third resident reports the pothole at the campus entrance.",
    category: "roads", severity: 5, safetyRisk: 4, affectedLevel: 4,
    lat: 16.50625, lng: 80.64858, locationAccuracy: 10, locationSource: "gps",
    area: "Kothapet", pilotAreaId: "kothapet", pilotArea: "Kothapet Pilot Area",
    status: "submitted", priorityScore: 4.5, supportCount: 0,
    reporterId: "demo-citizen-rohan", reporterName: "Rohan Kumar", department: "Road Maintenance",
    createdAt: now - 1000 * 60 * 60 * 7, submittedAt: now - 1000 * 60 * 60 * 7,
    photo: potholePhotoC, photoSelectedAt: now - 1000 * 60 * 60 * 7,
    verificationStatus: "not_started", synthetic: true,
    updates: [{ status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 7 }]
  },
  {
    id: "CP-3110", incidentId: "INC-CP-3110", title: "Blocked roadside drain",
    description: "Water is collecting by the footpath after rain near Vinchipeta.",
    category: "drainage", severity: 4, safetyRisk: 3, affectedLevel: 4,
    lat: 16.5194, lng: 80.6228, locationAccuracy: null, locationSource: "manual",
    area: "Vinchipeta", pilotAreaId: "vinchipeta", pilotArea: "Vinchipeta Pilot Area",
    status: "in_progress", priorityScore: 3.9, supportCount: 0,
    reporterId: "demo-citizen-aarav", reporterName: "Aarav Mehta", department: "Water & Drainage",
    createdAt: now - 1000 * 60 * 60 * 42, submittedAt: now - 1000 * 60 * 60 * 42,
    photo: syntheticPhoto("FICTIONAL DEMO · DRAINAGE REPORT", "#4d8296"),
    photoSelectedAt: now - 1000 * 60 * 60 * 42, verificationStatus: "not_started", synthetic: true,
    updates: [
      { status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 42 },
      { status: "in_progress", message: "Simulated assignment to a demo maintenance team.", at: now - 1000 * 60 * 60 * 12 }
    ]
  },
  {
    id: "CP-3111", incidentId: "INC-CP-3111", title: "Overflowing community waste point",
    description: "Waste is spilling onto the footpath near Kaleswara Rao Market.",
    category: "sanitation", severity: 3, safetyRisk: 2, affectedLevel: 4,
    lat: 16.5177, lng: 80.6243, locationAccuracy: null, locationSource: "manual",
    area: "Kaleswara Rao Market", pilotAreaId: "one-town", pilotArea: "One Town Pilot Area",
    status: "assigned", priorityScore: 3.3, supportCount: 0,
    reporterId: "demo-citizen-meera", reporterName: "Meera Rao", department: "Sanitation",
    createdAt: now - 1000 * 60 * 60 * 15, submittedAt: now - 1000 * 60 * 60 * 15,
    photo: syntheticPhoto("FICTIONAL DEMO · SANITATION REPORT", "#73864e"),
    photoSelectedAt: now - 1000 * 60 * 60 * 15, verificationStatus: "not_started", synthetic: true,
    updates: [
      { status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 15 },
      { status: "assigned", message: "Simulated assignment to the demo sanitation team.", at: now - 1000 * 60 * 60 * 9 }
    ]
  },
  {
    id: "CP-3112", incidentId: "INC-CP-3112", title: "Streetlight out on Kothapet lane",
    description: "A streetlight is not working on the lane beside the pilot area.",
    category: "streetlights", severity: 3, safetyRisk: 4, affectedLevel: 3,
    lat: 16.5049, lng: 80.6501, locationAccuracy: 15, locationSource: "gps",
    area: "Kothapet", pilotAreaId: "kothapet", pilotArea: "Kothapet Pilot Area",
    status: "awaiting_verification", priorityScore: 3.8, supportCount: 0,
    reporterId: "demo-citizen-rohan", reporterName: "Rohan Kumar", department: "Electrical Services",
    createdAt: now - 1000 * 60 * 60 * 24 * 2, submittedAt: now - 1000 * 60 * 60 * 24 * 2,
    photo: syntheticPhoto("FICTIONAL DEMO · STREETLIGHT REPORT", "#a5793f"),
    photoSelectedAt: now - 1000 * 60 * 60 * 24 * 2,
    afterPhoto: syntheticPhoto("FICTIONAL DEMO · REPAIR EVIDENCE", "#2e8b68"),
    verificationStatus: "pending", resolvedAt: now - 1000 * 60 * 60 * 3,
    resolvedBy: "Demo Ward Admin", resolutionType: "admin_evidence", synthetic: true,
    updates: [
      { status: "submitted", message: "Fictional demo report submitted by a resident.", at: now - 1000 * 60 * 60 * 24 * 2 },
      { status: "awaiting_verification", message: "Demo repair evidence uploaded; citizen confirmation is still separate.", at: now - 1000 * 60 * 60 * 3 }
    ]
  }
];
