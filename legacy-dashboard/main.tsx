import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  UsersRound,
  Clock3,
  CalendarDays,
  Wallet,
  ClipboardList,
  ScrollText,
  Settings,
  Bell,
  History,
  FileChartColumn,
  Menu,
  X,
  Plus,
  ArrowUpRight,
  LockKeyhole,
  Search,
  Building2,
  LogOut,
  ChevronRight,
  ShieldCheck,
  FileText,
  Flame,
  Coffee,
  UserCheck,
  AlertCircle,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  Form,
  Setup,
  shifts,
  simplePolicies,
  buildSimplePolicySettings,
  headcount,
  cafeHours,
  shiftSettings,
  type Data,
  type Field,
} from "./forms";
import {
  api,
  cloud,
  local,
  rupees,
  paise,
  date,
  time,
  markMfaVerified,
  clearMfaSession,
  hasValidCloudSession,
} from "./api";
const pages = [
  "Overview",
  "Employees",
  "Attendance",
  "Roster",
  "Requests",
  "Advances",
  "Payroll",
  "Payslips",
  "Reports",
  "Notifications",
  "Audit log",
  "Settings",
];
const icons = [
  LayoutDashboard,
  UsersRound,
  Clock3,
  CalendarDays,
  ClipboardList,
  Wallet,
  ScrollText,
  FileText,
  FileChartColumn,
  Bell,
  History,
  Settings,
];
function Login({ done }: { done: () => void }) {
  const [factor, setFactor] = useState(""),
    [qr, setQR] = useState("");
  return (
    <div className="login-shell">
      <div className="login">
        <img width="196" src="/wordmark.png" alt="Dripzy" />
        <div className="login-tag">Drip Into Delicious</div>
        <h2>Owner &amp; manager sign in</h2>
        <p className="login-sub">
          DRIPZY Kitchen · Tiruvallur Workforce Hub
        </p>
        {qr && (
          <>
            <p>Scan in your authenticator app.</p>
            <img width="190" src={qr} />
          </>
        )}
        <Form
          key={factor}
          fields={
            factor
              ? [["code", "Authenticator code"]]
              : [
                  ["email", "Email", "email"],
                  ["password", "Password", "password"],
                ]
          }
          button={factor ? "Verify" : "Continue"}
          save={async (p) => {
            if (!cloud)
              throw Error(
                "Configure Supabase for remote access. Use the local launcher for development.",
              );
            const auth = cloud.auth;
            if (factor) {
              const { error } = await auth.mfa.challengeAndVerify({
                factorId: factor,
                code: p.code,
              });
              if (error) throw error;
              markMfaVerified();
              done();
              return;
            }
            const { error } = await auth.signInWithPassword({
              email: p.email,
              password: p.password,
            });
            if (error) throw error;
            const list = await auth.mfa.listFactors();
            if (list.error) throw list.error;
            if (list.data.totp.length) {
              setFactor(list.data.totp[0].id);
              return;
            }
            const enrol = await auth.mfa.enroll({
              factorType: "totp",
              friendlyName: "Dripzy " + Date.now(),
            });
            if (enrol.error) throw enrol.error;
            setQR(enrol.data.totp.qr_code);
            setFactor(enrol.data.id);
          }}
        />
      </div>
    </div>
  );
}
const avatarPalette = [
  "#b36f0b",
  "#0f8f63",
  "#1864ab",
  "#c93b2e",
  "#6b46c1",
  "#8f4f22",
];
const initials = (name: string) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";
const staffBadge = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  const bg = avatarPalette[Math.abs(hash) % avatarPalette.length];
  return (
    <span className="staff-cell">
      <span className="mini-avatar" style={{ background: bg }}>
        {initials(name)}
      </span>
      <b>{name}</b>
    </span>
  );
};
const isCafeOpenNow = (opens: string, closes: string) => {
  const ist = new Date().toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  });
  const o = opens.slice(0, 5),
    c = closes.slice(0, 5);
  return c > o ? ist >= o && ist <= c : ist >= o || ist <= c;
};
const greetingIST = () => {
  const hr = Number(
    new Date().toLocaleString("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }),
  );
  return hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
};
const badge = (s: string) => (
  <span
    className={
      "badge " +
      (/Paid|Active|Approved|Present|Manual|Week off/.test(s)
        ? "good"
        : /Absent|Rejected|Missing|Inactive|Provisional|Early|Unpaid/.test(s)
          ? "bad"
          : /Late|Scheduled|Draft|Pending/.test(s)
            ? ""
            : "info")
    }
  >
    {s}
  </span>
);
const title = (s: string, action?: ReactNode) => (
  <div className="row">
    <h3>{s}</h3>
    {action}
  </div>
);
function table(
  head: string[],
  rows: ReactNode[][],
  empty = "No records to show",
) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty">
      <ClipboardList />
      {empty}
    </div>
  );
}
const prevMonthStart = (todayStr: string) => {
  const [y, m] = todayStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 2, 1));
  return dt.toISOString().slice(0, 10);
};
const toRupeeInput = (p: any) =>
  p == null ? "0" : (Number(p) / 100).toFixed(2).replace(/\.00$/, "");

function PayslipEditor({
  row,
  empName,
  onSave,
}: {
  row: Data;
  empName: string;
  onSave: (payload: Data) => Promise<void>;
}) {
  const d = row.details || {};
  const [pos, setPos] = useState(String(d.position || ""));
  const [days, setDays] = useState(String(d.days ?? 30));
  const [sched, setSched] = useState(String(d.scheduled ?? 26));
  const [pres, setPres] = useState(String(d.present ?? 0));
  const [offs, setOffs] = useState(String(d.offs ?? 0));
  const [paidL, setPaidL] = useState(String(d.paid ?? 0));
  const [unpaidL, setUnpaidL] = useState(String(d.unpaid ?? 0));
  const [abs, setAbs] = useState(String(d.absent ?? 0));
  const [half, setHalf] = useState(String(d.half ?? 0));

  const [contract, setContract] = useState(toRupeeInput(d.contract ?? d.gross));
  const [gross, setGross] = useState(toRupeeInput(d.gross));
  const [allowance, setAllowance] = useState(toRupeeInput(d.allowance));
  const [ot, setOt] = useState(toRupeeInput(d.ot));
  const [bonus, setBonus] = useState(toRupeeInput(d.bonus));
  const [deduction, setDeduction] = useState(toRupeeInput(d.deduction));
  const [advance, setAdvance] = useState(toRupeeInput(d.advance));
  const [statutory, setStatutory] = useState(toRupeeInput(d.statutory));
  const [adjustment, setAdjustment] = useState(toRupeeInput(d.adjustment));
  const [why, setWhy] = useState("Manual review adjustment");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const safeP = (val: string) => {
    const n = Number(val || 0);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
  };
  const liveNet =
    safeP(gross) +
    safeP(allowance) +
    safeP(ot) +
    safeP(bonus) -
    safeP(deduction) -
    safeP(advance) -
    safeP(statutory) -
    safeP(adjustment);

  const numInput = (label: string, val: string, set: (s: string) => void) => (
    <label>
      {label}
      <input
        type="text"
        inputMode="decimal"
        value={val}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        try {
          if (!why.trim()) throw Error("Enter a short reason for this edit.");
          if (liveNet < 0) throw Error("Net salary cannot be negative.");
          await onSave({
            period: row.period,
            employee: row.employee,
            position: pos,
            days: Number(days || 0),
            scheduled: Number(sched || 0),
            present: Number(pres || 0),
            offs: Number(offs || 0),
            paid: Number(paidL || 0),
            unpaid: Number(unpaidL || 0),
            absent: Number(abs || 0),
            half: Number(half || 0),
            contract: paise(contract || "0"),
            gross: paise(gross || "0"),
            allowance: paise(allowance || "0"),
            ot: paise(ot || "0"),
            bonus: paise(bonus || "0"),
            deduction: paise(deduction || "0"),
            advance: paise(advance || "0"),
            statutory: paise(statutory || "0"),
            adjustment: paise(adjustment || "0"),
            reason: why.trim(),
          });
        } catch (ex) {
          setErr((ex as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p style={{ marginTop: 4 }}>
        Edit any field for <b>{empName}</b> ({row.start} to {row.end}). Net pay updates live and appears on the official PDF.
      </p>
      <div
        style={{
          background: "#181410",
          color: "#fff",
          padding: "14px 18px",
          borderRadius: 12,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          margin: "12px 0",
          border: "1px solid #efb243",
        }}
      >
        <span style={{ fontSize: 12, color: "#efb243", fontWeight: 700 }}>
          LIVE NET SALARY
        </span>
        <strong style={{ fontSize: 22, color: liveNet < 0 ? "#ff8787" : "#ffc85f" }}>
          {rupees(liveNet)}
        </strong>
      </div>
      <div className="fields" style={{ margin: "12px 0" }}>
        <label>
          Role / Designation
          <input value={pos} onChange={(e) => setPos(e.target.value)} />
        </label>
        {numInput("Monthly Base Rate ₹", contract, setContract)}
        {numInput("Earned Base Salary ₹", gross, setGross)}
        {numInput("Allowance ₹", allowance, setAllowance)}
        {numInput("Overtime Pay ₹", ot, setOt)}
        {numInput("Bonus / Extra Pay ₹", bonus, setBonus)}
        {numInput("Unpaid Leave / Absence Ded ₹", deduction, setDeduction)}
        {numInput("Advance Repayment ₹", advance, setAdvance)}
        {numInput("Statutory Deduction ₹", statutory, setStatutory)}
        {numInput("Other Deduction ₹", adjustment, setAdjustment)}
        {numInput("Cycle Days", days, setDays)}
        {numInput("Scheduled Days", sched, setSched)}
        {numInput("Present Days", pres, setPres)}
        {numInput("Paid Week Off Days", offs, setOffs)}
        {numInput("Paid Leave Days", paidL, setPaidL)}
        {numInput("Unpaid Leave Days", unpaidL, setUnpaidL)}
        {numInput("Absent Days", abs, setAbs)}
        {numInput("Half Days", half, setHalf)}
        <label style={{ gridColumn: "1 / -1" }}>
          Reason for manual edit
          <input value={why} onChange={(e) => setWhy(e.target.value)} required />
        </label>
      </div>
      {err && <p role="alert">{err}</p>}
      <div className="actions">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save payslip changes"}
        </button>
      </div>
    </form>
  );
}

function App() {
  const [logged, login] = useState(local),
    [checkingSession, setCheckingSession] = useState(!local),
    [db, set] = useState<Data>(),
    [page, nav] = useState(0),
    [menu, toggle] = useState(false),
    [dialog, modal] = useState<ReactNode>(),
    [error, fail] = useState(""),
    [query, search] = useState(""),
    [filter, status] = useState(""),
    [start, from] = useState(date()),
    [end, to] = useState(date(6)),
    [report, choose] = useState("Attendance");
  const seq = useRef(0);
  const range = [2, 3, 8].includes(page)
    ? { day: start, until: page === 2 ? start : end }
    : { day: date(), until: date(6) };
  async function load() {
    const id = ++seq.current;
    const data = await api("snapshot", range);
    if (seq.current === id) {
      set(data);
      fail("");
    }
  }
  useEffect(() => {
    if (local) return;
    let active = true;
    hasValidCloudSession().then((ok) => {
      if (!active) return;
      if (ok) login(true);
      setCheckingSession(false);
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!logged) return;
    const refresh = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      load().catch((e) => {
        fail(e.message);
        if (!local) {
          set(undefined);
          if (/MFA|401|JWT|Unauthorized/i.test(String(e.message))) {
            clearMfaSession();
            login(false);
          }
        }
      });
    };
    const onVisibility = () => {
      if (!document.hidden) refresh();
    };
    refresh();
    const timer = setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      seq.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [logged, page, start, end]);
  useEffect(() => {
    if (!logged || !db || db.setup) return;
    const registerFcm = () => {
      const tok = (window as any).__dripzyFcmToken;
      if (typeof tok === "string" && tok.length >= 20) {
        api("register_push_token", { token: tok, platform: "android" }).catch(
          () => {},
        );
      }
    };
    registerFcm();
    window.addEventListener("dripzy-fcm-ready", registerFcm);
    return () => window.removeEventListener("dripzy-fcm-ready", registerFcm);
  }, [logged, Boolean(db && !db.setup)]);
  if (checkingSession) return <div className="login">Opening Dripzy…</div>;
  if (!logged) return <Login done={() => login(true)} />;
  if (!db)
    return (
      <div className="login">
        {error || "Opening Dripzy…"}
        {error && <button onClick={() => location.reload()}>Retry</button>}
      </div>
    );
  if (db.setup) return <Setup done={load} />;
  const {
    employees,
    shifts: roster,
    requests,
    days,
    branch,
    advances,
    payroll,
    ledger,
    notices,
    audit,
    policies: versions,
    today,
  } = db as any;
  const owner = db.role === "owner",
    can = (op: string) => owner || db.permissions.includes(op),
    finance = can("payroll");
  const staff = (id: string) =>
    employees.find((e: Data) => e.id === id)?.name || "—";
  const select = (list: Data[]) =>
    Object.fromEntries(list.map((e) => [e.id, e.name])) as Record<
      string,
      string
    >;
  const employee: Field = ["employee", "Employee", select(employees)],
    shift: Field = ["shiftId", "Assigned shift", select(roster)],
    day: Field = ["day", "Date", "date", start],
    until: Field = ["until", "Through", "date", end],
    reason: Field = ["reason", "Reason"],
    amount: Field = ["amount", "Amount ₹", "money"];
  const go = (n: number) => {
    nav(n);
    toggle(false);
    search("");
    status("");
  };
  const act = (
    label: string,
    fn: () => void,
    variant: boolean | "primary" | "danger" | "approve" | "ghost" = false,
  ) => {
    const cls = variant === true ? "primary" : variant ? variant : "";
    return (
      <button className={cls} onClick={fn}>
        {cls === "primary" && <Plus size={16} />}
        {label}
      </button>
    );
  };
  const remove = (label: string, prompt: string, op: string, p: Data) =>
    act(
      label,
      async () => {
        if (!confirm(prompt)) return;
        try {
          await api(op, p);
          await load();
          modal(null);
        } catch (e) {
          fail((e as Error).message);
        }
      },
      "danger",
    );
  function open(label: string, body: ReactNode) {
    modal(
      <div className="overlay">
        <section role="dialog" aria-modal="true">
          <div className="row">
            <h2>{label}</h2>
            <button aria-label="Close" onClick={() => modal(null)}>
              <X size={19} />
            </button>
          </div>
          {body}
        </section>
      </div>,
    );
  }
  function edit(
    label: string,
    op: string,
    fields: Field[],
    initial: Data = {},
    extra: Data = {},
    transform?: (p: Data) => Data,
  ) {
    open(
      label,
      <Form
        fields={fields}
        initial={initial}
        save={async (v) => {
          const p = { ...extra, ...v };
          await api(op, transform ? transform(p) : p);
          await load();
          modal(null);
        }}
      />,
    );
  }
  function editShift(s: Data) {
    edit(
      "Edit shift rules",
      "shift_settings",
      shiftSettings,
      {
        shift: s.name,
        starts: s.starts.slice(0, 5),
        ends: s.ends.slice(0, 5),
        break: s.break_min,
        grace: s.grace,
        cutoff: s.cutoff,
        minimum: s.minimum,
      },
      { shiftId: s.id },
    );
  }
  const mins = (value: number | null) =>
    value == null ? "Not set" : value + " min";
  function employeeForm(e?: Data) {
    const existingDocs = e
      ? ((db as any).documents || []).filter((d: Data) => d.employee === e.id)
      : [];
    const defaultSalaryDay = e ? today : today;
    open(
      e ? "Edit employee · " + e.name : "Add employee",
      <Form
        fields={[
          ["name", "Full name"],
          ["phone", "Phone", "tel"],
          ["position", "Role (e.g. Chef, Barista, Counter)"],
          shift,
          ...(!e ? [["day", "Joining date", "date", defaultSalaryDay] as Field] : []),
          ["basis", "Pay basis", ["Monthly", "Daily"], e?.salary?.basis || "Monthly"],
          ["base", "Salary ₹", "money?"],
          ["emergency", "Emergency contact (name & phone)", "text?"],
          ["address", "Address (optional)", "text?"],
          [
            "kind",
            "ID type",
            ["Aadhaar", "PAN", "Driving Licence", "Voter ID", "Passport", "Other"],
            e?.identity?.kind || "Aadhaar",
          ],
          ["last_four", "ID last 4 digits only", "text?"],
        ]}
        initial={{
          name: e?.name ?? "",
          phone: e?.phone ?? "",
          position: e?.position ?? "",
          shiftId: e?.shift ?? roster[0]?.id ?? "",
          basis: e?.salary?.basis || "Monthly",
          base: e?.salary?.base != null ? toRupeeInput(e.salary.base) : "",
          emergency: e?.identity?.emergency ?? "",
          address: e?.identity?.address ?? "",
          kind: e?.identity?.kind || "Aadhaar",
          last_four: e?.identity?.last_four ?? "",
        }}
        button={e ? "Save employee" : "Add employee"}
        save={async (v) => {
          const idInput = document.getElementById(
            "dripzy-emp-id-file",
          ) as HTMLInputElement | null;
          const idFile = idInput?.files?.[0];
          if (idFile) {
            if (idFile.size > 2097152) {
              throw Error("ID image must be 2 MB or smaller.");
            }
            if (!["image/jpeg", "image/png", "application/pdf"].includes(idFile.type)) {
              throw Error("ID file must be JPG, PNG, or PDF.");
            }
          }
          if (v.last_four && !/^[0-9]{4}$/.test(String(v.last_four).trim())) {
            throw Error("Enter exactly the last 4 digits of the ID (privacy protection).");
          }
          const saved = await api("employee", {
            ...(e ? { employee: e.id } : {}),
            name: v.name,
            phone: v.phone,
            email: e?.email || "",
            position: v.position,
            department: e?.department || "Cafe",
            employment: e?.employment || "Full-time",
            ...(!e ? { day: v.day } : {}),
            shiftId: v.shiftId,
            emergency: v.emergency || "",
            address: v.address || "",
            kind: v.kind || "Aadhaar",
            last_four: v.last_four ? String(v.last_four).trim() : "",
            verified: idFile || existingDocs.length > 0 || e?.identity?.verified ? "true" : "false",
          });
          const eid = e?.id || saved?.employee;
          if (!eid) throw Error("Could not save employee ID.");
          // Save salary in the same step when provided (new employee or edited salary).
          if (v.base && Number(v.base) > 0) {
            const salDay = e ? today : v.day || today;
            const changed =
              !e?.salary ||
              Number(e.salary.base) !== Number(v.base) ||
              e.salary.basis !== v.basis;
            if (changed) {
              await api("salary", {
                employee: eid,
                day: salDay,
                basis: v.basis || "Monthly",
                base: Number(v.base),
                allowance: Number(e?.salary?.allowance || 0),
              });
            }
          }
          // Upload ID image / PDF directly to private cloud storage (R2 / Supabase).
          if (idFile) {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result));
              r.onerror = () => reject(r.error);
              r.readAsDataURL(idFile);
            });
            await api("upload_document", {
              employee: eid,
              kind: "ID proof",
              filename: idFile.name,
              mime: idFile.type,
              data: dataUrl.split(",")[1] || "",
            });
          }
          await load();
          modal(null);
        }}
      >
        <div style={{ width: "100%", marginBottom: 8 }}>
          <label>
            ID proof image / PDF — stored safely in private cloud (max 2 MB)
            <input
              id="dripzy-emp-id-file"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
            />
          </label>
          {existingDocs.length > 0 && (
            <small style={{ display: "block", marginTop: 6, color: "#0f8f63" }}>
              {existingDocs.length} document{existingDocs.length === 1 ? "" : "s"} safely stored in cloud. Use <b>Docs</b> button to view or delete.
            </small>
          )}
        </div>
      </Form>,
    );
  }
  function manager(m?: Data) {
    const perms: Field[] = [
      ["assign", "Assign shifts"],
      ["shift", "Create shifts"],
      ["settings", "Edit staffing and shift rules"],
      ["request", "Record requests"],
      ["decide", "Decide requests"],
      ["photo", "View photos"],
      ["correct", "Correct attendance"],
      ["payroll", "View payroll"],
    ];
    const fields: Field[] = m
      ? [["enabled", "Enabled", ["true", "false"], String(m.enabled)]]
      : [["uid", "Supabase Auth user UUID"]];
    for (const [key, label] of perms)
      fields.push([
        key,
        label,
        ["Allow", "Deny"],
        m?.permissions.includes(key) ? "Allow" : "Deny",
      ]);
    edit(
      m ? "Edit permissions" : "Grant manager access",
      m ? "manager" : "link",
      fields,
      {},
      {},
      (v) => ({
        uid: m?.uid || v.uid,
        enabled: v.enabled,
        role: "manager",
        permissions: perms.map((f) => f[0]).filter((k) => v[k] === "Allow"),
      }),
    );
  }
  function docsModal(e: Data) {
    const docs = ((db as any).documents || []).filter(
      (d: Data) => d.employee === e.id,
    );
    open(
      "Documents · " + e.name,
      <>
        <p>Upload profile photo, ID proof, or contract (JPG, PNG, or PDF, max 2 MB).</p>
        {table(
          ["Type", "File", "Size", ""],
          docs.map((d: Data) => [
            d.kind,
            d.filename,
            (Number(d.bytes) / 1024).toFixed(0) + " KB",
            <div className="inline">
              {act("View", async () => {
                try {
                  const res = await api("document_url", { id: d.id });
                  open(
                    d.filename,
                    res.mime === "application/pdf" ? (
                      <a href={res.url} download={d.filename}>
                        Download PDF
                      </a>
                    ) : (
                      <img width="100%" src={res.url} alt={d.filename} />
                    ),
                  );
                } catch (err) {
                  fail((err as Error).message);
                }
              })}
              {remove("Delete", `Delete document "${d.filename}"?`, "delete_document", {
                id: d.id,
              })}
            </div>,
          ]),
          "No documents uploaded yet.",
        )}
        <Form
          fields={[
            [
              "kind",
              "Document type",
              ["Profile photo", "ID proof", "Contract", "Other"],
              "Profile photo",
            ],
          ]}
          button="Upload file"
          save={async (v) => {
            const input = document.getElementById(
              "dripzy-doc-file",
            ) as HTMLInputElement | null;
            const file = input?.files?.[0];
            if (!file) throw Error("Choose a JPG, PNG, or PDF file first.");
            if (file.size > 2097152) throw Error("File must be 2 MB or smaller.");
            if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
              throw Error("Only JPG, PNG, and PDF files are supported.");
            }
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result));
              r.onerror = () => reject(r.error);
              r.readAsDataURL(file);
            });
            await api("upload_document", {
              employee: e.id,
              kind: v.kind,
              filename: file.name,
              mime: file.type,
              data: dataUrl.split(",")[1] || "",
            });
            await load();
            modal(null);
          }}
        >
          <label>
            File (JPG / PNG / PDF)
            <input
              id="dripzy-doc-file"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
            />
          </label>
        </Form>
      </>,
    );
  }
  function invite(e: Data) {
    open(
      "Activate " + e.code,
      <>
        <p>
          Generate a one-time code valid for 15 minutes. This resets any
          previous staff password for this ID.
        </p>
        <Form
          fields={[]}
          button="Generate code"
          save={async () => {
            const { activation } = await api("invite", { code: e.code });
            open(
              "Activation · " + e.code,
              <>
                <p>
                  Give this one-time code privately to the employee. They choose
                  their own password on the staff app.
                </p>
                <pre>{activation}</pre>
              </>,
            );
          }}
        />
      </>,
    );
  }
  function correction(r: Data) {
    const dt = (s: string) =>
      s ? new Date(Date.parse(s) + 19800000).toISOString().slice(0, 16) : "";
    edit(
      "Review · " + r.name,
      "correct",
      [
        [
          "status",
          "Decision",
          [
            "Manual",
            "Present",
            "Absent",
            "Half day",
            "Unplanned leave",
            "Pending verification",
          ],
        ],
        ["arrival", "Check in · IST", "datetime-local?", dt(r.arrival)],
        ["departure", "Check out · IST", "datetime-local?", dt(r.departure)],
        reason,
      ],
      {},
      { employee: r.employee, day: r.day },
      (v) => ({
        ...v,
        arrival: v.arrival ? v.arrival + ":00+05:30" : null,
        departure: v.departure ? v.departure + ":00+05:30" : null,
      }),
    );
  }
  async function evidence(r: Data) {
    try {
      const photos = await Promise.all(
        [r.in_photo, r.out_photo].map((id) =>
          id ? api("photo", { id }) : null,
        ),
      );
      open(
        "Attendance evidence",
        <div className="fields">
          {photos.map((x, i) => (
            <div key={i}>
              <h3>{i ? "Check out" : "Check in"}</h3>
              {x?.url ? (
                <img width="100%" src={x.url} />
              ) : (
                <p>No photo available</p>
              )}
            </div>
          ))}
        </div>,
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const pending = requests.filter((r: Data) => r.status === "Pending");
  const match = (r: Data) =>
    (!filter || r.status === filter) &&
    JSON.stringify([r.name, r.code, r.position, r.kind, staff(r.employee)])
      .toLowerCase()
      .includes(query.toLowerCase());
  const nowDays = days.filter((r: Data) => r.day === today),
    active = employees.filter((e: Data) => e.status === "Active");
  const money = (list: Data[], key: string) =>
    rupees(list.reduce((n, r) => n + Number(r[key]), 0));
  const live = (list: Data[]) =>
    table(
      ["Employee", "Shift", "In", "Out", "Status", "Actions"],
      list.map((r) => [
        staffBadge(r.name),
        r.shift_name,
        time(r.arrival),
        time(r.departure),
        badge(r.status),
        <div className="inline">
          {can("correct") && act("Review", () => correction(r))}
          {can("correct") &&
            r.override &&
            remove(
              "Undo",
              `Undo the latest manual correction for ${r.name} on ${r.day}? Original punches remain preserved.`,
              "delete_correction",
              { employee: r.employee, day: r.day },
            )}
          {can("photo") &&
            (r.in_photo || r.out_photo) &&
            act("Photos", () => evidence(r))}
        </div>,
      ]),
      "No shifts scheduled for this day.",
    );
  const filters = (list: Data[]) => (
    <div className="filters">
      <div className="search">
        <Search size={16} />
        <input
          placeholder="Find employee"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <select value={filter} onChange={(e) => status(e.target.value)}>
        <option value="">All statuses</option>
        {Array.from(new Set(list.map((r) => r.status))).map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </div>
  );
  const dateBar = (
    <div className="filters">
      <label>
        {page === 2 ? "Attendance date" : "From"}
        <input
          type="date"
          value={start}
          onChange={(e) => {
            if (e.target.value) {
              from(e.target.value);
              if (e.target.value > end) to(e.target.value);
            }
          }}
        />
      </label>
      {page !== 2 && (
        <label>
          Through
          <input
            type="date"
            min={start}
            value={end}
            onChange={(e) => e.target.value && to(e.target.value)}
          />
        </label>
      )}
    </div>
  );
  const request = (kind: string) =>
    edit(
      "Record " + kind.toLowerCase(),
      "request",
      [
        employee,
        ...(kind === "Advance"
          ? [
              amount,
              ["day", "First deduction date", "date"] as Field,
              ["preference", "Repayment preference"] as Field,
            ]
          : [day, until]),
        reason,
      ],
      {},
      { kind },
    );
  function decide(r: Data) {
    const fields: Field[] = [
      [
        "day",
        r.kind === "Advance" ? "First deduction" : "From",
        "date",
        r.first_day,
      ],
    ];
    if (r.kind === "Advance")
      fields.push(
        ["amount", "Approved ₹", "money", r.amount / 100],
        ["installment", "Per cycle ₹", "money"],
      );
    else fields.push(["until", "Through", "date", r.last_day]);
    if (r.kind.includes("leave"))
      fields.push(["treatment", "Treatment", ["Paid leave", "Unpaid leave"]]);
    if (r.kind === "Swap") fields.push(shift);
    edit(
      "Approve · " + r.kind,
      "decide",
      fields,
      {},
      { id: r.id, status: "Approved" },
      (v) => (r.kind === "Advance" ? { ...v, until: v.day } : v),
    );
  }
  const reqTable = (list: Data[]) =>
    table(
      ["Employee", "Request", "Dates", "Details", "Status", "Decision"],
      list.map((r) => [
        staff(r.employee),
        r.kind,
        r.first_day + (r.first_day !== r.last_day ? " – " + r.last_day : ""),
        <span>
          {r.reason} {r.amount && rupees(r.amount)} {r.preference}
        </span>,
        badge(r.status),
        <div className="inline">
          {r.status === "Pending" && can("decide") && (
            <>
              {act("Approve", () => decide(r), "approve")}
              {act("Reject", () =>
                edit(
                  "Reject request",
                  "decide",
                  [reason],
                  {},
                  { id: r.id, status: "Rejected" },
                ),
              )}
              {remove(
                "Delete",
                `Cancel and delete this pending ${r.kind.toLowerCase()} request?`,
                "delete_request",
                { id: r.id },
              )}
            </>
          )}
          {r.status === "Approved" &&
            ["Week off", "Planned leave", "Unplanned leave"].includes(r.kind) &&
            can("decide") &&
            remove(
              "Remove",
              `Remove this approved ${r.kind.toLowerCase()} (${r.first_day})? Blocked if payroll is locked.`,
              "delete_request",
              { id: r.id },
            )}
        </div>,
      ]),
    );
  const feature = (
    n: number,
    label: string,
    value: any,
    opts: { tone?: string; icon?: ReactNode; note?: string } = {},
  ) => (
    <button
      key={label}
      className={"metric " + (opts.tone ? "tone-" + opts.tone : "tone-amber")}
      onClick={() => go(n)}
    >
      <div className="metric-top">
        <span className="metric-ico">{opts.icon || <ArrowUpRight size={17} />}</span>
        <ArrowUpRight size={15} />
      </div>
      <div>
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
      </div>
      {opts.note && <span className="metric-note">{opts.note}</span>}
    </button>
  );
  const cafeOpen = isCafeOpenNow(branch.opens, branch.closes);
  const exportData = async (name: string, rows: Data[], format: string) => {
    try {
      await (await import("./reports")).download(name, rows, format);
    } catch (e) {
      fail((e as Error).message);
    }
  };
  const pays = payroll.map((r: Data) => ({
    employee: staff(r.employee),
    start: r.start,
    end: r.end,
    stage: r.stage,
    ...r.details,
    dues: undefined,
    inputs: undefined,
    net: r.net,
  }));
  const reports: Record<string, Data[]> = {
    Attendance: days,
    "Working hours": days,
    "Late arrivals": days.filter((d: Data) => d.status === "Late"),
    Absence: days.filter((d: Data) => d.status.includes("bsen")),
    "Week offs": days.filter((d: Data) => d.off_kind === "Week off"),
    Leave: requests.filter((d: Data) => d.kind.includes("leave")),
    ...(finance
      ? {
          "Advance ledger": ledger,
          "Payroll register": pays,
          Deductions: pays,
          "Outstanding pay": pays.filter((d: Data) => d.stage === "Approved"),
        }
      : {}),
  };
  const reportRows = reports[report]
    .filter(
      (r: Data) =>
        match(r) &&
        (!r.first_day || (r.first_day <= end && r.last_day >= start)) &&
        (!r.start || (r.start <= end && r.end >= start)) &&
        (!r.day || (r.day >= start && r.day <= end)),
    )
    .map((r: Data) =>
      r.shift_name
        ? {
            employee: r.name,
            date: r.day,
            shift: r.shift_name,
            status: r.status,
            arrival: time(r.arrival),
            departure: time(r.departure),
            minutes: r.minutes,
          }
        : r,
    );
  function simplePolicyModal() {
    const defaultStart = today.slice(0, 7) + "-01";
    open(
      "Simple Cafe Payroll Policy",
      <>
        <p>
          <b>Pay date:</b> 1st of every month · <b>Paid leave:</b> No deduction ·{" "}
          <b>Unpaid leave / absence:</b> 1 day deducted · <b>Half day:</b> 0.5 day deducted ·{" "}
          <b>Shifts:</b> Rotational shifts supported. Every single payslip field stays manually editable before you click <b>Payroll OK</b>.
        </p>
        <Form
          fields={[
            ["day", "Effective from", "date", defaultStart],
            ...simplePolicies,
          ]}
          button="Save simple policy"
          save={async (v) => {
            await api("policy", {
              day: v.day,
              settings: buildSimplePolicySettings(v),
            });
            await load();
            modal(null);
          }}
        />
      </>,
    );
  }
  function quickPayroll() {
    const defaultMonth = prevMonthStart(today);
    open(
      "Run Monthly Payroll",
      <>
        <p>
          Calculates salary for every active staff member with a salary set, using paid week offs, rotational shifts, unpaid leaves, and advances. You can edit any field manually before approving &amp; pushing PDFs to the Staff app.
        </p>
        <Form
          fields={[["day", "Payroll month (1st date)", "date", defaultMonth]]}
          button="Calculate payroll"
          save={async (v) => {
            const res = await api("quick_payroll", { day: v.day });
            await load();
            modal(null);
            if (Array.isArray(res?.skipped) && res.skipped.length > 0) {
              fail(
                `Calculated ${res.employees} staff. Skipped (no salary set): ${res.skipped.map((s: Data) => s.name).join(", ")}.`,
              );
            }
          }}
        />
      </>,
    );
  }
  const menuItems = pages.map((s, i) => {
    const Icon = icons[i];
    return (!finance && [5, 6, 7].includes(i)) ||
      (!owner && [8, 10].includes(i)) ||
      (i === 11 && !can("settings")) ? null : (
      <button
        key={s}
        className={page === i ? "selected" : ""}
        onClick={() => go(i)}
      >
        <Icon size={18} />
        {s}
        {i === 4 && pending.length > 0 && (
          <b aria-hidden="true">{pending.length}</b>
        )}
      </button>
    );
  });
  const add = owner && act("Add employee", () => employeeForm(), true);
  const count = (s: string) =>
    nowDays.filter((d: Data) => d.status.includes(s)).length;
  const periodRows = Array.from(
    new Map<string, Data>(payroll.map((p: Data) => [p.period, p])).values(),
  );
  const cells = Array.from(
    {
      length: Math.min(
        366,
        Math.max(0, 1 + (Date.parse(end) - Date.parse(start)) / 86400000),
      ),
    },
    (_, i) =>
      new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
  );
  const warnings: string[] = [];
  if (page === 3 && versions.length) {
    for (const e of employees) {
      const shifted = days.filter(
        (r: Data) => r.employee === e.id && !r.off_kind,
      );
      shifted.forEach((row: Data, i: number) => {
        const pol = versions.find(
          (v: Data) => v.effective <= row.day,
        )?.settings;
        if (!pol) return;
        const prev = shifted[i - 1];
        if (
          prev &&
          (Date.parse(row.starts) - Date.parse(prev.ends)) / 3600000 <
            Number(pol.rest)
        )
          warnings.push(e.name + " · short rest before " + row.day);
        const minutes = shifted
          .slice(0, i + 1)
          .filter(
            (x: Data) => Date.parse(row.day) - Date.parse(x.day) < 7 * 86400000,
          )
          .reduce(
            (n: number, x: Data) =>
              n +
              (Date.parse(x.ends) - Date.parse(x.starts)) / 60000 -
              x.break_min,
            0,
          );
        if (minutes > Number(pol.weekly) * 60)
          warnings.push(e.name + " · above weekly hours at " + row.day);
      });
    }
  }

  return (
    <div className="shell">
      <aside className={menu ? "open" : ""}>
        <div className="brand-box">
          <img src="/wordmark.png" alt="Dripzy" />
          <div className="brand-tag">Drip Into Delicious</div>
        </div>
        <div className="cafe-pill">
          <i className={"pulse " + (cafeOpen ? "live" : "")} />
          <div>
            <strong>{cafeOpen ? "Kitchen Live" : "Off Hours"}</strong>
            <span>
              {branch.opens.slice(0, 5)} – {branch.closes.slice(0, 5)} IST
            </span>
          </div>
        </div>
        <nav>{menuItems}</nav>
        <footer>
          <ShieldCheck size={17} />
          {local ? "Local development" : "Secure workspace"}
        </footer>
      </aside>
      <div className="workspace">
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <div className="branch-head">
            <Building2 size={18} />
            <div>
              <b>{branch.name}</b>
              <small>{branch.address}</small>
            </div>
          </div>
          <span className="grow" />
          <span className={"status-chip " + (cafeOpen ? "live" : "")}>
            <i className={"pulse " + (cafeOpen ? "live" : "")} />
            {cafeOpen ? "OPEN NOW" : "CLOSED"} · {branch.opens.slice(0, 5)}–
            {branch.closes.slice(0, 5)}
          </span>
          <button
            className="bell-btn"
            onClick={() => go(9)}
            aria-label="Notifications"
          >
            <Bell size={18} />
            {notices.length > 0 && <i className="bell-dot" />}
          </button>
          <b className="avatar">{db.role[0].toUpperCase()}</b>
          {!local && (
            <button
              aria-label="Sign out"
              onClick={() => {
                clearMfaSession();
                set(undefined);
                login(false);
              }}
            >
              <LogOut size={17} />
            </button>
          )}
        </header>
        <main>
          <div className="row">
            <div>
              <small>
                {new Date().toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </small>
              <h1>{pages[page]}</h1>
            </div>
            {page === 1 && add}
          </div>
          {error && <p role="alert">{error}</p>}
          {page === 0 && (
            <>
              <div className="cafe-hero">
                <div>
                  <small>
                    <Flame size={14} /> {cafeOpen ? "SERVICE IN PROGRESS" : "CAFE PREP & ROSTER"}
                  </small>
                  <h2>
                    {greetingIST()}, {owner ? "Owner" : "Manager"}
                  </h2>
                  <p>
                    {employees.length === 0
                      ? "Add your first cafe team member to start scheduling shifts and tracking live attendance."
                      : `${nowDays.filter((x: Data) => x.arrival && !x.departure).length} staff on the floor right now · ${pending.length} pending approval${pending.length === 1 ? "" : "s"} · Wi-Fi: ${branch.wifi}`}
                  </p>
                </div>
                <div className="hero-actions">
                  {owner && act("Add staff", () => employeeForm(), "primary")}
                  {can("assign") &&
                    act(
                      "Assign shift",
                      () =>
                        edit("Assign shift", "assign", [
                          employee,
                          shift,
                          day,
                          until,
                        ]),
                      "ghost",
                    )}
                  {act("Today's floor", () => go(2), "ghost")}
                </div>
              </div>
              <div className="metrics">
                {feature(1, "Active staff", active.length, {
                  tone: "amber",
                  icon: <UsersRound size={18} />,
                  note: `${branch.headcount ? "Target " + branch.headcount : "No headcount limit"}`,
                })}
                {feature(
                  2,
                  "Present today",
                  nowDays.filter((x: Data) => x.arrival).length,
                  {
                    tone: "mint",
                    icon: <UserCheck size={18} />,
                    note: `Of ${nowDays.filter((x: Data) => !x.off_kind).length} scheduled`,
                  },
                )}
                {feature(
                  2,
                  "On floor now",
                  nowDays.filter((x: Data) => x.arrival && !x.departure).length,
                  {
                    tone: "blue",
                    icon: <Coffee size={18} />,
                    note: `${branch.opens.slice(0, 5)}–${branch.closes.slice(0, 5)} window`,
                  },
                )}
                {feature(4, "Requests pending", pending.length, {
                  tone: pending.length > 0 ? "rose" : "mint",
                  icon: <AlertCircle size={18} />,
                  note: pending.length > 0 ? "Needs your review" : "All caught up",
                })}
              </div>
              <div className="split">
                <article>
                  {title(
                    "Today’s attendance",
                    act("View all", () => go(2)),
                  )}
                  {live(nowDays.slice(0, 6))}
                </article>
                <article>
                  <h3>Day summary</h3>
                  {[
                    ["Absent", count("bsen"), "b-rose"],
                    ["Week off", count("Week off"), "b-mint"],
                    ["On leave", count("leave"), "b-blue"],
                    [
                      "Needs review",
                      count("Missing") +
                        count("Pending") +
                        count("Provisional") +
                        count("Early"),
                      "",
                    ],
                  ].map(([s, n, tone]) => (
                    <div className={"bar " + tone} key={s}>
                      <span>
                        {s}
                        <b>{n}</b>
                      </span>
                      <div>
                        <i
                          style={{
                            width:
                              Math.min(
                                100,
                                (100 * Number(n)) / Math.max(1, active.length),
                              ) + "%",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </article>
              </div>
              {finance && (
                <div className="metrics">
                  {feature(
                    5,
                    "Outstanding advances",
                    money(advances, "outstanding"),
                    { tone: "rose", icon: <Wallet size={18} /> },
                  )}
                  {["Draft", "Approved", "Paid"].map((s) =>
                    feature(
                      6,
                      s === "Approved" ? "Approved · unpaid" : s + " payroll",
                      money(
                        payroll.filter((x: Data) => x.stage === s),
                        "net",
                      ),
                      {
                        tone: s === "Paid" ? "mint" : s === "Approved" ? "blue" : "amber",
                        icon: <ScrollText size={18} />,
                      },
                    ),
                  )}
                </div>
              )}
              <article>
                <h3>Pending approvals</h3>
                {reqTable(pending)}
              </article>
            </>
          )}
          {page === 1 && (
            <article>
              {filters(employees)}
              {table(
                ["Staff ID", "Name", "Role", "Salary", "Shift", "ID Proof", "Status", ""],
                employees.filter(match).map((e: Data) => {
                  const docCount = ((db as any).documents || []).filter(
                    (d: Data) => d.employee === e.id,
                  ).length;
                  return [
                    e.code,
                    staffBadge(e.name),
                    e.position,
                    e.salary
                      ? `${rupees(e.salary.base)} / ${e.salary.basis === "Daily" ? "day" : "mo"}`
                      : "Not set",
                    select(roster)[e.shift],
                    docCount > 0 ? badge(`${docCount} stored`) : e.identity?.last_four ? `•••• ${e.identity.last_four}` : "—",
                    badge(e.status),
                    owner && (
                    <div className="inline">
                      {act("Edit", () => employeeForm(e))}
                      {act("Docs", () => docsModal(e))}
                      {act("Activate", () => invite(e))}
                      {act("Status", () =>
                        edit(
                          "Employment status",
                          "status",
                          [
                            [
                              "status",
                              "Status",
                              ["Active", "Resigned", "Inactive"],
                            ],
                            ["day", "Effective date", "date", today],
                            reason,
                          ],
                          {},
                          { employee: e.id },
                        ),
                      )}
                      {act("Salary", () =>
                        open(
                          e.name +
                            " · " +
                            (e.salary
                              ? rupees(e.salary.base)
                              : "No salary set"),
                          <>
                            {e.salary && (
                              <div className="row">
                                <p>
                                  Current: {e.salary.basis} ·{" "}
                                  {rupees(e.salary.base)} (effective{" "}
                                  {e.salary.effective})
                                </p>
                                {remove(
                                  "Delete entry",
                                  `Delete salary entry effective ${e.salary.effective} for ${e.name}?`,
                                  "delete_salary",
                                  {
                                    employee: e.id,
                                    day: e.salary.effective,
                                  },
                                )}
                              </div>
                            )}
                            <Form
                              fields={[
                                ["day", "Effective date", "date", e.joined],
                                ["basis", "Pay basis", ["Monthly", "Daily"]],
                                ["base", "Base salary ₹", "money"],
                                [
                                  "allowance",
                                  "Per-cycle allowance ₹",
                                  "money",
                                ],
                              ]}
                              save={async (v) => {
                                await api("salary", {
                                  employee: e.id,
                                  ...v,
                                });
                                await load();
                                modal(null);
                              }}
                            />
                          </>,
                        ),
                      )}
                      {remove(
                        "Delete",
                        `Delete unused employee "${e.name}" (${e.code})? Blocked automatically if they have attendance, advance ledger, or payroll history.`,
                        "delete_employee",
                        { employee: e.id },
                      )}
                    </div>
                  ),
                  ];
                }),
              )}
            </article>
          )}
          {page === 2 && (
            <article>
              <div className="floor-strip">
                <div className="floor-chip">
                  <span>Scheduled</span>
                  <strong>{days.filter((x: Data) => !x.off_kind).length}</strong>
                </div>
                <div className="floor-chip">
                  <span>In kitchen</span>
                  <strong>
                    {days.filter((x: Data) => x.arrival && !x.departure).length}
                  </strong>
                </div>
                <div className="floor-chip">
                  <span>Late</span>
                  <strong>
                    {days.filter((x: Data) => x.status === "Late").length}
                  </strong>
                </div>
                <div className="floor-chip">
                  <span>Needs review</span>
                  <strong>
                    {
                      days.filter((x: Data) =>
                        /Missing|Pending|Provisional|Early|bsen/.test(x.status),
                      ).length
                    }
                  </strong>
                </div>
              </div>
              {dateBar}
              {filters(days)}
              {live(days.filter(match))}
            </article>
          )}
          {page === 3 && (
            <>
              <article className="roster-grid">
                {title(
                  "Shift schedule",
                  can("assign") &&
                    act(
                      "Assign shift",
                      () =>
                        edit("Assign shift", "assign", [
                          employee,
                          shift,
                          day,
                          until,
                        ]),
                      true,
                    ),
                )}
                <div className="roster-legend">
                  <span className="shift-pill s-default">Default shift</span>
                  <span className="shift-pill s-custom">Custom shift</span>
                  <span className="shift-pill s-off">Week off</span>
                  <span className="shift-pill s-leave">Leave</span>
                </div>
                {dateBar}
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Staff</th>
                        {cells.map((d) => {
                          const dt = new Date(d + "T00:00:00Z");
                          const wk = dt.getUTCDay();
                          const isWknd = wk === 0 || wk === 6;
                          const wd = dt.toLocaleDateString("en-IN", {
                            weekday: "short",
                            timeZone: "UTC",
                          });
                          return (
                            <th key={d} className={isWknd ? "weekend" : ""}>
                              {wd} {d.slice(5)}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {employees.map((e: Data) => (
                        <tr key={e.id}>
                          <td>{staffBadge(e.name)}</td>
                          {cells.map((d) => {
                            const row = days.find(
                              (r: Data) => r.employee === e.id && r.day === d,
                            );
                            const label = row?.off_kind || row?.shift_name || "—";
                            const pillCls =
                              label === "Week off"
                                ? "s-off"
                                : /leave/i.test(label)
                                  ? "s-leave"
                                  : label === "—"
                                    ? "s-empty"
                                    : row?.shift === e.shift
                                      ? "s-default"
                                      : "s-custom";
                            return (
                              <td key={d}>
                                {can("assign") ? (
                                  <button
                                    className={"shift-pill " + pillCls}
                                    title={`Click to change ${e.name} on ${d}`}
                                    onClick={() =>
                                      open(
                                        `Schedule · ${e.name} (${d})`,
                                        <>
                                          {row?.off_kind && (
                                            <div className="row" style={{ marginBottom: 14 }}>
                                              <p>
                                                Currently marked: <b>{row.off_kind}</b>
                                              </p>
                                              {remove(
                                                "Clear time off",
                                                `Clear ${row.off_kind} for ${e.name} on ${d}? Blocked if payroll is locked.`,
                                                "clear_time_off",
                                                { employee: e.id, day: d },
                                              )}
                                            </div>
                                          )}
                                          <Form
                                            fields={[employee, shift, day, until]}
                                            initial={{
                                              employee: e.id,
                                              shiftId: row?.shift ?? e.shift,
                                              day: d,
                                              until: d,
                                            }}
                                            save={async (v) => {
                                              await api("assign", v);
                                              await load();
                                              modal(null);
                                            }}
                                          />
                                        </>,
                                      )
                                    }
                                  >
                                    {label}
                                  </button>
                                ) : (
                                  <span className={"shift-pill " + pillCls}>
                                    {label}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
              {warnings.length > 0 && (
                <article>
                  <h3>Review schedule · selected range</h3>
                  {warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </article>
              )}
              <article>
                {title(
                  "Shifts",
                  can("shift") &&
                    act("New shift", () => edit("New shift", "shift", shifts)),
                )}
                {table(
                  [
                    "Shift",
                    "Start",
                    "End",
                    "Break",
                    "Minimum",
                    "Below minimum",
                    ...(can("settings") ? ["Actions"] : []),
                  ],
                  roster.map((s: Data) => [
                    s.name,
                    s.starts,
                    s.ends,
                    mins(s.break_min),
                    s.minimum ?? "Not set",
                    s.minimum == null
                      ? "—"
                      : cells
                          .filter(
                            (d) =>
                              days.filter(
                                (x: Data) =>
                                  x.shift === s.id &&
                                  x.day === d &&
                                  !x.off_kind,
                              ).length < s.minimum,
                          )
                          .join(", ") || "—",
                    ...(can("settings")
                      ? [
                          <div className="inline">
                            {act("Edit", () => editShift(s))}
                            {roster.length > 1 &&
                              remove(
                                "Delete",
                                `Delete unused shift "${s.name}"? (Blocked automatically if assigned to staff or used in attendance.)`,
                                "delete_shift",
                                { shiftId: s.id },
                              )}
                          </div>,
                        ]
                      : []),
                  ]),
                )}
              </article>
            </>
          )}
          {page === 4 && (
            <article>
              <div className="inline">
                {can("request") &&
                  ["Week off", "Planned leave", "Unplanned leave"].map(
                    (kind) => (
                      <span key={kind}>{act(kind, () => request(kind))}</span>
                    ),
                  )}
              </div>
              {filters(requests)}
              {reqTable(requests.filter(match))}
            </article>
          )}
          {page === 5 && (
            <>
              <article>
                {title(
                  "Advances · " +
                    money(advances, "outstanding") +
                    " outstanding",
                  owner && act("New advance", () => request("Advance"), true),
                )}
                {table(
                  [
                    "Name",
                    "Principal",
                    "Installment",
                    "Disbursed",
                    "Outstanding",
                    "",
                  ],
                  advances.map((a: Data) => [
                    staff(a.employee),
                    rupees(a.principal),
                    rupees(a.installment),
                    a.disbursed || "Pending",
                    rupees(a.outstanding),
                    owner &&
                      (!a.disbursed || a.outstanding > 0) && (
                        <div className="inline">
                          {act(a.disbursed ? "Repay" : "Disburse", () =>
                            edit(
                              "Record transaction",
                              "ledger",
                              [day, ...(a.disbursed ? [amount] : []), reason],
                              {},
                              {
                                id: a.id,
                                kind: a.disbursed ? "Repayment" : "Disbursed",
                              },
                            ),
                          )}
                          {!a.disbursed &&
                            remove(
                              "Delete",
                              `Delete undisbursed advance for ${staff(a.employee)}?`,
                              "delete_advance",
                              { id: a.id },
                            )}
                        </div>
                      ),
                  ]),
                )}
              </article>
              <article>
                <h3>Transactions</h3>
                {table(
                  ["Date", "Name", "Type", "Amount", "Reference"],
                  ledger.map((l: Data) => [
                    l.day,
                    staff(
                      advances.find((a: Data) => a.id === l.advance)?.employee,
                    ),
                    l.kind,
                    rupees(l.amount),
                    l.reason,
                  ]),
                )}
              </article>
            </>
          )}

          {[6, 7].includes(page) && (
            <>
              {page === 6 && (
                <article>
                  {title(
                    "Pay periods · Payroll date: 1st of every month",
                    owner &&
                      (versions.length > 0
                        ? act("Run Monthly Payroll", quickPayroll, true)
                        : act("Set Simple Policy", simplePolicyModal, true)),
                  )}
                  {!versions.length ? (
                    <div className="empty">
                      <LockKeyhole />
                      Set up your 1-minute simple cafe payroll policy (paid week off, unpaid leave, monthly cycle) to get started.
                    </div>
                  ) : (
                    table(
                      ["From", "Through", "Status", "Actions"],
                      periodRows.map((r) => [
                        r.start,
                        r.end,
                        badge(r.stage),
                        owner && (
                          <div className="inline">
                            {r.stage === "Draft"
                              ? (
                                  <>
                                    {act(
                                      "Payroll OK · Push to Staff",
                                      () =>
                                        edit(
                                          "Confirm Payroll OK & push payslips to Staff app",
                                          "approve",
                                          [["reason", "Approval note (optional if reviewed)", "text", "Approved for payment"]],
                                          {},
                                          { id: r.period },
                                        ),
                                      "approve",
                                    )}
                                    {remove(
                                      "Delete",
                                      `Delete draft payroll cycle ${r.start} to ${r.end}?`,
                                      "delete_period",
                                      { id: r.period },
                                    )}
                                  </>
                                )
                              : r.stage === "Approved" && (
                                  <>
                                    {act("Confirm paid", () =>
                                      edit(
                                        "Confirm payment for all employees",
                                        "paid",
                                        [["reason", "Payment reference"]],
                                        {},
                                        { id: r.period },
                                      ),
                                    )}
                                    {act("Revise", () =>
                                      edit(
                                        "Reopen period",
                                        "revise",
                                        [reason],
                                        {},
                                        { id: r.period },
                                      ),
                                    )}
                                  </>
                                )}
                          </div>
                        ),
                      ]),
                    )
                  )}
                </article>
              )}
              <article>
                <h3>{page === 6 ? "Calculation details" : "Payslips"}</h3>
                {table(
                  [
                    "Period",
                    "Employee",
                    "Base",
                    "Attendance deduction",
                    "Advance",
                    "Net",
                    "Status",
                    "",
                  ],
                  payroll.map((r: Data, i: number) => [
                    r.start,
                    staffBadge(staff(r.employee)),
                    rupees(r.details.gross),
                    rupees(r.details.deduction),
                    rupees(r.details.advance),
                    <b>{rupees(r.net)}</b>,
                    <div className="inline">
                      {badge(r.stage)}
                      {r.details.needsReview && badge("Review")}
                      {r.details.manualOverride && badge("Edited")}
                    </div>,
                    <div className="inline">
                      {owner &&
                        r.stage === "Draft" &&
                        act("Edit", () =>
                          open(
                            `Edit payslip · ${staff(r.employee)}`,
                            <PayslipEditor
                              row={r}
                              empName={staff(r.employee)}
                              onSave={async (payload) => {
                                await api("override_calculation", payload);
                                await load();
                                modal(null);
                              }}
                            />,
                          ),
                        )}
                      {act("Details", () =>
                        open(
                          "Breakdown · " + staff(r.employee),
                          <dl>
                            {Object.entries(pays[i])
                              .filter(([, v]) => v != null)
                              .map(([k, v]) => (
                                <div key={k}>
                                  <dt>{k}</dt>
                                  <dd>
                                    {[
                                      "contract",
                                      "gross",
                                      "deduction",
                                      "allowance",
                                      "ot",
                                      "bonus",
                                      "statutory",
                                      "adjustment",
                                      "advance",
                                      "net",
                                    ].includes(k)
                                      ? rupees(Number(v))
                                      : String(v)}
                                  </dd>
                                </div>
                              ))}
                          </dl>,
                        ),
                      )}
                      {act("PDF", () => {
                        const emp = employees.find(
                          (e: Data) => e.id === r.employee,
                        );
                        const det = r.details || {};
                        const empDays = days.filter(
                          (d: Data) =>
                            d.employee === r.employee &&
                            d.day >= r.start &&
                            d.day <= r.end,
                        );
                        const cycleDays =
                          det.days ??
                          (Math.max(
                            0,
                            Math.round(
                              (Date.parse(r.end) - Date.parse(r.start)) /
                                86400000,
                            ) + 1,
                          ) ||
                            undefined);
                        const outstandingAdvance = advances
                          .filter((a: Data) => a.employee === r.employee)
                          .reduce(
                            (n: number, a: Data) => n + Number(a.outstanding || 0),
                            0,
                          );
                        exportData(
                          "Payslip " + r.start,
                          [
                            {
                              ...pays[i],
                              period: r.start,
                              periodEnd: r.end,
                              code: emp?.code,
                              position: det.position || emp?.position,
                              joined: emp?.joined,
                              basis: det.basis || emp?.salary?.basis || "Monthly",
                              branch: branch.name,
                              address: branch.address,
                              days: cycleDays,
                              scheduled:
                                det.scheduled ??
                                (empDays.length
                                  ? empDays.filter((d: Data) => !d.off_kind).length
                                  : undefined),
                              present:
                                det.present ??
                                (empDays.length
                                  ? empDays.filter((d: Data) =>
                                      /Present|Late|Early|Manual/.test(d.status),
                                    ).length
                                  : undefined),
                              weekOff:
                                det.offs ??
                                (empDays.length
                                  ? empDays.filter(
                                      (d: Data) => d.off_kind === "Week off",
                                    ).length
                                  : undefined),
                              leave:
                                det.paid != null || det.unpaid != null
                                  ? Number(det.paid || 0) + Number(det.unpaid || 0)
                                  : empDays.length
                                    ? empDays.filter((d: Data) =>
                                        String(d.status).includes("leave"),
                                      ).length
                                    : undefined,
                              absent:
                                det.absent ??
                                (empDays.length
                                  ? empDays.filter((d: Data) =>
                                      String(d.status).includes("bsen"),
                                    ).length
                                  : undefined),
                              outstandingAdvance,
                            },
                          ],
                          "PDF",
                        );
                      })}
                    </div>,
                  ]),
                )}
              </article>
            </>
          )}
          {page === 8 && (
            <article>
              {dateBar}
              <div className="filters">
                <select
                  value={report}
                  onChange={(e) => {
                    choose(e.target.value);
                    status("");
                  }}
                >
                  {Object.keys(reports).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {["CSV", "Excel", "PDF"].map((f) => (
                  <span key={f}>
                    {act(f, () => exportData(report, reportRows, f))}
                  </span>
                ))}
              </div>
              {filters(reports[report])}
              <p>
                {reportRows.length} rows · Payroll and ledger exports use
                integer paise.
              </p>
              {table(
                Object.keys(reportRows[0] || {}),
                reportRows.map((r) =>
                  Object.values(r).map((v) => String(v ?? "")),
                ),
              )}
            </article>
          )}
          {page === 9 && (
            <article>
              {title(
                "Activity",
                notices.length > 0 &&
                  can("settings") &&
                  remove(
                    "Clear all",
                    "Clear all branch notifications?",
                    "clear_notices",
                    {},
                  ),
              )}
              {table(
                ["Date", "Time", "Activity"],
                notices.map((r: Data) => [
                  new Date(r.created).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  }),
                  time(r.created),
                  r.body,
                ]),
              )}
            </article>
          )}
          {page === 10 && (
            <article>
              {table(
                ["When", "Actor", "Action", ""],
                audit.map((r: Data) => [
                  new Date(r.created).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  }),
                  r.actor,
                  r.action,
                  act("Details", () =>
                    open(
                      "Audit entry",
                      <pre>{JSON.stringify(r.detail, null, 2)}</pre>,
                    ),
                  ),
                ]),
              )}
            </article>
          )}
          {page === 11 && can("settings") && (
            <>
              <article>
                {title(
                  "Staffing and opening hours",
                  act("Edit staffing", () =>
                    edit(
                      "Edit staffing",
                      "branch_settings",
                      [headcount, ...cafeHours],
                      {
                        headcount: branch.headcount,
                        opens: branch.opens.slice(0, 5),
                        closes: branch.closes.slice(0, 5),
                      },
                    ),
                  ),
                )}
                <p>
                  {branch.name} · {branch.opens.slice(0, 5)} –{" "}
                  {branch.closes.slice(0, 5)} IST
                </p>
                <p>
                  Active staff · {active.length} &nbsp; / &nbsp; Expected staff
                  · {branch.headcount ?? "Not set"}
                </p>
                <p>
                  Expected staff is a planning estimate. You can add more
                  employees at any time.
                </p>
              </article>
              <article>
                <h3>Shift rules</h3>
                <p>
                  Set break, late grace and checkout minutes before staff clock
                  in. Use 0 for no allowance. Minimum staff is optional.
                </p>
                <p>
                  Changes apply to upcoming shifts and today’s unrecorded
                  shifts. Recorded attendance keeps its existing rules.
                </p>
                {table(
                  [
                    "Shift",
                    "Hours",
                    "Break",
                    "Late grace",
                    "Checkout window",
                    "Minimum staff",
                    "",
                  ],
                  roster.map((s: Data) => [
                    s.name,
                    s.starts.slice(0, 5) + " – " + s.ends.slice(0, 5),
                    mins(s.break_min),
                    mins(s.grace),
                    mins(s.cutoff),
                    s.minimum ?? "Not set",
                    act("Edit rules", () => editShift(s)),
                  ]),
                )}
              </article>
            </>
          )}
          {page === 11 && owner && (
            <>
              <article>
                {title(
                  branch.name,
                  <div className="inline">
                    {badge(local ? "Local only" : "Cloud")}
                    {act("Edit branch", () =>
                      edit(
                        "Edit branch details",
                        "branch_details",
                        [
                          ["name", "Branch name"],
                          ["address", "Address"],
                          ["wifi", "Authorized staff Wi-Fi name"],
                        ],
                        {
                          name: branch.name,
                          address: branch.address,
                          wifi: branch.wifi,
                        },
                      ),
                    )}
                  </div>,
                )}
                <p>
                  {branch.address} · {branch.opens} – {branch.closes} ·
                  Asia/Kolkata
                </p>
                <p>Staff Wi-Fi · {branch.wifi}</p>
                <p>Gateway ID · {db.gateway.id}</p>
                {act(
                  db.gateway.enabled ? "Disable gateway" : "Enable gateway",
                  () =>
                    edit(
                      "Update gateway",
                      "gateway",
                      [reason],
                      {},
                      { enabled: !db.gateway.enabled },
                    ),
                )}
                <p>
                  Attendance photos · {(db.bytes / 1e6).toFixed(2)} MB{" "}
                  {db.bytes > 800000000 ? "· Check storage quota" : ""}
                </p>
              </article>
              <article>
                {title(
                  "Manager permissions",
                  !local && act("Add manager", () => manager(), true),
                )}
                {table(
                  ["User ID", "Enabled", "Permissions", ""],
                  db.managers.map((m: Data) => [
                    m.uid,
                    String(m.enabled),
                    m.permissions.join(", "),
                    <div className="inline">
                      {act("Edit", () => manager(m))}
                      {remove(
                        "Delete",
                        `Remove manager access for ${m.uid}?`,
                        "delete_manager",
                        { uid: m.uid },
                      )}
                    </div>,
                  ]),
                  local
                    ? "Manager sign-in requires cloud setup."
                    : "No managers added.",
                )}
              </article>
              <article>
                {title(
                  "Payroll policies",
                  act("New simple policy", simplePolicyModal, true),
                )}
                {table(
                  ["Effective from", "Salary days", "Week off", "Overtime", "Rounding", ""],
                  versions.map((r: Data) => [
                    r.effective,
                    r.settings.divisor === "Fixed"
                      ? `Fixed (${r.settings.fixed ?? 30}d)`
                      : r.settings.divisor,
                    r.settings.off,
                    r.settings.overtime === "Daily"
                      ? `Daily (${r.settings.otRate}%)`
                      : "None",
                    r.settings.rounding,
                    <div className="inline">
                      {act("View", () =>
                        open(
                          "Payroll policy · " + r.effective,
                          <dl>
                            <div><dt>Pay date</dt><dd>1st of every month</dd></div>
                            <div><dt>Monthly basis</dt><dd>{r.settings.divisor}{r.settings.fixed ? ` (${r.settings.fixed} days)` : ""}</dd></div>
                            <div><dt>Rotational week off</dt><dd>{r.settings.off}</dd></div>
                            <div><dt>Paid leave</dt><dd>No deduction</dd></div>
                            <div><dt>Unpaid leave / absence</dt><dd>1 day deducted</dd></div>
                            <div><dt>Half day</dt><dd>0.5 day deducted</dd></div>
                            <div><dt>Overtime</dt><dd>{r.settings.overtime}{r.settings.overtime === "Daily" ? ` (${r.settings.otRate}%)` : ""}</dd></div>
                            <div><dt>Rounding</dt><dd>{r.settings.rounding}</dd></div>
                          </dl>,
                        ),
                      )}
                      {remove(
                        "Delete",
                        `Delete unused payroll policy effective ${r.effective}?`,
                        "delete_policy",
                        { id: r.id },
                      )}
                    </div>,
                  ]),
                  "Set your simple cafe payroll policy to enable monthly payroll.",
                )}
              </article>
            </>
          )}
        </main>
      </div>
      {dialog}
      <div className="bottom">{menuItems.slice(0, 5)}</div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
