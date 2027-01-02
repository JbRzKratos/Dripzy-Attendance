import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Store,
  Clock3,
  Wifi,
  ShieldCheck,
} from "lucide-react";
import { api, local, paise } from "./api";
export type Data = Record<string, any>;
export type Field = [
  string,
  string,
  (string | string[] | Record<string, string>)?,
  any?,
];
export const shifts: Field[] = [
  ["shift", "Shift name"],
  ["starts", "Starts at", "time"],
  ["ends", "Ends at", "time"],
  ["break", "Break · minutes", "number"],
  ["grace", "Late grace · minutes", "number"],
  ["cutoff", "Checkout window after shift · min", "number"],
  ["minimum", "Minimum staff", "number"],
];
export const headcount: Field = [
  "headcount",
  "Expected staff count · optional",
  "number?",
];
export const cafeHours: Field[] = [
  ["opens", "Cafe opens", "time"],
  ["closes", "Cafe closes", "time"],
];
export const shiftSettings: Field[] = shifts.map(([k, label, type]) => [
  k,
  label,
  type === "number" ? "number?" : type,
]);
export const simplePolicies: Field[] = [
  ["divisor", "Monthly salary basis", ["Calendar", "Fixed"], "Calendar"],
  ["off", "Rotational week off", ["Paid", "Unpaid"], "Paid"],
  ["overtime", "Overtime pay", ["None", "Daily"], "None"],
  ["otRate", "OT rate % (only if Daily)", "number?", 0],
  ["rounding", "Round net salary to nearest", ["Rupee", "Paise"], "Rupee"],
];

export function buildSimplePolicySettings(v: Data) {
  const overtime = v.overtime === "Daily" ? "Daily" : "None";
  const divisor = v.divisor === "Fixed" ? "Fixed" : "Calendar";
  return {
    cycle: 1,
    credit: 1,
    divisor,
    ...(divisor === "Fixed" ? { fixed: 30 } : {}),
    proration: "Calendar",
    off: v.off === "Unpaid" ? "Unpaid" : "Paid",
    paid: "Paid",
    unpaid: "Unpaid",
    absence: "One day",
    half: "Half day",
    hours: 480,
    full: 420,
    halfMin: 240,
    weekly: 48,
    rest: 10,
    early: "Review",
    overnight: "Start date",
    overtime,
    otRate: overtime === "Daily" ? Math.max(1, Number(v.otRate || 100)) : 0,
    advances: "Scheduled",
    limit: 100,
    allowance: "Per cycle",
    bonus: "Manual",
    rounding: v.rounding === "Paise" ? "Paise" : "Rupee",
    statutory: "None",
    holidays: "None",
    leave: "Manual",
    review: "Confirmed",
  };
}

export const policies: Field[] = [
  ["cycle", "Cycle start day · 1–28", "number"],
  ["credit", "Credit day · 1–31", "number"],
  ["divisor", "Monthly divisor", ["Calendar", "Scheduled", "Fixed"]],
  ["fixed", "Fixed divisor · if applicable", "number?"],
  ["proration", "Joining and exit proration", ["Calendar"]],
  ["off", "Rotational week offs", ["Paid", "Unpaid"]],
  ["paid", "Approved paid leave", ["Paid"]],
  ["unpaid", "Unpaid / unplanned absence", ["Unpaid"]],
  ["absence", "Confirmed absence deduction", ["One day"]],
  ["half", "Half-day deduction", ["Half day"]],
  ["hours", "Required minutes / day", "number"],
  ["full", "Full day minimum minutes", "number"],
  ["halfMin", "Half day minimum minutes", "number"],
  ["weekly", "Weekly hour limit", "number"],
  ["rest", "Minimum rest hours", "number"],
  ["early", "Early checkout", ["Review"]],
  ["overnight", "Overnight attribution", ["Start date"]],
  ["overtime", "Overtime method", ["None", "Daily"]],
  ["otRate", "OT rate % of hourly wage", "number"],
  ["advances", "Advance recovery", ["Scheduled"]],
  ["limit", "Maximum total deduction %", "number"],
  ["allowance", "Allowance basis", ["Per cycle"]],
  ["bonus", "Bonus entry", ["Manual"]],
  ["rounding", "Round to nearest", ["Paise", "Rupee"]],
  ["statutory", "Statutory rules and contributions"],
  ["holidays", "Holiday entitlements"],
  ["leave", "Leave and weekly rest entitlements"],
  [
    "review",
    "I reviewed all policies and applicable obligations",
    ["Confirmed"],
  ],
];
export function Form({
  fields,
  save,
  children,
  initial = {},
  button = "Save changes",
}: {
  fields: Field[];
  save: (data: Data) => Promise<any> | void;
  children?: ReactNode;
  initial?: Data;
  button?: string;
}) {
  const [busy, set] = useState(false),
    [err, error] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        set(true);
        error("");
        try {
          const data: Data = Object.fromEntries(new FormData(e.currentTarget));
          if (data.starts && data.ends) {
            const minutes = (t: string) =>
              Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
            const duration =
              (minutes(data.ends) - minutes(data.starts) + 1440) % 1440;
            if (!duration) throw Error("Enter distinct start and end times.");
            if (data.break !== "" && Number(data.break) >= duration)
              throw Error("The break must be shorter than the shift.");
          }
          for (const [k, , type] of fields)
            if (String(type).startsWith("money"))
              data[k] = data[k] ? paise(data[k]) : undefined;
          await save(data);
        } catch (e) {
          error((e as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      <div className="fields">
        {fields.map(([k, label, type = "text", defaultValue]) => {
          const opts =
            typeof type === "string"
              ? null
              : Array.isArray(type)
                ? type.map((x) => [x, x])
                : Object.entries(type);
          const props = {
            name: k,
            required: !String(type).endsWith("?"),
            defaultValue: initial[k] ?? defaultValue ?? "",
          };
          return (
            <label key={k}>
              {label}
              {opts ? (
                <select {...props}>
                  <option value="">Select…</option>
                  {opts.map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  {...props}
                  type={String(type).replace("?", "").replace("money", "text")}
                  inputMode={
                    String(type).startsWith("money") ? "decimal" : undefined
                  }
                  min={
                    String(type).startsWith("number")
                      ? k === "headcount"
                        ? 1
                        : 0
                      : undefined
                  }
                  maxLength={k === "last_four" ? 4 : 180}
                  pattern={type === "text" ? ".*\\S.*" : undefined}
                />
              )}
            </label>
          );
        })}
      </div>
      {err && <p role="alert">{err}</p>}
      <div className="actions" style={{ flexWrap: "wrap" }}>
        {children}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : button}
          <ArrowRight size={17} />
        </button>
      </div>
    </form>
  );
}
export function Setup({ done }: { done: () => Promise<void> }) {
  const [step, go] = useState(0),
    [values, remember] = useState<Data>({
      name: "DRIPZY",
      branch: "Dripzy_Kitchen",
      address: "Tiruvallur, Tamil Nadu",
      opens: "14:00",
      closes: "22:00",
      shift: "Default",
      starts: "14:00",
      ends: "22:00",
      wifi: "DRIPZY",
    });
  const steps = [
    "Cafe details",
    "Working hours",
    "Staff network",
    "Review & save",
  ];
  const fields: Field[][] = [
    [
      ["name", "Cafe name"],
      ["branch", "Branch name"],
      ["address", "Branch address"],
      headcount,
    ],
    [...cafeHours, ...shiftSettings],
    [["wifi", "Staff Wi-Fi name (SSID)"]],
    [],
  ];
  return (
    <main className="setup">
      <section className="intro">
        <img src="/wordmark.png" alt="Dripzy" />
        <div>
          <small>WORKFORCE ADMIN</small>
          <h1>
            Set up your
            <br />
            workspace.
          </h1>
          <p>One place for your team, shifts, attendance and payroll.</p>
        </div>
        <div className="steps">
          {steps.map((s, i) => (
            <div
              key={s}
              className={i === step ? "current" : i < step ? "complete" : ""}
            >
              <b>{i < step ? <Check size={15} /> : i + 1}</b>
              {s}
            </div>
          ))}
        </div>
        <footer>
          <ShieldCheck size={16} />
          {local ? "Local setup · This PC only" : "Protected owner setup"}
        </footer>
      </section>
      <section className="wizard">
        <div className="progress">
          {steps.map((s, i) => (
            <i key={s} className={i <= step ? "on" : ""} />
          ))}
        </div>
        <div className="stepicon">
          {[<Store />, <Clock3 />, <Wifi />, <Check />][step]}
        </div>
        <small>STEP {step + 1} OF 4</small>
        <h2>{steps[step]}</h2>
        <p>
          {
            [
              "Leave staff count blank if you’re unsure. It never limits the number of employees you can add.",
              "Leave undecided staffing and minute fields blank. Set break, grace and checkout minutes in Settings before clocking in.",
              "Enter the exact network name. The secure gateway must also be connected before staff can sign in.",
              "Check your details. Payroll stays locked until you confirm the complete policy in Settings.",
            ][step]
          }
        </p>
        {step === 3 && (
          <dl>
            {Object.entries(values).map(([k, v]) => (
              <div key={k}>
                <dt>{fields.flat().find((f) => f[0] === k)?.[1]}</dt>
                <dd>{v === "" ? "Set later" : v}</dd>
              </div>
            ))}
          </dl>
        )}
        <Form
          key={step}
          initial={values}
          fields={fields[step]}
          save={async (data) => {
            const all = { ...values, ...data };
            remember(all);
            if (step === 1 && all.starts === all.ends)
              throw Error("Enter distinct start and end times.");
            if (step < 3) go(step + 1);
            else {
              await api("setup", all);
              await done();
            }
          }}
          button={step === 3 ? "Create workspace" : "Continue"}
        >
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)}>
              <ArrowLeft size={16} /> Back
            </button>
          )}
        </Form>
        {step === 0 && (
          <div className="hint">
            <Clock3 size={17} /> Asia/Kolkata · Indian rupee (₹) · Open all week
          </div>
        )}
      </section>
    </main>
  );
}
