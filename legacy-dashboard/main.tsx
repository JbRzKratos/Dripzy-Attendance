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
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  Form,
  Setup,
  shifts,
  policies,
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
    <div className="login">
      <img width="174" src="/wordmark.png" alt="Dripzy" />
      <h2>Owner & manager sign in</h2>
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
  );
}
const badge = (s: string) => (
  <span
    className={
      "badge " +
      (/Paid|Active|Approved|Present|Manual/.test(s)
        ? "good"
        : /Absent|Rejected|Missing|Inactive|Provisional/.test(s)
          ? "bad"
          : "")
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
  const act = (label: string, fn: () => void, primary = false) => (
    <button className={primary ? "primary" : ""} onClick={fn}>
      {primary && <Plus size={16} />}
      {label}
    </button>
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
    edit(
      e ? "Edit employee" : "Add employee",
      "employee",
      [
        ["name", "Full name"],
        ["phone", "Phone", "tel"],
        ["email", "Email", "email?"],
        ["position", "Position"],
        ["department", "Department", "text?"],
        ["employment", "Employment type"],
        ...(!e ? [["day", "Joining date", "date", today] as Field] : []),
        shift,
        ["emergency", "Emergency contact", "text?"],
        ["address", "Address if needed", "text?"],
        ["kind", "Verification type", "text?"],
        ["last_four", "ID last four digits only", "text?"],
        ["verified", "Verified", ["false", "true"], "false"],
      ],
      { ...e, ...e?.identity, shiftId: e?.shift },
      e ? { employee: e.id } : {},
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
        <b>{r.name}</b>,
        r.shift_name,
        time(r.arrival),
        time(r.departure),
        badge(r.status),
        <div className="inline">
          {can("correct") && act("Review", () => correction(r))}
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
        r.status === "Pending" && can("decide") && (
          <div className="inline">
            {act("Approve", () => decide(r))}
            {act("Reject", () =>
              edit(
                "Reject request",
                "decide",
                [reason],
                {},
                { id: r.id, status: "Rejected" },
              ),
            )}
          </div>
        ),
      ]),
    );
  const feature = (n: number, label: string, value: any) => (
    <button key={label} className="metric" onClick={() => go(n)}>
      <span>
        {label}
        <ArrowUpRight size={15} />
      </span>
      <strong>{value}</strong>
    </button>
  );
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
  function estimate() {
    const fields: Field[] = [["day", "Cycle starts", "date"]];
    for (const e of employees)
      fields.push(
        [e.id + "b", e.name + " · bonus ₹", "money"],
        [e.id + "s", e.name + " · statutory ₹", "money"],
        [e.id + "a", e.name + " · other deduction ₹", "money"],
        [e.id + "c", e.name + " · verified", ["yes"]],
      );
    edit("Estimate payroll", "estimate", fields, {}, {}, (v) => ({
      day: v.day,
      inputs: Object.fromEntries(
        employees.map((e: Data) => [
          e.id,
          {
            bonus: v[e.id + "b"],
            statutory: v[e.id + "s"],
            adjustment: v[e.id + "a"],
            checked: v[e.id + "c"],
          },
        ]),
      ),
    }));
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
        <img src="/wordmark.png" alt="Dripzy" />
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
          <Building2 size={19} />
          <b>{branch.name}</b>
          <span className="grow" />
          <button onClick={() => go(9)} aria-label="Notifications">
            <Bell size={18} />
          </button>
          <b className="avatar">{db.role[0].toUpperCase()}</b>
          {!local && (
            <button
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
            {page < 2 && add}
          </div>
          {error && <p role="alert">{error}</p>}
          {page === 0 && (
            <>
              {employees.length === 0 && (
                <div className="banner">
                  <div>
                    <small>GETTING STARTED</small>
                    <h2>Build your team</h2>
                    <p>
                      Add an employee to schedule their first shift and start
                      tracking attendance.
                    </p>
                  </div>
                  <UsersRound size={72} />
                </div>
              )}
              <div className="metrics">
                {feature(1, "Active staff", active.length)}
                {feature(
                  2,
                  "Present today",
                  nowDays.filter((x: Data) => x.arrival).length,
                )}
                {feature(
                  2,
                  "Working now",
                  nowDays.filter((x: Data) => x.arrival && !x.departure).length,
                )}
                {feature(4, "Requests pending", pending.length)}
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
                    ["Absent", count("bsen")],
                    ["Week off", count("Week off")],
                    ["On leave", count("leave")],
                    [
                      "Needs review",
                      count("Missing") +
                        count("Pending") +
                        count("Provisional") +
                        count("Early"),
                    ],
                  ].map(([s, n]) => (
                    <div className="bar" key={s}>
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
                  )}
                  {["Draft", "Approved", "Paid"].map((s) =>
                    feature(
                      6,
                      s === "Approved" ? "Approved · unpaid" : s + " payroll",
                      money(
                        payroll.filter((x: Data) => x.stage === s),
                        "net",
                      ),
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
                ["Staff ID", "Name", "Role", "Shift", "Joined", "Status", ""],
                employees.filter(match).map((e: Data) => [
                  e.code,
                  <b>{e.name}</b>,
                  e.position,
                  select(roster)[e.shift],
                  e.joined,
                  badge(e.status),
                  owner && (
                    <div className="inline">
                      {act("Edit", () => employeeForm(e))}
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
                        edit(
                          e.name +
                            " · " +
                            (e.salary
                              ? rupees(e.salary.base)
                              : "No salary set"),
                          "salary",
                          [
                            ["day", "Effective date", "date", e.joined],
                            ["basis", "Pay basis", ["Monthly", "Daily"]],
                            ["base", "Base salary ₹", "money"],
                            ["allowance", "Per-cycle allowance ₹", "money"],
                          ],
                          {},
                          { employee: e.id },
                        ),
                      )}
                    </div>
                  ),
                ]),
              )}
            </article>
          )}
          {page === 2 && (
            <article>
              {dateBar}
              {filters(days)}
              {live(days.filter(match))}
            </article>
          )}
          {page === 3 && (
            <>
              <article>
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
                {dateBar}
                {table(
                  ["Staff", ...cells.map((d) => d.slice(5))],
                  employees.map((e: Data) => [
                    e.name,
                    ...cells.map((d) => {
                      const row = days.find(
                        (r: Data) => r.employee === e.id && r.day === d,
                      );
                      return row?.off_kind || row?.shift_name || "—";
                    }),
                  ]),
                )}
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
                      (!a.disbursed || a.outstanding > 0) &&
                      act(a.disbursed ? "Repay" : "Disburse", () =>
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
                    "Pay periods",
                    owner &&
                      versions.length > 0 &&
                      act("Estimate payroll", estimate, true),
                  )}
                  {!versions.length ? (
                    <div className="empty">
                      <LockKeyhole />
                      Confirm payroll policies in Settings first.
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
                              ? act("Approve", () =>
                                  edit(
                                    "Approve and lock period",
                                    "approve",
                                    [reason],
                                    {},
                                    { id: r.period },
                                  ),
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
                    staff(r.employee),
                    rupees(r.details.gross),
                    rupees(r.details.deduction),
                    rupees(r.details.advance),
                    rupees(r.net),
                    badge(r.stage),
                    <div className="inline">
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
                      {act("PDF", () =>
                        exportData("Payslip " + r.start, [pays[i]], "PDF"),
                      )}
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
                {title(branch.name, badge(local ? "Local only" : "Cloud"))}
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
                    act("Edit", () => manager(m)),
                  ]),
                  local
                    ? "Manager sign-in requires cloud setup."
                    : "No managers added.",
                )}
              </article>
              <article>
                {title(
                  "Payroll policies",
                  act(
                    "New policy",
                    () =>
                      edit(
                        "Confirm payroll policy",
                        "policy",
                        [["day", "Effective date", "date"], ...policies],
                        {},
                        {},
                        ({ day, ...settings }) => ({ day, settings }),
                      ),
                    true,
                  ),
                )}
                {table(
                  ["Effective from", "Confirmed", ""],
                  versions.map((r: Data) => [
                    r.effective,
                    time(r.confirmed_at),
                    act("View", () =>
                      open(
                        "Confirmed policy",
                        <pre>{JSON.stringify(r.settings, null, 2)}</pre>,
                      ),
                    ),
                  ]),
                  "Payroll is locked until a policy is confirmed.",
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
