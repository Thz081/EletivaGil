import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  date,
  boolean,
  tinyint,
  index,
} from "drizzle-orm/mysql-core";

// ─── Users (Manus OAuth, for admin access) ───────────────────────────────────
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Classrooms (Turmas) ─────────────────────────────────────────────────────
export const classrooms = mysqlTable("classrooms", {
  id: int("id").autoincrement().primaryKey(),
  number: int("number").notNull(), // 1–12
  year: tinyint("year").notNull(), // 1, 2, 3
  track: mysqlEnum("track", ["ADM", "DS"]).notNull(),
  section: varchar("section", { length: 4 }).notNull(), // A, B
  name: varchar("name", { length: 64 }).notNull(), // SPARTTA, ELECTRA, etc.
  color: varchar("color", { length: 32 }).notNull(), // VERMELHA, AZUL, etc.
  colorHex: varchar("colorHex", { length: 16 }).notNull(), // #hex value
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Classroom = typeof classrooms.$inferSelect;

// ─── Students (Alunos) ───────────────────────────────────────────────────────
export const students = mysqlTable("students", {
  id: int("id").autoincrement().primaryKey(),
  matricula: varchar("matricula", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 128 }).notNull(),
  birthDate: date("birthDate").notNull(),
  classroomId: int("classroomId").notNull(),
  isAdmin: boolean("isAdmin").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Student = typeof students.$inferSelect;
export type InsertStudent = typeof students.$inferInsert;

// ─── Electives (Eletivas) ────────────────────────────────────────────────────
export const electives = mysqlTable("electives", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  teacherName: varchar("teacherName", { length: 128 }).notNull(),
  description: text("description"),
  year: tinyint("year").notNull(), // 1, 2, 3 — which year can enroll
  track: mysqlEnum("track", ["ADM", "DS"]).notNull(), // Track (ADM or DS)
  maxStudents: int("maxStudents").default(45).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Elective = typeof electives.$inferSelect;
export type InsertElective = typeof electives.$inferInsert;

// ─── Enrollment Period (Período de Inscrições) ──────────────────────────────
export const enrollmentPeriods = mysqlTable("enrollmentPeriods", {
  id: int("id").autoincrement().primaryKey(),
  year: tinyint("year").notNull(), // 1, 2, 3
  startDate: timestamp("startDate").notNull(),
  endDate: timestamp("endDate").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type EnrollmentPeriod = typeof enrollmentPeriods.$inferSelect;
export type InsertEnrollmentPeriod = typeof enrollmentPeriods.$inferInsert;

// ─── Enrollments (Matrículas em Eletivas) ────────────────────────────────────
export const enrollments = mysqlTable("enrollments", {
  id: int("id").autoincrement().primaryKey(),
  studentId: int("studentId").notNull().unique(), // Each student can only be enrolled in ONE elective
  electiveId: int("electiveId").notNull(),
  enrolledAt: timestamp("enrolledAt").defaultNow().notNull(),
}, table => [index("enrollments_electiveId_idx").on(table.electiveId)]);

export type Enrollment = typeof enrollments.$inferSelect;
export type InsertEnrollment = typeof enrollments.$inferInsert;

// ─── Admin Sessions (JWT-based for student admin) ────────────────────────────
export const studentSessions = mysqlTable("studentSessions", {
  id: int("id").autoincrement().primaryKey(),
  studentId: int("studentId").notNull(),
  token: varchar("token", { length: 256 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type StudentSession = typeof studentSessions.$inferSelect;

// ─── Audit Log (Log de Auditoria para Admin) ────────────────────────────────
export const auditLogs = mysqlTable("auditLogs", {
  id: int("id").autoincrement().primaryKey(),
  action: varchar("action", { length: 64 }).notNull(), // e.g., "create_elective", "delete_elective", "move_student"
  adminId: int("adminId"), // Manus user ID (if admin)
  targetId: int("targetId"), // ID of the affected resource (elective, student, etc.)
  targetType: varchar("targetType", { length: 32 }).notNull(), // e.g., "elective", "student"
  details: text("details"), // JSON details
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
