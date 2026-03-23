import { useState, useRef, useEffect, useCallback } from "react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const HST_RATE = 0.13;
const CAPITAL_THRESHOLD = 2500;

const BUILDINGS = { condo:"899College", resi:"897College", comm:"871College" };

// ITC treatment: all three entities are recoverable (claim ITC from CRA)
// Condo 899 = ITC recoverable (commercial-like treatment per Excise Tax Act)
// Resi 897  = ITC recoverable
// Comm 871  = ITC recoverable
// All show: Expense line (pre-HST) + HST line (Input Tax Credit)

// ─── SPLIT RATIOS (from 2025F2026B working budget) ────────────────────────────
const SPLITS = {
  equal:        { condo:0.243689, resi:0.601009, comm:0.155301, label:"Sq Ft – Equal Split" },
  resi_weighted:{ condo:0.27975,  resi:0.689947, comm:0.030303, label:"Sq Ft – Resi Weighted" },
  hvac:         { condo:0.304068, resi:0.59462,  comm:0.101266, label:"HVAC Allocation" },
  suite:        { condo:0.205357, resi:0.794643, comm:0.0,      label:"Suite Split" },
  parking:      { condo:0.6429,   resi:0.3172,   comm:0.0399,   label:"Parking Garage" },
  property_tax: { condo:0.03944,  resi:0.579379, comm:0.381181, label:"Property Tax Allocation" },
  custom:       { condo:0,        resi:0,         comm:0,        label:"Custom Override" },
};

// ─── GL CODE TABLE ────────────────────────────────────────────────────────────
// Verified against ChartofAccounts03_23_2026.xlsx
// category: "SC" | "RM" | "UTIL" | "TAX" | "ADMIN"
const GL = [
  // ── SERVICE CONTRACTS ──────────────────────────────────────────────────────
  { id:"sc_snow",     cat:"SC", label:"Snow Removal",                   split:"equal",        commGL:"6200-1100", commName:"SC – Snow Removal",                   resiGL:"7000-4110", resiName:"Residential SC – Snow Removal",            condoGL:"6200-1100", condoName:"SC – Snow Removal" },
  { id:"sc_land",     cat:"SC", label:"Landscaping & Groundskeeping",   split:"resi_weighted",commGL:"6200-1200", commName:"SC – Landscaping & Groundskeeping",   resiGL:"7000-4120", resiName:"Residential SC – Landscaping",             condoGL:"6200-1200", condoName:"SC – Landscaping & Groundskeeping" },
  { id:"sc_janitor",  cat:"SC", label:"Janitorial / Cleaning Contract", split:"resi_weighted",commGL:"6200-2100", commName:"SC – Janitorial Services",            resiGL:"7000-4060", resiName:"Residential SC – Janitorial Services",     condoGL:"6200-2100", condoName:"SC – Janitorial Services" },
  { id:"sc_window",   cat:"SC", label:"Window Cleaning",                split:"resi_weighted",commGL:"6200-2300", commName:"SC – Window Cleaning",                resiGL:"7000-4100", resiName:"Residential SC – Window Cleaning",         condoGL:"6200-2300", condoName:"SC – Window Cleaning" },
  { id:"sc_pest",     cat:"SC", label:"Pest Control",                   split:"equal",        commGL:"6200-2400", commName:"SC – Pest Control",                   resiGL:"7000-4080", resiName:"Residential SC – Pest Control",            condoGL:"6200-2400", condoName:"SC – Pest Control" },
  { id:"sc_garbage",  cat:"SC", label:"Garbage / Waste Disposal",       split:"resi_weighted",commGL:"6200-2500", commName:"SC – Garbage Removal",                resiGL:"7000-4050", resiName:"Residential SC – Garbage Removal",         condoGL:"6200-2500", condoName:"SC – Garbage Removal" },
  { id:"sc_odour",    cat:"SC", label:"Odour Control",                  split:"resi_weighted",commGL:"6200-2500", commName:"SC – Garbage Removal",                resiGL:"7000-4050", resiName:"Residential SC – Garbage Removal",         condoGL:"6200-2500", condoName:"SC – Garbage Removal" },
  { id:"sc_carpet",   cat:"SC", label:"Hallway – Carpet / Dust Control",split:"suite",        commGL:"6200-2200", commName:"SC – Janitorial Supplies",            resiGL:"7000-4070", resiName:"Residential SC – Janitorial Supplies",     condoGL:"6200-2200", condoName:"SC – Janitorial Supplies" },
  { id:"sc_garage",   cat:"SC", label:"Garage Services",                split:"parking",      commGL:"6200-3700", commName:"SC – Garage Services",                resiGL:"7000-4010", resiName:"Residential SC – General Maintenance",     condoGL:"6200-3700", condoName:"SC – Garage Services" },
  { id:"sc_elevator", cat:"SC", label:"Elevator Maintenance",           split:"resi_weighted",commGL:"6200-4100", commName:"SC – Elevator Maintenance",           resiGL:"7000-4040", resiName:"Residential SC – Elevator Maintenance",    condoGL:"6200-4100", condoName:"SC – Elevator Maintenance" },
  { id:"sc_concierge",cat:"SC", label:"Concierge Services",             split:"resi_weighted",commGL:"6200-3105", commName:"SC – Concierge Services",             resiGL:"7000-4035", resiName:"Residential SC – Concierge Services",      condoGL:"6200-3105", condoName:"SC – Concierge Services" },
  { id:"sc_generator",cat:"SC", label:"Generator Maintenance",          split:"equal",        commGL:"6200-3400", commName:"SC – Generator Maintenance",          resiGL:"7000-4015", resiName:"Residential SC – Generator Maintenance",   condoGL:"6200-3400", condoName:"SC – Generator Maintenance" },
  { id:"sc_water",    cat:"SC", label:"Water / Sewer Treatment",        split:"equal",        commGL:"6200-3500", commName:"SC – Water & Sewer Treatment",        resiGL:"7000-4010", resiName:"Residential SC – General Maintenance",     condoGL:"6200-3500", condoName:"SC – Water & Sewer Treatment" },
  { id:"sc_security", cat:"SC", label:"Security / BAS Monitoring",      split:"equal",        commGL:"6200-3100", commName:"SC – Security Monitoring",            resiGL:"7000-4030", resiName:"Residential SC – Security Monitoring",     condoGL:"6200-3100", condoName:"SC – Security Monitoring" },
  { id:"sc_fire",     cat:"SC", label:"Fire Alarm Inspections",         split:"equal",        commGL:"6200-3200", commName:"SC – Fire Alarm Inspections",         resiGL:"7000-4090", resiName:"Residential SC – Fire Alarm Inspections",  condoGL:"6200-3200", condoName:"SC – Fire Alarm Inspections" },
  { id:"sc_roof",     cat:"SC", label:"Roof Anchor Inspections",        split:"resi_weighted",commGL:"6200-3600", commName:"SC – Roof Anchors",                  resiGL:"7000-4100", resiName:"Residential SC – Window Cleaning",         condoGL:"6200-3600", condoName:"SC – Roof Anchors" },
  { id:"sc_hvac",     cat:"SC", label:"HVAC Maintenance",               split:"hvac",         commGL:"6200-5100", commName:"SC – HVAC Maintenance",               resiGL:"7000-4020", resiName:"Residential SC – HVAC Maintenance",        condoGL:"6200-5100", condoName:"SC – HVAC Maintenance" },
  { id:"sc_genl",     cat:"SC", label:"General Maintenance Contract",   split:"equal",        commGL:"6200-3300", commName:"SC – General Maintenance",            resiGL:"7000-4010", resiName:"Residential SC – General Maintenance",     condoGL:"6200-3300", condoName:"SC – General Maintenance" },
  { id:"sc_internet", cat:"SC", label:"In-Suite Internet & Cable",      split:"suite",        commGL:"6300-3000", commName:"Utilities – Internet",                resiGL:"7000-2040", resiName:"Residential – Telephone line",             condoGL:"6300-3000", condoName:"Utilities – Internet" },
  { id:"sc_sitesuper",cat:"SC", label:"Site Super / Operator / Front Desk",split:"equal",     commGL:"6200-3300", commName:"SC – General Maintenance",            resiGL:"7000-4010", resiName:"Residential SC – General Maintenance",     condoGL:"6200-3300", condoName:"SC – General Maintenance" },
  // ── UTILITIES ──────────────────────────────────────────────────────────────
  { id:"ut_gas",      cat:"UTIL",label:"Gas",                           split:"hvac",         commGL:"6300-1000", commName:"Utilities – Gas",                     resiGL:"7000-2010", resiName:"Residential – Gas",                        condoGL:"6300-1000", condoName:"Utilities – Gas" },
  { id:"ut_hydro",    cat:"UTIL",label:"Hydro / Electricity",           split:"equal",        commGL:"6300-2000", commName:"Utilities – Hydro",                   resiGL:"7000-2020", resiName:"Residential – Hydro",                      condoGL:"6300-2000", condoName:"Utilities – Hydro" },
  { id:"ut_water",    cat:"UTIL",label:"Water & Sewage",                split:"equal",        commGL:"6300-5000", commName:"Utilities – Water and Sewage",        resiGL:"7000-2030", resiName:"Residential – Water & Sewage",             condoGL:"6300-5000", condoName:"Utilities – Water and Sewage" },
  // ── TAXES & INSURANCE ──────────────────────────────────────────────────────
  { id:"tx_ptax",     cat:"TAX", label:"Property Tax",                  split:"property_tax", commGL:"6500-1000", commName:"Property Tax",                        resiGL:"7000-1000", resiName:"Residential – Property Tax",               condoGL:"6500-1000", condoName:"Property Tax" },
  { id:"tx_ins",      cat:"TAX", label:"Insurance",                     split:"equal",        commGL:"6600-1000", commName:"Insurance",                           resiGL:"6600-1000", resiName:"Insurance",                                condoGL:"6600-1000", condoName:"Insurance" },
  // ── ADMIN / OTHER ──────────────────────────────────────────────────────────
  { id:"ad_mgmt",     cat:"ADMIN",label:"Property Management Fees",     split:"resi_weighted",commGL:"8600-1010", commName:"Property Management Fees",            resiGL:"8600-1010", resiName:"Property Management Fees",                 condoGL:"8600-1010", condoName:"Property Management Fees" },
  { id:"ad_bank",     cat:"ADMIN",label:"Bank Charges",                 split:"resi_weighted",commGL:"8300-1030", commName:"Bank Charges",                        resiGL:"8300-1030", resiName:"Bank Charges",                             condoGL:"8300-1030", condoName:"Bank Charges" },
  { id:"ad_events",   cat:"ADMIN",label:"Resident Events & Community",  split:"suite",        commGL:"8500-1015", commName:"Resident Events & Community Engagement",resiGL:"7000-3120",resiName:"Residential R&M – Amenity Expenses",       condoGL:"8500-1015", condoName:"Resident Events & Community Engagement" },
  // ── R&M ────────────────────────────────────────────────────────────────────
  { id:"rm_ac",       cat:"RM",  label:"R&M – AC & Ventilation",        split:"hvac",         commGL:"6100-1000", commName:"R&M – AC & Ventilation",              resiGL:"7000-3010", resiName:"Residential R&M – AC & Ventilation",       condoGL:"6100-1000", condoName:"R&M – AC & Ventilation" },
  { id:"rm_hvac",     cat:"RM",  label:"R&M – HVAC",                    split:"hvac",         commGL:"6100-1100", commName:"R&M – HVAC",                          resiGL:"7000-3020", resiName:"Residential R&M – HVAC",                   condoGL:"6100-1100", condoName:"R&M – HVAC" },
  { id:"rm_elec",     cat:"RM",  label:"R&M – Electrical",              split:"equal",        commGL:"6100-2000", commName:"R&M – Electrical",                    resiGL:"7000-3030", resiName:"Residential R&M – Electrical",             condoGL:"6100-2000", condoName:"R&M – Electrical" },
  { id:"rm_plumb",    cat:"RM",  label:"R&M – Plumbing",                split:"equal",        commGL:"6100-2300", commName:"R&M – Plumbing",                      resiGL:"7000-3060", resiName:"Residential R&M – Plumbing",               condoGL:"6100-2300", condoName:"R&M – Plumbing" },
  { id:"rm_elev",     cat:"RM",  label:"R&M – Elevator (Breakdown)",    split:"resi_weighted",commGL:"6100-2100", commName:"R&M – Elevator",                      resiGL:"7000-3040", resiName:"Residential R&M – Elevator",               condoGL:"6100-2100", condoName:"R&M – Elevator" },
  { id:"rm_fire",     cat:"RM",  label:"R&M – Fire Systems",            split:"equal",        commGL:"6100-3100", commName:"R&M – Fire Systems",                  resiGL:"7000-3090", resiName:"Residential R&M – Fire Systems",           condoGL:"6100-3100", condoName:"R&M – Fire Systems" },
  { id:"rm_ext",      cat:"RM",  label:"R&M – Exterior / Roof",         split:"equal",        commGL:"6100-2200", commName:"R&M – Exterior/Roof",                 resiGL:"7000-3050", resiName:"Residential R&M – Exterior/Roof",          condoGL:"6100-2200", condoName:"R&M – Exterior/Roof" },
  { id:"rm_carpet",   cat:"RM",  label:"R&M – Carpet, Mats, Floors",    split:"equal",        commGL:"6100-2400", commName:"R&M – Carpet, Mats, Floors",          resiGL:"7000-3070", resiName:"Residential R&M – Carpet, Mats, Floors",   condoGL:"6100-2400", condoName:"R&M – Carpet, Mats, Floors" },
  { id:"rm_locks",    cat:"RM",  label:"R&M – Locks & Other Structures",split:"equal",        commGL:"6100-2500", commName:"R&M – Locks, Other Structures",       resiGL:"7000-3080", resiName:"Residential R&M – Locks, Other Structures",condoGL:"6100-2500", condoName:"R&M – Locks, Other Structures" },
  { id:"rm_garage",   cat:"RM",  label:"R&M – Garage & Parking",        split:"parking",      commGL:"6100-2600", commName:"R&M – Garage and Parking",            resiGL:"7000-3085", resiName:"Residential R&M – Garage and Parking",     condoGL:"6100-2600", condoName:"R&M – Garage and Parking" },
  { id:"rm_misc",     cat:"RM",  label:"R&M – Misc. Repairs",           split:"equal",        commGL:"6100-3200", commName:"R&M – Misc. Repairs",                 resiGL:"7000-3200", resiName:"Residential R&M – Misc.",                  condoGL:"6100-3200", condoName:"R&M – Misc. Repairs" },
  { id:"rm_janitor",  cat:"RM",  label:"R&M – Extra Janitorial",        split:"resi_weighted",commGL:"6100-3220", commName:"R&M – Extra Janitorial Services",     resiGL:"7000-3130", resiName:"Residential – Extra Janitorial Services",  condoGL:"6100-3220", condoName:"R&M – Extra Janitorial Services" },
  { id:"rm_conc",     cat:"RM",  label:"R&M – Extra Concierge",         split:"resi_weighted",commGL:"6100-3230", commName:"R&M – Extra Concierge Services",      resiGL:"7000-3140", resiName:"Residential – Extra Concierge Services",   condoGL:"6100-3230", condoName:"R&M – Extra Concierge Services" },
  { id:"rm_supplies", cat:"RM",  label:"R&M – Cleaning Supplies",       split:"equal",        commGL:"6100-3200", commName:"R&M – Misc. Repairs",                 resiGL:"7000-3110", resiName:"Residential R&M – In-Suite Misc",          condoGL:"6100-3200", condoName:"R&M – Misc. Repairs" },
  { id:"rm_signage",  cat:"RM",  label:"R&M – Building Signage",        split:"equal",        commGL:"6100-3110", commName:"R&M – Building Signage",              resiGL:"7000-3100", resiName:"Residential R&M – Building Signage",       condoGL:"6100-3110", condoName:"R&M – Building Signage" },
  // ── CAPITAL / BALANCE SHEET ────────────────────────────────────────────────
  { id:"cap_after",   cat:"CAP", label:"After Service – Post-Construction Deficiency",split:"equal", commGL:"1850-1000",commName:"After Service – Post-Completion Deficiency", resiGL:"1850-1000",resiName:"After Service – Post-Completion Deficiency",condoGL:"1850-1000",condoName:"After Service – Post-Completion Deficiency" },
  { id:"cap_bldg",    cat:"CAP", label:"Building Improvement (Capital)",split:"equal",         commGL:"1700-1300", commName:"Buildings – Improvements",            resiGL:"1700-1300", resiName:"Buildings – Improvements",                 condoGL:"1700-1300", condoName:"Buildings – Improvements" },
];

// ─── VENDOR → GL MAPPING (from 2025GL actuals) ───────────────────────────────
const VENDORS = {
  "Diamond Landscaping":                      ["sc_snow","sc_land"],
  "Equity Commercial Builders Ltd.":          ["sc_snow","rm_misc"],
  "Silver Pine Landscaping Ltd.":             ["sc_land"],
  "GINKGO Sustainability Inc.":               ["sc_land"],
  "Pro-Bel Group Limited":                    ["sc_roof"],
  "Alter Cleaning Inc":                       ["sc_janitor"],
  "G & P Procleaners & General Contractors":  ["sc_window"],
  "Teraminix Canada Ltd":                     ["sc_pest"],
  "Orkin Canada Corporation":                 ["sc_pest","sc_odour"],
  "Local Janitorial Services (2007) Inc.":    ["sc_carpet"],
  "Olympic Dust Control":                     ["sc_carpet"],
  "Waste Connections of Canada Inc.":         ["sc_garbage"],
  "Capitol Carpet & Cleaning Services Inc.":  ["sc_garage"],
  "TK Elevator (Canada) Limited":             ["sc_elevator","rm_elev"],
  "TECHNICAL STANDARDS AND SAFETY AUTHORITY": ["sc_elevator"],
  "Elite Residential Concierge Services Inc.":["sc_concierge"],
  "LMR Power Systems Incorporated":           ["sc_generator"],
  "Judo Water Treatment Inc":                 ["sc_water","rm_plumb"],
  "Rogers":                                   ["sc_internet","sc_security"],
  "BELL CANADA":                              ["sc_security"],
  "Bond Securcom Inc.":                       ["sc_security","rm_locks"],
  "Applied Systems Technologies Inc":         ["sc_hvac","rm_hvac","rm_ac"],
  "Mircom / Gardia Industries Limited":       ["sc_fire","rm_fire"],
  "Roxborough Communities":                   ["sc_sitesuper"],
  "Harvey's Building Supplies (1987) Inc":    ["rm_supplies"],
  "Clifton Blake Asset Management Ltd":       ["rm_supplies","rm_ext","rm_plumb","ad_events"],
  "Access Door Automation":                   ["rm_locks"],
  "ZSD Electric Inc.":                        ["rm_elec"],
  "iPLUMB INC.":                              ["rm_plumb"],
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const f$ = (n) => isNaN(+n)||n==null ? "—" : (+n).toLocaleString("en-CA",{style:"currency",currency:"CAD"});
const fp = (n) => isNaN(+n)||n==null ? "—" : (+n*100).toFixed(2)+"%";
const CAT_COLOR  = { SC:"#2a7a50", RM:"#8a4010", UTIL:"#1a508a", TAX:"#5a308a", ADMIN:"#404880", CAP:"#8a1a1a" };
const CAT_LABEL  = { SC:"Service Contract", RM:"Repair & Maintenance", UTIL:"Utility", TAX:"Tax / Insurance", ADMIN:"Admin", CAP:"Capital / Balance Sheet" };
const INP = { background:"#111820", border:"1px solid #222e3c", borderRadius:6, color:"#ddd8cc", padding:"9px 12px", fontSize:13, width:"100%", outline:"none", transition:"border .15s", fontFamily:"inherit" };

export default function App() {
  const [role, setRole]         = useState("");          // "ap" | "pa"
  const [typeFilter, setTF]     = useState("all");       // "all" | "SC" | "RM"
  const [vendor, setVendor]     = useState("");
  const [suggs, setSuggs]       = useState([]);
  const [showS, setShowS]       = useState(false);
  const [glId, setGlId]         = useState("");
  const [amount, setAmount]     = useState("");
  const [hstIncl, setHstIncl]   = useState(true);
  const [override, setOverride] = useState(false);
  const [ovC, setOvC]           = useState("");
  const [ovR, setOvR]           = useState("");
  const [ovCm, setOvCm]         = useState("");
  const [result, setResult]     = useState(null);
  const [history, setHistory]   = useState([]);
  const [tab, setTab]           = useState("calc");
  // Capital alert modal
  const [showCapAlert, setShowCapAlert] = useState(false);
  const [capAlertData, setCapAlertData] = useState(null);

  const vendorRef = useRef(null);
  const suggRef   = useRef(null);

  // Close suggestions on outside click
  useEffect(() => {
    const h = (e) => {
      if (!suggRef.current?.contains(e.target) && !vendorRef.current?.contains(e.target))
        setShowS(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const selectedGL = GL.find(g => g.id === glId);

  // ── Visible GL list based on role + type filter ────────────────────────────
  const visibleGL = GL.filter(g => {
    if (role === "pa" && g.cat !== "RM" && g.cat !== "CAP") return false;
    if (typeFilter === "SC"  && g.cat !== "SC")  return false;
    if (typeFilter === "RM"  && g.cat !== "RM" && g.cat !== "CAP") return false;
    return true;
  });

  // ── Vendor autocomplete ────────────────────────────────────────────────────
  const onVendorChange = (v) => {
    setVendor(v);
    if (v.length < 2) { setSuggs([]); setShowS(false); return; }
    const q = v.toLowerCase();
    const m = Object.keys(VENDORS).filter(n => n.toLowerCase().includes(q));
    setSuggs(m); setShowS(m.length > 0);
  };

  const pickVendor = (vn) => {
    setVendor(vn); setShowS(false);
    const ids = VENDORS[vn] || [];
    const matched = ids.filter(id => visibleGL.some(g => g.id === id));
    if (matched.length === 1) setGlId(matched[0]);
    else { setGlId(""); }
  };

  // GL options: vendor-suggested first, then rest
  const vendorLinkedIds = (VENDORS[vendor] || []).filter(id => visibleGL.some(g => g.id === id));
  const glOptions = [
    ...visibleGL.filter(g => vendorLinkedIds.includes(g.id)),
    ...visibleGL.filter(g => !vendorLinkedIds.includes(g.id)),
  ];

  // ── Splits ────────────────────────────────────────────────────────────────
  const getSplits = useCallback(() => {
    if (!selectedGL) return null;
    if (override) {
      const c = parseFloat(ovC)/100, r = parseFloat(ovR)/100, cm = parseFloat(ovCm)/100;
      if ([c,r,cm].some(isNaN)) return null;
      return { condo:c, resi:r, comm:cm, label:"Custom Override" };
    }
    return SPLITS[selectedGL.split];
  }, [selectedGL, override, ovC, ovR, ovCm]);

  const rawAmt   = parseFloat(amount) || 0;
  const baseAmt  = hstIncl ? rawAmt / (1 + HST_RATE) : rawAmt;
  const ovSum    = (parseFloat(ovC)||0)+(parseFloat(ovR)||0)+(parseFloat(ovCm)||0);
  const canCalc  = glId && rawAmt > 0 && (!override || Math.abs(ovSum-100) < 0.01);

  // ── Run calculation (with capital check) ─────────────────────────────────
  const runCalc = () => {
    const splits = getSplits();
    if (!splits || !selectedGL) return;

    const condoBase = baseAmt * splits.condo;
    const resiBase  = baseAmt * splits.resi;
    const commBase  = baseAmt * splits.comm;

    const res = {
      vendor, glId, gl: selectedGL,
      rawAmt, baseAmt, hstIncl,
      splitLabel: splits.label,
      condo: { pct: splits.condo, base: condoBase, hst: condoBase * HST_RATE },
      resi:  { pct: splits.resi,  base: resiBase,  hst: resiBase  * HST_RATE },
      comm:  { pct: splits.comm,  base: commBase,  hst: commBase  * HST_RATE },
      ts: new Date().toLocaleString("en-CA"),
    };

    // Capital alert if pre-HST > $2,500 and it's not already a capital code
    if (baseAmt > CAPITAL_THRESHOLD && selectedGL.cat !== "CAP") {
      setCapAlertData(res);
      setShowCapAlert(true);
    } else {
      commitResult(res);
    }
  };

  const commitResult = (res) => {
    setResult(res);
    setHistory(h => [res, ...h.slice(0,29)]);
    setShowCapAlert(false);
    setCapAlertData(null);
  };

  const proceedAsCapital = (capType) => {
    const capGL = GL.find(g => g.id === (capType === "after" ? "cap_after" : "cap_bldg"));
    const res = { ...capAlertData, glId: capGL.id, gl: capGL };
    commitResult(res);
  };

  const reset = () => {
    setVendor(""); setGlId(""); setAmount("");
    setHstIncl(true); setOverride(false); setOvC(""); setOvR(""); setOvCm("");
    setResult(null); setShowCapAlert(false); setCapAlertData(null);
  };

  // ── Role gate ─────────────────────────────────────────────────────────────
  if (!role) return (
    <RoleGate onSelect={setRole} />
  );

  return (
    <div style={{minHeight:"100vh", background:"#0b0f15", fontFamily:"'Georgia', serif", color:"#ddd8cc"}}>
      <style>{`
        *{box-sizing:border-box}
        input:focus,select:focus{border-color:#c9a84c!important;box-shadow:0 0 0 2px rgba(201,168,76,.12)!important}
        ::placeholder{color:#334455}
        ::-webkit-scrollbar{width:5px} ::-webkit-scrollbar-thumb{background:#2a3040;border-radius:3px}
        .fade{animation:fd .2s ease} @keyframes fd{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
        .sug:hover{background:#1a2535!important}
        .pill:hover{opacity:.85}
      `}</style>

      {/* ── Header ── */}
      <div style={{background:"#0f1520", borderBottom:"1px solid #c9a84c1a", padding:"14px 24px", display:"flex", alignItems:"center", justifyContent:"space-between"}}>
        <div style={{display:"flex", alignItems:"center", gap:14}}>
          <button onClick={()=>setRole("")} style={{background:"transparent", border:"1px solid #222e3c", color:"#445", borderRadius:5, padding:"4px 10px", fontSize:10, cursor:"pointer", letterSpacing:1}}>◀ ROLE</button>
          <div>
            <div style={{color:"#c9a84c", fontSize:9, letterSpacing:4, textTransform:"uppercase", marginBottom:2}}>
              {role==="ap" ? "Accounts Payable — All Codes" : "Property Admin — R&M Codes"}
            </div>
            <div style={{color:"#e0d8c8", fontSize:17, fontWeight:"bold"}}>GL Invoice Split Calculator</div>
          </div>
        </div>
        <div style={{display:"flex", gap:6}}>
          {["calc","history"].map(t => (
            <button key={t} onClick={()=>setTab(t)} style={{background:tab===t?"#c9a84c18":"transparent", border:`1px solid ${tab===t?"#c9a84c44":"#222e3c"}`, color:tab===t?"#c9a84c":"#445", borderRadius:5, padding:"5px 12px", fontSize:10, cursor:"pointer", letterSpacing:1, textTransform:"uppercase"}}>
              {t==="calc"?"Calculator":`History${history.length?" ("+history.length+")":""}`}
            </button>
          ))}
        </div>
      </div>

      {/* ── Capital Alert Modal ── */}
      {showCapAlert && capAlertData && (
        <div style={{position:"fixed", inset:0, background:"rgba(0,0,0,.75)", zIndex:999, display:"flex", alignItems:"center", justifyContent:"center"}}>
          <div className="fade" style={{background:"#0f1520", border:"1px solid #8a1a1a88", borderRadius:10, padding:"28px 32px", maxWidth:500, width:"92%"}}>
            <div style={{color:"#f06060", fontSize:11, letterSpacing:3, textTransform:"uppercase", marginBottom:10}}>⚠ Capital Expense Alert</div>
            <div style={{color:"#ddd8cc", fontSize:15, fontWeight:"bold", marginBottom:6}}>
              Pre-HST amount is {f$(capAlertData.baseAmt)} — above the ${CAPITAL_THRESHOLD.toLocaleString()} threshold
            </div>
            <div style={{color:"#778", fontSize:12, lineHeight:1.7, marginBottom:20}}>
              Before posting as an operating expense, please confirm the nature of this work:
            </div>
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:16}}>
              <CapBtn
                title="After Service"
                sub="Post-construction deficiency on a development property under warranty"
                code="1850-1000"
                onClick={() => proceedAsCapital("after")}
                color="#8a4010"
              />
              <CapBtn
                title="Building Improvement"
                sub="Stable property — new install or full asset replacement (not a repair)"
                code="1700-1300"
                onClick={() => proceedAsCapital("bldg")}
                color="#1a508a"
              />
            </div>
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10}}>
              <button onClick={() => commitResult(capAlertData)}
                style={{background:"#1a2535", border:"1px solid #2a3a4a", color:"#aaa", borderRadius:6, padding:"9px", fontSize:11, cursor:"pointer", letterSpacing:1}}>
                No — This IS an Operating Expense, proceed as {capAlertData.gl.label}
              </button>
              <button onClick={() => { setShowCapAlert(false); setCapAlertData(null); }}
                style={{background:"transparent", border:"1px solid #2a3040", color:"#556", borderRadius:6, padding:"9px", fontSize:11, cursor:"pointer", letterSpacing:1}}>
                Cancel — Go back
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "history" ? (
        <HistoryTab history={history} />
      ) : (
        <div style={{maxWidth:980, margin:"0 auto", padding:"20px 16px", display:"grid", gridTemplateColumns:"380px 1fr", gap:18}}>

          {/* ── LEFT: INPUT ── */}
          <div>
            {/* Vendor */}
            <Sec title="Vendor / Payee">
              <div style={{position:"relative"}}>
                <input ref={vendorRef} value={vendor} onChange={e=>onVendorChange(e.target.value)}
                  onFocus={()=>vendor.length>=2&&setSuggs(Object.keys(VENDORS).filter(n=>n.toLowerCase().includes(vendor.toLowerCase())))||setShowS(suggs.length>0)}
                  placeholder="Start typing vendor name…" style={INP} autoComplete="off" />
                {showS && suggs.length > 0 && (
                  <div ref={suggRef} style={{position:"absolute", top:"100%", left:0, right:0, background:"#131c28", border:"1px solid #c9a84c33", borderTop:"none", borderRadius:"0 0 6px 6px", zIndex:50, maxHeight:200, overflowY:"auto"}}>
                    {suggs.map(v => (
                      <div key={v} className="sug" onMouseDown={()=>pickVendor(v)}
                        style={{padding:"8px 12px", cursor:"pointer", borderBottom:"1px solid #1a2535", transition:"background .1s"}}>
                        <div style={{color:"#ddd8cc", fontSize:12}}>{v}</div>
                        <div style={{color:"#445", fontSize:10, marginTop:1}}>
                          {(VENDORS[v]||[]).map(id=>GL.find(g=>g.id===id)?.label).filter(Boolean).slice(0,2).join(" · ")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Sec>

            {/* GL Account with type filter */}
            <Sec title="GL Account">
              {/* Filter pills — only show SC/RM toggle if AP role */}
              {role === "ap" && (
                <div style={{display:"flex", gap:6, marginBottom:10}}>
                  {[["all","All"],["SC","Service Contract"],["RM","R&M"]].map(([v,l])=>(
                    <button key={v} className="pill" onClick={()=>{setTF(v);setGlId("");}}
                      style={{background:typeFilter===v?"#c9a84c22":"#111820", border:`1px solid ${typeFilter===v?"#c9a84c66":"#222e3c"}`, color:typeFilter===v?"#c9a84c":"#445", borderRadius:4, padding:"4px 10px", fontSize:10, cursor:"pointer", letterSpacing:1, textTransform:"uppercase", transition:"all .15s"}}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
              <select value={glId} onChange={e=>{setGlId(e.target.value);setOverride(false);}} style={{...INP, background:"#111820"}}>
                <option value="">— Select account —</option>
                {vendorLinkedIds.length > 0 && (
                  <>
                    <optgroup label="▶ Suggested for this vendor">
                      {glOptions.filter(g=>vendorLinkedIds.includes(g.id)).map(g=>(
                        <option key={g.id} value={g.id}>[{g.cat}] {g.id.startsWith("cap")?"⚠ ":""}{g.label}</option>
                      ))}
                    </optgroup>
                    <optgroup label="─ All accounts">
                      {glOptions.filter(g=>!vendorLinkedIds.includes(g.id)).map(g=>(
                        <option key={g.id} value={g.id}>[{g.cat}] {g.label}</option>
                      ))}
                    </optgroup>
                  </>
                )}
                {vendorLinkedIds.length === 0 && glOptions.map(g=>(
                  <option key={g.id} value={g.id}>[{g.cat}] {g.label}</option>
                ))}
              </select>

              {/* GL preview card */}
              {selectedGL && (
                <div className="fade" style={{background:"#0d1520", border:"1px solid #1a2535", borderRadius:6, padding:"10px 12px", marginTop:6}}>
                  <div style={{display:"flex", alignItems:"center", gap:8, marginBottom:8}}>
                    <CatBadge cat={selectedGL.cat}/>
                    <span style={{color:"#556", fontSize:10}}>{SPLITS[selectedGL.split]?.label || "Custom"}</span>
                  </div>
                  <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6}}>
                    {[
                      {k:"condo", bldg:BUILDINGS.condo, gl:selectedGL.condoGL, name:selectedGL.condoName, c:"#4a8"},
                      {k:"resi",  bldg:BUILDINGS.resi,  gl:selectedGL.resiGL,  name:selectedGL.resiName,  c:"#4af"},
                      {k:"comm",  bldg:BUILDINGS.comm,  gl:selectedGL.commGL,  name:selectedGL.commName,  c:"#fa4"},
                    ].map(({k,bldg,gl,name,c})=>(
                      <div key={k} style={{background:"#111820", borderRadius:5, padding:"6px 8px", border:`1px solid ${c}1a`}}>
                        <div style={{color:c, fontSize:8, letterSpacing:2, marginBottom:2}}>{k.toUpperCase()}</div>
                        <div style={{color:"#ddd8cc", fontFamily:"monospace", fontSize:11, fontWeight:"bold"}}>{gl}</div>
                        <div style={{color:"#445", fontSize:9, marginTop:1, lineHeight:1.3}}>{name}</div>
                        <div style={{color:"#2a4a3a", fontSize:8, marginTop:2, fontFamily:"monospace"}}>{bldg}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6, marginTop:6}}>
                    {["condo","resi","comm"].map((k,i)=>{
                      const s = SPLITS[selectedGL.split]; const cs=["#4a8","#4af","#fa4"];
                      return <div key={k} style={{textAlign:"center", color:cs[i], fontSize:11, fontFamily:"monospace"}}>{fp(s?.[k]??0)}</div>;
                    })}
                  </div>
                </div>
              )}
            </Sec>

            {/* Amount */}
            <Sec title="Invoice Amount">
              <div style={{display:"grid", gridTemplateColumns:"1fr auto", gap:10, alignItems:"end"}}>
                <div>
                  <div style={{position:"relative"}}>
                    <span style={{position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", color:"#c9a84c", fontSize:14, pointerEvents:"none"}}>$</span>
                    <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"
                      style={{...INP, paddingLeft:26}} />
                  </div>
                  {rawAmt > 0 && <div style={{color:"#445", fontSize:11, marginTop:4}}>Pre-HST: {f$(baseAmt)}{baseAmt > CAPITAL_THRESHOLD ? <span style={{color:"#f08040", marginLeft:6}}>⚠ &gt;$2,500</span>:""}</div>}
                </div>
                <div style={{paddingBottom:2}}>
                  <label style={{display:"flex", alignItems:"center", gap:7, cursor:"pointer", color:"#889", fontSize:12, userSelect:"none"}}
                    onClick={()=>setHstIncl(!hstIncl)}>
                    <Toggle on={hstIncl}/> HST incl.
                  </label>
                </div>
              </div>
            </Sec>

            {/* Override */}
            {selectedGL && (
              <div style={{marginBottom:14}}>
                <button onClick={()=>{setOverride(!override);setOvC("");setOvR("");setOvCm("");}}
                  style={{width:"100%", background:override?"#1f1500":"transparent", border:`1px solid ${override?"#c9a84c44":"#222e3c"}`, color:override?"#c9a84c":"#445", borderRadius:6, padding:"7px", fontSize:10, cursor:"pointer", letterSpacing:2, textTransform:"uppercase"}}>
                  {override?"✕ Remove Override":"⚙  Override Split %"}
                </button>
                {override && (
                  <div className="fade" style={{background:"#130f00", border:"1px solid #c9a84c22", borderRadius:6, padding:12, marginTop:6}}>
                    <div style={{color:"#c9a84c55", fontSize:9, letterSpacing:2, marginBottom:8, textTransform:"uppercase"}}>Custom % (must total 100)</div>
                    <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8}}>
                      {[["Condo",ovC,setOvC,"#4a8"],["Resi",ovR,setOvR,"#4af"],["Comm",ovCm,setOvCm,"#fa4"]].map(([l,v,s,c])=>(
                        <div key={l}>
                          <div style={{color:c, fontSize:9, marginBottom:3}}>{l} %</div>
                          <input type="number" value={v} onChange={e=>s(e.target.value)} placeholder="0.00" style={{...INP, textAlign:"center", padding:"7px 4px"}}/>
                        </div>
                      ))}
                    </div>
                    <div style={{textAlign:"right", fontSize:11, marginTop:5, color:Math.abs(ovSum-100)<.01?"#4a8":"#f64"}}>
                      {ovSum.toFixed(2)}% {Math.abs(ovSum-100)<.01?"✓":"≠ 100"}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:8}}>
              <button onClick={runCalc} disabled={!canCalc}
                style={{background:"linear-gradient(135deg,#c9a84c,#9a7030)", border:"none", color:"#0f0f0f", fontFamily:"Georgia,serif", fontWeight:"bold", fontSize:13, padding:11, borderRadius:7, cursor:"pointer", letterSpacing:1, textTransform:"uppercase", opacity:canCalc?1:.35}}>
                Calculate
              </button>
              <button onClick={reset} style={{background:"transparent", border:"1px solid #1e2838", color:"#445", borderRadius:7, padding:11, fontSize:11, cursor:"pointer", letterSpacing:1, textTransform:"uppercase"}}>
                Clear
              </button>
            </div>
          </div>

          {/* ── RIGHT: RESULT ── */}
          <div>
            {!result ? (
              <div style={{border:"1px dashed #1a2535", borderRadius:10, padding:48, textAlign:"center", color:"#1e2838", marginTop:4}}>
                <div style={{fontSize:38, marginBottom:10, opacity:.3}}>⊕</div>
                <div style={{fontSize:12, letterSpacing:1}}>Results will appear here</div>
              </div>
            ) : (
              <div className="fade">
                <ResultPanel result={result} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── RESULT PANEL (combined split + coding) ───────────────────────────────────
function ResultPanel({ result }) {
  const { vendor, gl, rawAmt, baseAmt, hstIncl, splitLabel, condo, resi, comm } = result;
  const totalInv = condo.base+condo.hst + resi.base+resi.hst + comm.base+comm.hst;
  const checkOK  = Math.abs(totalInv - rawAmt) < 0.02;

  return (
    <div>
      {/* Vendor + GL header */}
      <div style={{background:"#0d1520", border:"1px solid #1a2535", borderRadius:8, padding:"12px 16px", marginBottom:12}}>
        <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6, flexWrap:"wrap"}}>
          <CatBadge cat={gl.cat}/>
          <span style={{color:"#667", fontSize:11}}>{splitLabel}</span>
          {gl.cat==="CAP" && <span style={{background:"#8a1a1a22", border:"1px solid #8a1a1a66", color:"#f06060", borderRadius:4, padding:"2px 8px", fontSize:9, letterSpacing:2}}>⚠ CONTROLLER APPROVAL REQUIRED</span>}
        </div>
        <div style={{color:"#ddd8cc", fontSize:14, fontWeight:"bold"}}>{gl.label}</div>
        {vendor && <div style={{color:"#556", fontSize:11, marginTop:2}}>{vendor}</div>}
        <div style={{display:"flex", gap:16, marginTop:8}}>
          <div style={{fontSize:11}}><span style={{color:"#445"}}>Invoice Total: </span><span style={{color:"#c9a84c", fontFamily:"monospace", fontWeight:"bold"}}>{f$(rawAmt)}</span>{hstIncl?" (HST incl.)":""}</div>
          <div style={{fontSize:11}}><span style={{color:"#445"}}>Pre-HST Base: </span><span style={{color:"#888", fontFamily:"monospace"}}>{f$(baseAmt)}</span></div>
        </div>
      </div>

      {/* Three-column coding table */}
      <div style={{background:"#0a0e16", border:"1px solid #1a2535", borderRadius:8, overflow:"hidden"}}>

        {/* Column headers */}
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", background:"#0d1520", borderBottom:"1px solid #1a2535"}}>
          {[
            {entity:"CONDO RESIDENTIAL", bldg:BUILDINGS.condo, pct:condo.pct, c:"#4a8"},
            {entity:"RESIDENTIAL",        bldg:BUILDINGS.resi,  pct:resi.pct,  c:"#4af"},
            {entity:"COMMERCIAL",          bldg:BUILDINGS.comm,  pct:comm.pct,  c:"#fa4"},
          ].map(({entity,bldg,pct,c},i)=>(
            <div key={entity} style={{padding:"9px 12px", borderRight:i<2?"1px solid #1a2535":"none"}}>
              <div style={{color:c, fontSize:9, letterSpacing:2, textTransform:"uppercase"}}>{entity}</div>
              <div style={{color:"#445", fontSize:9, fontFamily:"monospace", marginTop:1}}>{bldg}</div>
              <div style={{color:c, fontSize:13, fontWeight:"bold", fontFamily:"monospace", marginTop:3}}>{fp(pct)}</div>
            </div>
          ))}
        </div>

        {/* Expense lines (pre-HST) */}
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", borderBottom:"1px solid #1a2535"}}>
          {[
            {d:condo, glCode:result.gl.condoGL, glName:result.gl.condoName, c:"#4a8", bldg:BUILDINGS.condo},
            {d:resi,  glCode:result.gl.resiGL,  glName:result.gl.resiName,  c:"#4af", bldg:BUILDINGS.resi},
            {d:comm,  glCode:result.gl.commGL,  glName:result.gl.commName,  c:"#fa4", bldg:BUILDINGS.comm},
          ].map(({d,glCode,glName,c,bldg},i)=>(
            <div key={i} style={{padding:"10px 12px", borderRight:i<2?"1px solid #1a2535":"none"}}>
              <div style={{color:"#445", fontSize:9, letterSpacing:1, textTransform:"uppercase", marginBottom:4}}>Expense (Pre-HST)</div>
              <div style={{color:"#ddd8cc", fontFamily:"monospace", fontSize:15, fontWeight:"bold"}}>{f$(d.base)}</div>
              <div style={{color:c, fontFamily:"monospace", fontSize:10, marginTop:3}}>{glCode}</div>
              <div style={{color:"#445", fontSize:10, marginTop:1, lineHeight:1.3}}>{glName}</div>
              <div style={{color:"#1a3a2a", fontSize:9, marginTop:2, fontFamily:"monospace"}}>{bldg}</div>
            </div>
          ))}
        </div>

        {/* HST lines — all three entities show HST as recoverable ITC */}
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", borderBottom:"1px solid #1a2535", background:"#0c1218"}}>
          {[
            {d:condo, c:"#4a8", itcGL:"2300-2000"},
            {d:resi,  c:"#4af", itcGL:"2300-2000"},
            {d:comm,  c:"#fa4", itcGL:"2300-2000"},
          ].map(({d,c,itcGL},i)=>(
            <div key={i} style={{padding:"10px 12px", borderRight:i<2?"1px solid #1a2535":"none"}}>
              <div style={{color:"#445", fontSize:9, letterSpacing:1, textTransform:"uppercase", marginBottom:4}}>HST — Input Tax Credit</div>
              <div style={{color:"#ddd8cc", fontFamily:"monospace", fontSize:15, fontWeight:"bold"}}>{f$(d.hst)}</div>
              <div style={{color:c, fontFamily:"monospace", fontSize:10, marginTop:3}}>{itcGL}</div>
              <div style={{color:"#445", fontSize:10, marginTop:1}}>HST Input Tax Credit</div>
              <div style={{color:"#2a4a3a", fontSize:9, marginTop:2, fontStyle:"italic"}}>Recoverable from CRA</div>
            </div>
          ))}
        </div>

        {/* Entity totals (expense + HST inclusive) */}
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", borderBottom:"1px solid #1a2535", background:"#0d1828"}}>
          {[
            {d:condo, c:"#4a8", label:"Condo Total (incl. HST)"},
            {d:resi,  c:"#4af", label:"Resi Total (incl. HST)"},
            {d:comm,  c:"#fa4", label:"Comm Total (incl. HST)"},
          ].map(({d,c,label},i)=>(
            <div key={i} style={{padding:"10px 12px", borderRight:i<2?"1px solid #1a2535":"none"}}>
              <div style={{color:c, fontSize:9, letterSpacing:1, textTransform:"uppercase", marginBottom:4}}>{label}</div>
              <div style={{color:c, fontFamily:"monospace", fontSize:17, fontWeight:"bold"}}>{f$(d.base+d.hst)}</div>
              <div style={{color:"#445", fontSize:10, marginTop:2}}>{f$(d.base)} + {f$(d.hst)} HST</div>
            </div>
          ))}
        </div>

        {/* Grand total check */}
        <div style={{padding:"10px 16px", display:"flex", justifyContent:"space-between", alignItems:"center", background:"#0f1520"}}>
          <span style={{color:"#c9a84c", fontSize:10, letterSpacing:2, textTransform:"uppercase"}}>Invoice Total Check</span>
          <span style={{fontFamily:"monospace", fontSize:14, fontWeight:"bold", color:checkOK?"#4a8":"#f64"}}>
            {f$(totalInv)} {checkOK?"✓":"⚠"}
          </span>
        </div>

        <div style={{padding:"6px 16px 10px", color:"#1e2838", fontSize:9, borderTop:"1px solid #111820"}}>
          All three entities: expense posted pre-HST · HST posted to 2300-2000 (ITC recoverable) · {result.ts}
        </div>
      </div>
    </div>
  );
}

// ─── HISTORY TAB ─────────────────────────────────────────────────────────────
function HistoryTab({ history }) {
  return (
    <div style={{maxWidth:900, margin:"0 auto", padding:"20px 16px"}}>
      <div style={{color:"#c9a84c", fontSize:9, letterSpacing:4, textTransform:"uppercase", marginBottom:14}}>Recent Calculations</div>
      {!history.length ? (
        <div style={{color:"#1e2838", textAlign:"center", padding:48}}>No calculations yet</div>
      ) : history.map((h,i)=>(
        <div key={i} style={{background:"#0f1520", border:"1px solid #1a2535", borderRadius:8, padding:"12px 16px", marginBottom:8, display:"grid", gridTemplateColumns:"auto 1fr auto", gap:12, alignItems:"center"}}>
          <CatBadge cat={h.gl.cat} small/>
          <div>
            <div style={{color:"#ddd8cc", fontSize:13, fontWeight:"bold"}}>{h.gl.label}</div>
            <div style={{color:"#445", fontSize:10, marginTop:2}}>{h.vendor||"—"} · {h.ts}</div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{color:"#ddd8cc", fontFamily:"monospace", fontWeight:"bold"}}>{f$(h.rawAmt)}</div>
            <div style={{display:"flex", gap:8, marginTop:4, justifyContent:"flex-end"}}>
              <span style={{color:"#4a8", fontSize:10, fontFamily:"monospace"}}>{f$(h.condo.base+h.condo.hst)}</span>
              <span style={{color:"#4af", fontSize:10, fontFamily:"monospace"}}>{f$(h.resi.base+h.resi.hst)}</span>
              <span style={{color:"#fa4", fontSize:10, fontFamily:"monospace"}}>{f$(h.comm.base+h.comm.hst)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── ROLE GATE ────────────────────────────────────────────────────────────────
function RoleGate({ onSelect }) {
  return (
    <div style={{minHeight:"100vh", background:"#0b0f15", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Georgia',serif"}}>
      <div style={{textAlign:"center", maxWidth:440, padding:32}}>
        <div style={{color:"#c9a84c", fontSize:10, letterSpacing:4, textTransform:"uppercase", marginBottom:6}}>897 · 871 · 899 College Street</div>
        <div style={{color:"#e0d8c8", fontSize:24, fontWeight:"bold", marginBottom:4}}>GL Invoice Split Calculator</div>
        <div style={{color:"#334", fontSize:12, marginBottom:36}}>Select your role to begin</div>
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:14}}>
          {[
            {id:"ap", icon:"📋", label:"Accounts Payable", desc:"All GL codes — SC, R&M, Utilities, Admin"},
            {id:"pa", icon:"🔧", label:"Property Admin",   desc:"R&M codes only — called-in repairs & work orders"},
          ].map(r=>(
            <button key={r.id} onClick={()=>onSelect(r.id)}
              style={{background:"#0f1520", border:"1px solid #1a2535", borderRadius:10, padding:"24px 16px", cursor:"pointer", textAlign:"center", transition:"all .15s"}}
              onMouseEnter={e=>{e.currentTarget.style.borderColor="#c9a84c55";e.currentTarget.style.background="#141e2e"}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor="#1a2535";e.currentTarget.style.background="#0f1520"}}>
              <div style={{fontSize:30, marginBottom:8}}>{r.icon}</div>
              <div style={{color:"#c9a84c", fontSize:13, fontWeight:"bold", marginBottom:5}}>{r.label}</div>
              <div style={{color:"#445", fontSize:11, lineHeight:1.5}}>{r.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── SMALL COMPONENTS ─────────────────────────────────────────────────────────
function Sec({title,children}) {
  return <div style={{marginBottom:16}}>
    <div style={{color:"#c9a84c", fontSize:9, letterSpacing:3, textTransform:"uppercase", marginBottom:8, paddingBottom:4, borderBottom:"1px solid #1a2535"}}>{title}</div>
    {children}
  </div>;
}
function CatBadge({cat,small}) {
  const c = CAT_COLOR[cat]||"#445";
  return <span style={{background:c+"1a", border:`1px solid ${c}44`, color:c, borderRadius:4, padding:small?"2px 5px":"2px 8px", fontSize:small?8:9, letterSpacing:1, textTransform:"uppercase", whiteSpace:"nowrap"}}>
    {CAT_LABEL[cat]||cat}
  </span>;
}
function Toggle({on}) {
  return <div style={{width:30,height:17,background:on?"#c9a84c":"#222e3c",borderRadius:9,position:"relative",transition:"background .2s",flexShrink:0,cursor:"pointer"}}>
    <div style={{position:"absolute",top:2,left:on?14:2,width:13,height:13,background:"#fff",borderRadius:7,transition:"left .2s"}}/>
  </div>;
}
function CapBtn({title,sub,code,onClick,color}) {
  return <button onClick={onClick}
    style={{background:color+"15", border:`1px solid ${color}55`, borderRadius:7, padding:"12px 14px", cursor:"pointer", textAlign:"left", transition:"all .15s"}}
    onMouseEnter={e=>e.currentTarget.style.borderColor=color+"99"}
    onMouseLeave={e=>e.currentTarget.style.borderColor=color+"55"}>
    <div style={{color:"#ddd8cc", fontSize:12, fontWeight:"bold", marginBottom:4}}>{title}</div>
    <div style={{color:"#667", fontSize:10, lineHeight:1.5, marginBottom:6}}>{sub}</div>
    <div style={{color:color, fontFamily:"monospace", fontSize:11}}>{code}</div>
  </button>;
}
