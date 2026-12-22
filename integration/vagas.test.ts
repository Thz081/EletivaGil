import { expect, it } from "vitest";
import { classrooms, electives, students } from "../drizzle/schema";
import {
  countEnrollmentsByElective, enrollStudent, getDb, getEnrollmentsByStudent, unenrollStudent,
} from "../server/db";

if (!process.env.DATABASE_URL?.match(/^mysql:\/\/[^@]+@(localhost|127\.0\.0\.1)(:\d+)?\/app_test(\?|$)/)) {
  throw new Error("Use um MySQL local descartável com o banco app_test");
}

it("confirma uma única inscrição e libera a vaga após cancelamento", async () => {
  const db = await getDb();
  if (!db) throw new Error("MySQL indisponível");
  const [{ id: classroomId }] = await db.insert(classrooms).values({
    number: 1, year: 1, track: "DS", section: "A", name: "Teste", color: "Azul", colorHex: "#0000ff",
  }).$returningId();
  const [{ id }] = await db.insert(electives).values({
    name: "Teste", teacherName: "Docente", year: 1, track: "DS", maxStudents: 1,
  }).$returningId();
  const participants = await db.insert(students).values(["A", "B"].map(name => ({
    name, classroomId, matricula: name + classroomId, birthDate: new Date("2008-01-01"),
  }))).$returningId();

  const results = await Promise.all(participants.map(student => enrollStudent(student.id, id)));
  expect([...results].sort()).toEqual(["enrolled", "full"]);
  expect(await countEnrollmentsByElective(id)).toBe(1);
  const winner = participants[results.indexOf("enrolled")];
  const other = participants[results.indexOf("full")];
  expect(await getEnrollmentsByStudent(other.id)).toHaveLength(0);
  await unenrollStudent(winner.id, id);
  expect(await countEnrollmentsByElective(id)).toBe(0);
  expect(await enrollStudent(other.id, id)).toBe("enrolled");
  expect(await countEnrollmentsByElective(id)).toBe(1);
});
