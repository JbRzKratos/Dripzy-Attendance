import {
  integer,
  pgSchema,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const workforce = pgSchema("workforce");

export const organizations = workforce.table("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  currency: text("currency").notNull().default("INR"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const branches = workforce.table("branches", {
  id: uuid("id").defaultRandom().primaryKey(),
  org: uuid("org")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  address: text("address").notNull(),
  wifi: text("wifi").notNull(),
  opens: time("opens").notNull(),
  closes: time("closes").notNull(),
  headcount: integer("headcount"),
});

export const shifts = workforce.table("shifts", {
  id: uuid("id").defaultRandom().primaryKey(),
  branch: uuid("branch")
    .notNull()
    .references(() => branches.id),
  name: text("name").notNull(),
  starts: time("starts").notNull(),
  ends: time("ends").notNull(),
  breakMin: integer("break_min"),
  grace: integer("grace"),
  cutoff: integer("cutoff"),
  minimum: integer("minimum"),
});

export const employees = workforce.table("employees", {
  id: uuid("id").defaultRandom().primaryKey(),
  branch: uuid("branch")
    .notNull()
    .references(() => branches.id),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  status: text("status").notNull().default("Active"),
  joined: text("joined").notNull(),
});

export const audit = workforce.table("audit", {
  id: uuid("id").defaultRandom().primaryKey(),
  branch: uuid("branch").references(() => branches.id),
  actor: uuid("actor"),
  action: text("action").notNull(),
  created: timestamp("created", { withTimezone: true }).defaultNow().notNull(),
});
