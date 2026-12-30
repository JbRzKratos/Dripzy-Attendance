/**
 * Static DRIPZY brand identity configuration.
 * Never store employee details, credentials, salaries, or live network secrets here.
 */
export const BRAND = {
  name: "DRIPZY",
  productName: "DRIPZY Workforce",
  tagline: "Attendance, Shift Scheduling & Payroll ERP",
  branchDisplay: "Dripzy_Kitchen",
  locationDisplay: "Tiruvallur, Tamil Nadu, India",
  timezone: "Asia/Kolkata",
  currency: "INR",
  assets: {
    wordmark: "/wordmark.png",
    logo: "/dripzy.png",
    icon192: "/icon192.png",
    icon512: "/icon512.png",
  },
  colors: {
    espresso: "#211e19",
    gold: "#edb34e",
    goldDark: "#b57512",
    cream: "#f6f5f1",
  },
  wifiPolicyMessage:
    "Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.",
  legalNotice:
    "All attendance, leave, week-off, statutory, and payroll policies must be reviewed and confirmed by an authorized administrator before payroll calculations are enabled.",
} as const;
